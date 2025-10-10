/**
 * Phone Lookup Pro - Main Server
 * WITH PERSISTENT SESSIONS AND COMPREHENSIVE LOGGING
 * 
 * CRITICAL: DO NOT REMOVE LOGGING - Essential for production debugging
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

console.log('🚀 Starting Phone Lookup Pro Server...');
console.log('📊 Environment:', process.env.NODE_ENV);

// ============================================================================
// MIDDLEWARE
// ============================================================================

app.use(cors({

// Handle preflight requests
app.options('*', cors());

// Log CORS requests
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log('🌐 CORS check - Origin:', req.headers.origin);
  console.log('🌐 Method:', req.method);
  next();
});
  origin: 'https://phone-lookup-frontend.onrender.com',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['set-cookie'],
}));

/**
 * CRITICAL: Webhook route BEFORE express.json()
 * DO NOT MOVE - Stripe needs raw body
 */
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

/**
 * PERSISTENT SESSION STORE
 * 
 * Uses better-sqlite3-session-store to persist sessions to disk.
 * Sessions survive backend restarts and deploys.
 * 
 * CRITICAL: This keeps users logged in across deploys
 * DO NOT REMOVE - essential for production UX
 */
const SessionStore = SqliteStore(session);
const sessionDb = new BetterSqlite3('/opt/render/project/src/backend/data/sessions.db');

console.log('💾 Initializing persistent session store at /opt/render/project/src/backend/data/sessions.db');

app.use(session({
  store: new SessionStore({
    client: sessionDb,
    expired: {
      clear: true,
      intervalMs: 900000, // Clean up expired sessions every 15 min
    },
  }),
  secret: process.env.SESSION_SECRET || 'change-in-production',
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

console.log('✅ Persistent session store configured - sessions will survive deploys');

app.use(passport.initialize());
app.use(passport.session());

// Debug middleware - logs every request
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log('🔍 Request to:', req.path);
  console.log('🍪 Cookie header:', req.headers.cookie?.substring(0, 50));
  console.log('🆔 Session ID:', req.sessionID);
  console.log('🔒 Authenticated:', req.isAuthenticated());
  if (req.user) {
    console.log('👤 User:', (req.user as User).email);
  }
  next();
});

// Add this middleware AFTER session is configured to log every request

app.use((req: any, res: any, next: any) => {
  console.log('🔍 === REQUEST DEBUG ===');
  console.log('📍 Path:', req.path);
  console.log('🍪 Cookies:', req.headers.cookie);
  console.log('🆔 Session ID:', req.sessionID);
  console.log('📦 Session data:', JSON.stringify(req.session));
  console.log('👤 User in session:', req.user);
  console.log('🔒 isAuthenticated:', req.isAuthenticated());
  console.log('🔍 === END DEBUG ===');
  next();
});
// ============================================================================
// PASSPORT
// ============================================================================

passport.serializeUser((user: any, done: any) => {
  const typedUser = user as User;
  console.log('📝 Serialize:', typedUser.email);
  done(null, typedUser.id);
});

passport.deserializeUser((id: string, done: any) => {
  console.log('📖 Deserialize:', id);
  const user = DB.getUser(id);
  console.log('👤 User:', user ? `${user.email} (${user.credits} credits)` : 'not found');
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
        console.log('🔐 OAuth:', profile.emails?.[0]?.value);
        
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
  console.log('🔒 Auth:', req.isAuthenticated());
  if (req.isAuthenticated()) return next();
  res.status(401).json({ error: 'Authentication required' });
};

// ============================================================================
// ROUTES
// ============================================================================

app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

app.get('/auth/google/callback',
  passport.authenticate('google', { 
    failureRedirect: 'https://phone-lookup-frontend.onrender.com/?login=failed' 
  }),
  (req: Request, res: Response) => {
    console.log('✅ OAuth success');
    console.log("🔍 === BEFORE REDIRECT ===");
    console.log("🆔 Session ID:", req.sessionID);
    console.log("📦 Session:", req.session);
    console.log("👤 req.user:", req.user);
    console.log("🍪 Setting cookie for domain:", req.get("host"));
    console.log("🔍 === END BEFORE REDIRECT ===");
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
  console.log('👤 /auth/me');
  if (req.isAuthenticated()) {
    res.json({ user: req.user });
  } else {
    res.json({ user: null });
  }
});

app.post('/api/payment/create-checkout', requireAuth, async (req: Request, res: Response) => {
  console.log('💳 Checkout');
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
    console.error('❌ Checkout error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/lookup', requireAuth, async (req: Request, res: Response): Promise<void> => {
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
    console.error('❌ Lookup error:', err.message);
    res.status(500).json({ error: 'Lookup failed' });
  }
});

app.get('/api/history', requireAuth, (req: Request, res: Response) => {
  const user = req.user as User;
  console.log('📜 History');
  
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
    webhookSecretConfigured: !!process.env.STRIPE_WEBHOOK_SECRET,
    sessionsPersist: true,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  📞 Phone Lookup Pro - Server Running                      ║
║                                                            ║
║  Port: ${PORT}                                             ║
║  💾 Database: /data/phone-lookup.db (PERSISTENT)          ║
║  💾 Sessions: /opt/render/project/src/backend/data/sessions.db (PERSISTENT)              ║
║                                                            ║
║  ✅ Users stay logged in across deploys                   ║
║  ✅ All data persists permanently                         ║
╚════════════════════════════════════════════════════════════╝
  `);
});
