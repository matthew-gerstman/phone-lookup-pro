/**
 * Phone Lookup Pro - Combined Server
 * Serves both API and React frontend from same domain
 * NO CORS ISSUES - everything on same domain!
 */

import express, { Request, Response, NextFunction } from 'express';
import session from 'express-session';
import SqliteStore from 'better-sqlite3-session-store';
import passport from 'passport';
import { Strategy as GoogleStrategy, Profile, VerifyCallback } from 'passport-google-oauth20';
import { DB, User } from './database';
import { PhoneLookupService } from './services/phoneLookup.service';
import crypto from 'crypto';
import BetterSqlite3 from 'better-sqlite3';
import path from 'path';
import { requireAdmin } from './middleware/admin.middleware';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

console.log('🚀 Starting Combined Server (API + Frontend)...');

// Webhook route BEFORE any body parsing
app.post('/api/payment/webhook',
  express.raw({ type: 'application/json' }),
  async (req: Request, res: Response): Promise<void> => {
    console.log('🪝 Webhook');
    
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

// Session with persistent store
const SessionStore = SqliteStore(session);
const sessionDb = new BetterSqlite3(process.env.SESSION_DB_PATH || path.join(__dirname, '..', 'data', 'sessions.db'));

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
    sameSite: 'lax', // Works perfectly with same domain!
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
}));

console.log('✅ Session store configured');

app.use(passport.initialize());
app.use(passport.session());

// Debug logging
app.use((req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/static')) { // Don't log static file requests
    console.log('📍', req.method, req.path, '| Auth:', req.isAuthenticated());
  }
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

// Google OAuth - Dynamic callback URL based on environment
const googleClientId = process.env.SECRET_GOOGLE_CLIENT_ID || 'placeholder-client-id';
const googleClientSecret = process.env.SECRET_GOOGLE_CLIENT_SECRET || 'placeholder-secret';
const hasGoogleCredentials = process.env.SECRET_GOOGLE_CLIENT_ID && process.env.SECRET_GOOGLE_CLIENT_SECRET;

// Determine the base URL for OAuth callbacks
const getBaseUrl = (): string => {
  // Use RENDER_EXTERNAL_URL if available (Render provides this)
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL;
  }
  // Use custom BASE_URL if provided
  if (process.env.BASE_URL) {
    return process.env.BASE_URL;
  }
  // Fallback to localhost for development
  return `http://localhost:${PORT}`;
};

const baseUrl = getBaseUrl();
const callbackURL = `${baseUrl}/auth/google/callback`;

console.log('🔗 OAuth Callback URL:', callbackURL);

if (!hasGoogleCredentials) {
  console.warn('⚠️  Google OAuth credentials not configured - authentication will fail until credentials are provided');
}

passport.use(
  new GoogleStrategy(
    {
      clientID: googleClientId,
      clientSecret: googleClientSecret,
      callbackURL: callbackURL,
    },
    async (accessToken: string, refreshToken: string, profile: Profile, done: VerifyCallback) => {
      console.log('🔐 OAuth:', profile.emails?.[0]?.value);
      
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

console.log('✅ Google OAuth strategy registered');

const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  if (req.isAuthenticated()) return next();
  res.status(401).json({ error: 'Authentication required' });
};

// API Routes
app.get('/auth/google', (req: Request, res: Response, next: NextFunction) => {
  if (!hasGoogleCredentials) {
    return res.status(503).json({ 
      error: 'Google OAuth not configured', 
      message: 'Please configure SECRET_GOOGLE_CLIENT_ID and SECRET_GOOGLE_CLIENT_SECRET' 
    });
  }
  passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

app.get('/auth/google/callback',
  (req: Request, res: Response, next: NextFunction) => {
    if (!hasGoogleCredentials) {
      return res.redirect('/?login=failed&reason=not_configured');
    }
    passport.authenticate('google', { failureRedirect: '/?login=failed' })(req, res, next);
  },
  (req: Request, res: Response) => {
    console.log('✅ OAuth success');
    res.redirect('/?login=success'); // Same domain redirect!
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
    const { PaymentService } = await import('./services/payment.service');
    
    // Get the frontend URL by extracting it from VITE_API_URL
    const backendUrl = process.env.VITE_API_URL || 'http://localhost:3000';
    
    // Convert backend URL to frontend URL
    const frontendUrl = backendUrl;
    
    console.log('🌐 Backend URL:', backendUrl);
    console.log('🌐 Frontend URL:', frontendUrl);
    
    const sessionData = await PaymentService.createCheckoutSession(
      user.id,
      `${frontendUrl}/?payment=success`,
      `${frontendUrl}/?payment=cancelled`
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


// Admin API Routes
app.get('/api/admin/users', requireAdmin, (req: Request, res: Response) => {
  try {
    const users = DB.getAllUsers();
    const formatted = users.map(user => ({
      id: user.id,
      email: user.email,
      name: user.name,
      credits: user.credits,
      isAdmin: user.is_admin === 1,
      createdAt: user.created_at,
      lastLogin: user.last_login,
    }));
    res.json(formatted);
  } catch (error) {
    const err = error as Error;
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/users/:userId/credits', requireAdmin, (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { credits } = req.body;

    if (typeof credits !== 'number' || credits < 0) {
      res.status(400).json({ error: 'Invalid credits amount' });
      return;
    }

    DB.setUserCredits(userId, credits);
    const user = DB.getUser(userId);
    
    res.json({
      success: true,
      user: {
        id: user!.id,
        email: user!.email,
        credits: user!.credits,
      },
    });
  } catch (error) {
    const err = error as Error;
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/users/:userId/lookups', requireAdmin, (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const lookups = DB.getAllLookupsForUser(userId);
    
    const formatted = lookups.map(record => ({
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
  });
});

// Serve React frontend static files
const frontendPath = path.join(__dirname, '..', 'frontend-build');
console.log('🔍 Looking for frontend at:', frontendPath);
console.log('📂 Directory exists:', require('fs').existsSync(frontendPath));
console.log('📁 Serving frontend from:', frontendPath);
console.log('📂 Frontend directory exists:', require('fs').existsSync(frontendPath));
if (require('fs').existsSync(frontendPath)) {
  const files = require('fs').readdirSync(frontendPath);
  console.log('📄 Files in frontend dir:', files.join(', '));
}

app.use(express.static(frontendPath));

// All other routes serve index.html (React Router)
app.get('*', (req: Request, res: Response) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  📞 Phone Lookup Pro - Combined Server                     ║
║                                                            ║
║  Port: ${PORT}                                             ║
║  Base URL: ${baseUrl}                                      ║
║  🌐 Serves: API + React Frontend                          ║
║  💾 Database: backend/data/                                ║
║  🍪 Cookies: WORKING (same domain!)                       ║
║                                                            ║
║  ✅ No CORS issues                                        ║
║  ✅ Sessions persist                                      ║
║  ✅ Production ready                                      ║
╚════════════════════════════════════════════════════════════╝
  `);
});
