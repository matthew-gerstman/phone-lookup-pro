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

console.log('🚀 Starting Phone Lookup Pro Server...');

// CORS - allow frontend domain with credentials
const corsOptions = {
  origin: function (origin: any, callback: any) {
    const allowedOrigins = [
      'https://phone-lookup-frontend.onrender.com',
      'http://localhost:5173',
      'http://localhost:3000'
    ];
    console.log('🌐 CORS check - origin:', origin);
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      console.warn('⚠️  Origin not allowed:', origin);
      callback(null, true); // Allow anyway for debugging
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));
app.use(express.json());

// Session configuration
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-in-production',
  resave: false,
  saveUninitialized: false,
  proxy: true, // Trust proxy for Render
  cookie: {
    secure: true,
    httpOnly: true,
    sameSite: 'none',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    domain: undefined, // Don't set domain - let browser handle it
  },
}));

console.log('✅ Session configured with sameSite: none, secure: true');

app.use(passport.initialize());
app.use(passport.session());

// Passport serialization
passport.serializeUser((user: any, done) => {
  console.log('📝 Serializing user:', user.id);
  done(null, user.id);
});

passport.deserializeUser((id: string, done) => {
  console.log('📖 Deserializing user:', id);
  const user = DB.getUser(id);
  console.log('👤 User found:', !!user);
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
        console.log('🔐 Google OAuth callback');
        console.log('📧 Email:', profile.emails?.[0]?.value);
        
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) return done(new Error('No email'));

          let user = DB.getUserByEmail(email);

          if (!user) {
            console.log('🆕 Creating new user');
            const userId = crypto.randomUUID();
            user = DB.createUser({
              id: userId,
              email,
              name: profile.displayName,
              provider: 'google',
              provider_id: profile.id,
              credits: 0,
            });
          }

          console.log('✅ User ready:', user.id);
          done(null, user);
        } catch (error) {
          console.error('❌ OAuth error:', error);
          done(error as Error);
        }
      }
    )
  );
}

// Middleware
const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  console.log('🔒 Auth check:', req.isAuthenticated(), 'Session:', req.sessionID);
  if (req.isAuthenticated()) return next();
  res.status(401).json({ error: 'Authentication required' });
};

// Routes
app.get('/auth/google', (req: any, res: any, next: any) => {
  console.log('🔐 Starting Google OAuth...');
  passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

app.get('/auth/google/callback',
  (req: any, res: any, next: any) => {
    console.log('🔙 OAuth callback received');
    next();
  },
  passport.authenticate('google', { 
    failureRedirect: 'https://phone-lookup-frontend.onrender.com/?login=failed' 
  }),
  (req: any, res: any) => {
    console.log('✅ OAuth successful');
    console.log('🍪 Session ID:', req.sessionID);
    console.log('👤 User:', (req.user as any)?.email);
    console.log('🔄 Redirecting to frontend...');
    res.redirect('https://phone-lookup-frontend.onrender.com/?login=success');
  }
);

app.post('/auth/logout', (req: any, res: any) => {
  console.log('👋 Logout');
  req.logout((err: any) => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ success: true });
  });
});

app.get('/auth/me', (req: any, res: any) => {
  console.log('👤 /auth/me - isAuth:', req.isAuthenticated(), 'Session:', req.sessionID);
  console.log('👤 User in session:', req.user);
  
  if (req.isAuthenticated()) {
    console.log('✅ Returning user');
    res.json({ user: req.user });
  } else {
    console.log('❌ No user');
    res.json({ user: null });
  }
});

app.post('/api/lookup', requireAuth, async (req: any, res: any): Promise<void> => {
  try {
    const { phoneNumber, countryCode } = req.body;
    const user = req.user as User;

    console.log('📞 Lookup from:', user.email);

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
      res.status(402).json({ error: 'Failed to deduct credit' });
      return;
    }

    const phoneInfo = await PhoneLookupService.lookup(phoneNumber, countryCode);
    DB.saveLookup(user.id, phoneNumber, countryCode, phoneInfo);

    res.json({ ...phoneInfo, fromCache: false });
  } catch (error: any) {
    console.error('❌ Lookup error:', error);
    res.status(500).json({ error: 'Lookup failed' });
  }
});

app.get('/api/health', (req: any, res: any) => {
  res.json({
    status: 'ok',
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
    stripeConfigured: !!process.env.SECRET_STRIPE_SECRET_KEY,
    googleAuthConfigured: !!process.env.SECRET_GOOGLE_CLIENT_ID,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  console.log('✅ IPQS:', !!process.env.SECRET_IPQS_API_KEY);
  console.log('✅ Stripe:', !!process.env.SECRET_STRIPE_SECRET_KEY);
  console.log('✅ Google:', !!process.env.SECRET_GOOGLE_CLIENT_ID);
});

// PAYMENT ROUTES
app.post('/api/payment/create-checkout', requireAuth, async (req: any, res: any) => {
  console.log('💳 Create checkout requested');
  console.log('👤 User:', (req.user as User).email);
  
  try {
    const user = req.user as User;
    const origin = req.headers.origin || 'https://phone-lookup-frontend.onrender.com';

    console.log('🔧 Loading PaymentService...');
    const { PaymentService } = await import('./services/payment.service');
    
    console.log('💳 Creating Stripe session...');
    const session = await PaymentService.createCheckoutSession(
      user.id,
      `${origin}/?payment=success`,
      `${origin}/?payment=cancelled`
    );

    console.log('✅ Checkout session created:', session.sessionId);
    res.json(session);
  } catch (error: any) {
    console.error('❌ Checkout error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/payment/webhook',
  express.raw({ type: 'application/json' }),
  async (req: any, res: any) => {
    console.log('🪝 Stripe webhook received');
    
    try {
      const signature = req.headers['stripe-signature'] as string;
      console.log('🔐 Signature present:', !!signature);
      
      const { PaymentService } = await import('./services/payment.service');
      const success = await PaymentService.processWebhook(req.body, signature);

      if (success) {
        console.log('✅ Webhook processed successfully');
        res.json({ received: true });
      } else {
        console.log('⚠️  Webhook processing returned false');
        res.status(400).json({ error: 'Webhook processing failed' });
      }
    } catch (error: any) {
      console.error('❌ Webhook error:', error.message);
      res.status(400).json({ error: error.message });
    }
  }
);

console.log('✅ Payment routes added');
