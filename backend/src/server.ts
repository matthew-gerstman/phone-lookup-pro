import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import session from 'express-session';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { parsePhoneNumber, CountryCode } from 'libphonenumber-js';
import axios from 'axios';
import Stripe from 'stripe';
import { DB } from './database';
import crypto from 'crypto';

const app = express();
const PORT = 3000;

const stripe = process.env.SECRET_STRIPE_SECRET_KEY ? new Stripe(process.env.SECRET_STRIPE_SECRET_KEY, {
const stripeKey = process.env.SECRET_STRIPE_SECRET_KEY;
const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: '2025-09-30.clover' }) : null;
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'phone-lookup-secret-key-change-in-prod',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true in production with HTTPS
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
}));

app.use(passport.initialize());
app.use(passport.session());

// Passport serialization
passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

passport.deserializeUser((id: string, done) => {
  const user = DB.getUser(id);
  done(null, user);
});

// Google OAuth Strategy
if (process.env.SECRET_GOOGLE_CLIENT_ID && process.env.SECRET_GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: process.env.SECRET_GOOGLE_CLIENT_ID,
    clientSecret: process.env.SECRET_GOOGLE_CLIENT_SECRET,
    callbackURL: '/auth/google/callback',
  }, (accessToken, refreshToken, profile, done) => {
    try {
      let user = DB.getUserByEmail(profile.emails![0].value);
      
      if (!user) {
        const userId = crypto.randomUUID();
        user = DB.createUser({
          id: userId,
          email: profile.emails![0].value,
          name: profile.displayName,
          provider: 'google',
          provider_id: profile.id,
          credits: 0,
        });
      }
      
      done(null, user);
    } catch (error) {
      done(error as Error);
    }
  }));
}

// Auth middleware
const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ error: 'Authentication required' });
};

// Auth routes
app.get('/auth/google', passport.authenticate('google', {
  scope: ['profile', 'email']
}));

app.get('/auth/google/callback',
  passport.authenticate('google', { failureRedirect: '/login' }),
  (req, res) => {
    res.redirect('/?login=success');
  }
);

app.post('/auth/logout', (req, res) => {
  req.logout(() => {
    res.json({ success: true });
  });
});

app.get('/auth/me', (req, res) => {
  if (req.isAuthenticated()) {
    res.json({ user: req.user });
  } else {
    res.json({ user: null });
  }
});

// Payment routes
app.post('/api/payment/create-checkout', requireAuth, async (req, res) => {
  try {
    const user = req.user as any;
    
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: '10 Phone Lookups',
            description: 'Credits for phone number intelligence lookups',
          },
          unit_amount: 99, // $0.99 in cents
        },
        quantity: 1,
      }],
      mode: 'payment',
      success_url: `${req.headers.origin}/?payment=success`,
      cancel_url: `${req.headers.origin}/?payment=cancelled`,
      client_reference_id: user.id,
      metadata: {
        user_id: user.id,
        credits: '10',
      },
    });

    res.json({ sessionId: session.id, url: session.url });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/payment/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'] as string;
  
  try {
    const event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET || ''
    );

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as any;
      const userId = session.metadata.user_id;
      const credits = parseInt(session.metadata.credits);

      DB.updateUserCredits(userId, credits);
      DB.addTransaction(userId, session.payment_intent, credits, 99);
    }

    res.json({ received: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Phone lookup with IPQS
async function lookupWithIPQS(phoneNumber: string): Promise<any> {
  const apiKey = process.env.SECRET_IPQS_API_KEY;
  if (!apiKey) return null;

  try {
    const cleanNumber = phoneNumber.replace(/[^\d+]/g, '');
    const response = await axios.get(
      `https://ipqualityscore.com/api/json/phone/${apiKey}/${encodeURIComponent(cleanNumber)}`,
      { params: { strictness: 2, enhanced_line_check: 1 }, timeout: 5000 }
    );
    return response.data;
  } catch (error) {
    console.error('IPQS error:', error);
    return null;
  }
}

// Lookup route (requires auth)
app.post('/api/lookup', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const { phoneNumber, countryCode } = req.body;
    const user = req.user as any;

    if (!phoneNumber) {
      res.status(400).json({ error: 'Phone number is required' });
      return;
    }

    const defaultCountry = (countryCode || 'US') as CountryCode;
    let cleanNumber = phoneNumber;
    
    if (!phoneNumber.startsWith('+')) {
      if (defaultCountry === 'US') {
        cleanNumber = '+1' + phoneNumber.replace(/\D/g, '');
      }
    }

    // Check cache first
    const cached = DB.getCachedLookup(user.id, cleanNumber);
    if (cached) {
      res.json({ ...JSON.parse(cached.lookup_data), fromCache: true });
      return;
    }

    // Check credits
    const currentUser = DB.getUser(user.id);
    if (!currentUser || currentUser.credits < 1) {
      res.status(402).json({ error: 'Insufficient credits', credits: currentUser?.credits || 0 });
      return;
    }

    // Deduct credit
    if (!DB.deductCredit(user.id)) {
      res.status(402).json({ error: 'Failed to deduct credit' });
      return;
    }

    let parsed;
    try {
      parsed = parsePhoneNumber(cleanNumber, defaultCountry);
    } catch (e) {
      console.log('Parsing failed');
    }

    const ipqsData = await lookupWithIPQS(cleanNumber);

    const info = {
      valid: ipqsData?.valid ?? false,
      ownerName: ipqsData?.name !== 'N/A' ? ipqsData?.name : undefined,
      fraudScore: ipqsData?.fraud_score,
      risky: ipqsData?.risky,
      carrier: ipqsData?.carrier !== 'N/A' ? ipqsData?.carrier : 'Unknown',
      location: ipqsData ? [ipqsData.city, ipqsData.region, ipqsData.country].filter(v => v && v !== 'N/A').join(', ') : 'Unknown',
      type: ipqsData?.line_type?.toUpperCase() || 'UNKNOWN',
      active: ipqsData?.active,
      formatted: parsed ? {
        international: parsed.formatInternational(),
        national: parsed.formatNational(),
        e164: parsed.format('E.164'),
      } : { international: cleanNumber, national: cleanNumber, e164: cleanNumber },
      fromCache: false,
    };

    // Save to cache
    DB.saveLookup(user.id, cleanNumber, countryCode, info);

    res.json(info);
  } catch (error) {
    console.error('Lookup error:', error);
    res.status(500).json({ error: 'Lookup failed' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok',
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
    stripeConfigured: !!process.env.SECRET_STRIPE_SECRET_KEY,
    googleAuthConfigured: !!process.env.SECRET_GOOGLE_CLIENT_ID,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
