/**
 * Phone Lookup Pro - Main Server
 * WITH PROXY SUPPORT - No cross-domain cookie issues!
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import session from 'express-session';
import SqliteStore from 'better-sqlite3-session-store';
import passport from 'passport';
import { Strategy as GoogleStrategy, Profile, VerifyCallback } from 'passport-google-oauth20';
import { DB, User } from './database';
import { PhoneLookupService } from './services/phoneLookup.service';
import crypto from 'crypto';
import BetterSqlite3 from 'better-sqlite3';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

console.log('🚀 Server starting with proxy support...');

// CORS - Allow both direct access and proxied access
app.use(cors({
  origin: [
    'https://phone-lookup-frontend.onrender.com',
    'http://localhost:5173',
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
}));

// Webhook route BEFORE express.json()
app.post('/api/payment/webhook',
  express.raw({ type: 'application/json' }),
  async (req: Request, res: Response): Promise<void> => {
    console.log('🪝 Webhook received');
    
    try {
      const signature = req.headers['stripe-signature'] as string;
      if (!signature) {
        res.status(400).json({ error: 'No signature' });
        return;
      }
      
      const { PaymentService } = await import('./services/payment.service');
      const success = await PaymentService.processWebhook(req.body, signature);

      res.json({ received: success });
    } catch (error) {
      const err = error as Error;
      console.error('❌ Webhook error:', err.message);
      res.status(400).json({ error: err.message });
    }
  }
);

app.use(express.json());

// Session with SQLite store
const SessionStore = SqliteStore(session);
const sessionDb = new BetterSqlite3('/opt/render/project/src/backend/data/sessions.db');

app.use(session({
  store: new SessionStore({
    client: sessionDb,
    expired: { clear: true, intervalMs: 900000 },
  }),
  secret: process.env.SESSION_SECRET || 'secret',
  resave: false,
  saveUninitialized: false,
  proxy: true,
  cookie: {
    secure: true,
    httpOnly: true,
    sameSite: 'lax', // Changed from 'none' - works with proxy
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
}));

console.log('✅ Session store configured');

app.use(passport.initialize());
app.use(passport.session());

// Debug middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log('📍', req.method, req.path, '| Auth:', req.isAuthenticated(), '| Cookie:', !!req.headers.cookie);
  next();
});

// Passport
passport.serializeUser((user: any, done: any) => {
  done(null, (user as User).id);
});

passport.deserializeUser((id: string, done: any) => {
  const user = DB.getUser(id);
  done(null, user);
});

if (process.env.SECRET_GOOGLE_CLIENT_ID && process.env.SECRET_GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.SECRET_GOOGLE_CLIENT_ID,
        clientSecret: process.env.SECRET_GOOGLE_CLIENT_SECRET,
        callbackURL: '/auth/google/callback',
      },
      async (accessToken: string, refreshToken: string, profile: Profile, done: VerifyCallback) => {
        console.log('🔐 OAuth callback');
        
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) return done(new Error('No email'));

          let user = DB.getUserByEmail(email);
          if (!user) {
            user = DB.createUser({
              id: crypto.randomUUID(),
              email,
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
      }
    )
  );
}

const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  if (req.isAuthenticated()) return next();
  res.status(401).json({ error: 'Authentication required' });
};

// Routes
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

app.get('/auth/google/callback',
  passport.authenticate('google', { 
    failureRedirect: 'https://phone-lookup-frontend.onrender.com/?login=failed' 
  }),
  (req: Request, res: Response) => {
    console.log('✅ OAuth success, redirecting...');
    res.redirect('https://phone-lookup-frontend.onrender.com/?login=success');
  }
);

app.post('/auth/logout', (req: Request, res: Response) => {
  req.logout((err: any) => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ success: true });
  });
});

app.get('/auth/me', (req: Request, res: Response) => {
  console.log('👤 /auth/me - Auth:', req.isAuthenticated());
  if (req.isAuthenticated()) {
    res.json({ user: req.user });
  } else {
    res.json({ user: null });
  }
});

app.post('/api/payment/create-checkout', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = req.user as User;
    const origin = req.headers.origin || 'https://phone-lookup-frontend.onrender.com';

    const { PaymentService } = await import('./services/payment.service');
    const sessionData = await PaymentService.createCheckoutSession(
      user.id,
      `${origin}/?payment=success`,
      `${origin}/?payment=cancelled`
    );

    res.json(sessionData);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/lookup', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const { phoneNumber, countryCode } = req.body;
    const user = req.user as User;

    if (!phoneNumber) {
      res.status(400).json({ error: 'Phone number required' });
      return;
    }

    const cached = DB.getCachedLookup(user.id, phoneNumber);
    if (cached) {
      res.json({ ...JSON.parse(cached.lookup_data), fromCache: true });
      return;
    }

    const currentUser = DB.getUser(user.id);
    if (!currentUser || currentUser.credits < 1) {
      res.status(402).json({ error: 'Insufficient credits', credits: currentUser?.credits || 0 });
      return;
    }

    if (!DB.deductCredit(user.id)) {
      res.status(402).json({ error: 'Failed to deduct' });
      return;
    }

    const phoneInfo = await PhoneLookupService.lookup(phoneNumber, countryCode);
    DB.saveLookup(user.id, phoneNumber, countryCode, phoneInfo);

    res.json({ ...phoneInfo, fromCache: false });
  } catch (error) {
    const err = error as Error;
    res.status(500).json({ error: 'Lookup failed' });
  }
});

app.get('/api/history', requireAuth, (req: Request, res: Response) => {
  const user = req.user as User;
  
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const history = DB.getUserLookups(user.id, limit);
    
    const formatted = history.map(record => ({
      id: record.id,
      phoneNumber: record.phone_number,
      countryCode: record.country_code,
      data: JSON.parse(record.lookup_data),
      createdAt: record.created_at,
    }));
    
    res.json(formatted);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
    stripeConfigured: !!process.env.SECRET_STRIPE_SECRET_KEY,
    googleAuthConfigured: !!process.env.SECRET_GOOGLE_CLIENT_ID,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log('💾 Sessions persist at: /opt/render/project/src/backend/data/sessions.db');
  console.log('🍪 Cookie sameSite: lax (works with proxy)');
});
