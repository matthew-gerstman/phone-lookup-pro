import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import session from 'express-session';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { DB, User } from './database';
import { PhoneLookupService } from './services/phoneLookup.service';
import crypto from 'crypto';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

console.log('🚀 Server starting...');

// CORS
app.use(cors({
  origin: 'https://phone-lookup-frontend.onrender.com',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
}));

// IMPORTANT: Webhook route BEFORE express.json() middleware
// Stripe webhooks need raw body for signature verification
app.post('/api/payment/webhook',
  express.raw({ type: 'application/json' }),
  async (req: any, res: any) => {
    console.log('🪝 Stripe webhook received');
    
    try {
      const signature = req.headers['stripe-signature'] as string;
      console.log('🔐 Signature:', !!signature);
      
      const { PaymentService } = await import('./services/payment.service');
      const success = await PaymentService.processWebhook(req.body, signature);

      if (success) {
        console.log('✅ Webhook processed');
        res.json({ received: true });
      } else {
        console.log('⚠️  Webhook failed');
        res.status(400).json({ error: 'Processing failed' });
      }
    } catch (error: any) {
      console.error('❌ Webhook error:', error.message);
      res.status(400).json({ error: error.message });
    }
  }
);

// Now add express.json() for other routes
app.use(express.json());

// Session
app.use(session({
  secret: process.env.SESSION_SECRET || 'secret',
  resave: false,
  saveUninitialized: false,
  proxy: true,
  cookie: {
    secure: true,
    httpOnly: true,
    sameSite: 'none',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
}));

app.use(passport.initialize());
app.use(passport.session());

// Passport
passport.serializeUser((user: any, done) => {
  console.log('📝 Serialize:', user.id);
  done(null, user.id);
});

passport.deserializeUser((id: string, done) => {
  const user = DB.getUser(id);
  console.log('📖 Deserialize:', id, !!user);
  done(null, user);
});

// Google OAuth
if (process.env.SECRET_GOOGLE_CLIENT_ID && process.env.SECRET_GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.SECRET_GOOGLE_CLIENT_ID,
        clientSecret: process.env.SECRET_GOOGLE_CLIENT_SECRET,
        callbackURL: '/auth/google/callback',
      },
      async (accessToken: any, refreshToken: any, profile: any, done: any) => {
        console.log('🔐 OAuth callback');
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) return done(new Error('No email'));

          let user = DB.getUserByEmail(email);
          if (!user) {
            const userId = crypto.randomUUID();
            user = DB.createUser({
              id: userId,
              email,
              name: profile.displayName,
              provider: 'google',
              provider_id: profile.id,
              credits: 0,
            });
            console.log('🆕 User created:', userId);
          }
          done(null, user);
        } catch (error) {
          done(error as Error);
        }
      }
    )
  );
}

// Auth middleware
const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  console.log('🔒 Auth check:', req.isAuthenticated());
  if (req.isAuthenticated()) return next();
  res.status(401).json({ error: 'Authentication required' });
};

// AUTH ROUTES
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

app.get('/auth/google/callback',
  passport.authenticate('google', { 
    failureRedirect: 'https://phone-lookup-frontend.onrender.com/?login=failed' 
  }),
  (req: any, res: any) => {
    console.log('✅ OAuth success');
    res.redirect('https://phone-lookup-frontend.onrender.com/?login=success');
  }
);

app.post('/auth/logout', (req: any, res: any) => {
  req.logout((err: any) => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ success: true });
  });
});

app.get('/auth/me', (req: any, res: any) => {
  console.log('👤 /auth/me - Auth:', req.isAuthenticated());
  if (req.isAuthenticated()) {
    res.json({ user: req.user });
  } else {
    res.json({ user: null });
  }
});

// PAYMENT ROUTES
app.post('/api/payment/create-checkout', requireAuth, async (req: any, res: any) => {
  console.log('💳 Create checkout');
  try {
    const user = req.user as User;
    const origin = req.headers.origin || 'https://phone-lookup-frontend.onrender.com';

    const { PaymentService } = await import('./services/payment.service');
    const session = await PaymentService.createCheckoutSession(
      user.id,
      `${origin}/?payment=success`,
      `${origin}/?payment=cancelled`
    );

    console.log('✅ Session created:', session.sessionId);
    res.json(session);
  } catch (error: any) {
    console.error('❌ Checkout error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// LOOKUP ROUTE
app.post('/api/lookup', requireAuth, async (req: any, res: any): Promise<void> => {
  try {
    const { phoneNumber, countryCode } = req.body;
    const user = req.user as User;

    console.log('📞 Lookup:', phoneNumber);

    if (!phoneNumber) {
      res.status(400).json({ error: 'Phone number required' });
      return;
    }

    const cached = DB.getCachedLookup(user.id, phoneNumber);
    if (cached) {
      console.log('💾 Cache hit');
      res.json({ ...JSON.parse(cached.lookup_data), fromCache: true });
      return;
    }

    const currentUser = DB.getUser(user.id);
    if (!currentUser || currentUser.credits < 1) {
      console.log('❌ No credits');
      res.status(402).json({ error: 'Insufficient credits', credits: currentUser?.credits || 0 });
      return;
    }

    if (!DB.deductCredit(user.id)) {
      res.status(402).json({ error: 'Failed to deduct' });
      return;
    }

    console.log('🔍 Performing lookup...');
    const phoneInfo = await PhoneLookupService.lookup(phoneNumber, countryCode);
    DB.saveLookup(user.id, phoneNumber, countryCode, phoneInfo);

    console.log('✅ Lookup complete');
    res.json({ ...phoneInfo, fromCache: false });
  } catch (error: any) {
    console.error('❌ Error:', error);
    res.status(500).json({ error: 'Lookup failed' });
  }
});

// HEALTH
app.get('/api/health', (req: any, res: any) => {
  res.json({
    status: 'ok',
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
    stripeConfigured: !!process.env.SECRET_STRIPE_SECRET_KEY,
    googleAuthConfigured: !!process.env.SECRET_GOOGLE_CLIENT_ID,
    webhookSecretConfigured: !!process.env.STRIPE_WEBHOOK_SECRET,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log('✅ IPQS:', !!process.env.SECRET_IPQS_API_KEY);
  console.log('✅ Stripe:', !!process.env.SECRET_STRIPE_SECRET_KEY);
  console.log('✅ Google:', !!process.env.SECRET_GOOGLE_CLIENT_ID);
  console.log('✅ Webhook Secret:', !!process.env.STRIPE_WEBHOOK_SECRET);
});
