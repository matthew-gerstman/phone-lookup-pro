/**
 * Phone Lookup Pro - Main Server
 * WITH COMPREHENSIVE LOGGING FOR PRODUCTION DEBUGGING
 */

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
console.log('📊 Environment:', process.env.NODE_ENV);
console.log('🔑 IPQS Configured:', !!process.env.SECRET_IPQS_API_KEY);
console.log('💳 Stripe Configured:', !!process.env.SECRET_STRIPE_SECRET_KEY);
console.log('🔐 Google OAuth Configured:', !!process.env.SECRET_GOOGLE_CLIENT_ID);

// CORS Configuration
app.use(cors({
  origin: 'https://phone-lookup-frontend.onrender.com',
  credentials: true,
}));

console.log('✅ CORS configured with credentials enabled');

// Body parsing
app.use(express.json());

// Session middleware
const sessionConfig = {
  secret: process.env.SESSION_SECRET || 'change-this-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: true,
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: 'none' as const,
  },
};

console.log('🍪 Session config:', {
  secure: sessionConfig.cookie.secure,
  httpOnly: sessionConfig.cookie.httpOnly,
  maxAge: sessionConfig.cookie.maxAge,
  sameSite: sessionConfig.cookie.sameSite,
});

app.use(session(sessionConfig));
app.use(passport.initialize());
app.use(passport.session());

console.log('✅ Passport initialized');

// Passport serialization
passport.serializeUser((user: any, done) => {
  console.log('📝 Serializing user:', user.id);
  done(null, user.id);
});

passport.deserializeUser((id: string, done) => {
  console.log('📖 Deserializing user:', id);
  const user = DB.getUser(id);
  console.log('👤 User found:', !!user, user ? `(${user.email})` : '');
  done(null, user);
});

// Google OAuth Strategy
if (process.env.SECRET_GOOGLE_CLIENT_ID && process.env.SECRET_GOOGLE_CLIENT_SECRET) {
  console.log('🔐 Configuring Google OAuth strategy...');
  
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.SECRET_GOOGLE_CLIENT_ID,
        clientSecret: process.env.SECRET_GOOGLE_CLIENT_SECRET,
        callbackURL: '/auth/google/callback',
      },
      async (accessToken: any, refreshToken: any, profile: any, done: any) => {
        console.log('🔐 Google OAuth callback triggered');
        console.log('👤 Profile ID:', profile.id);
        console.log('📧 Email:', profile.emails?.[0]?.value);
        
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) {
            console.error('❌ No email from Google');
            return done(new Error('No email from Google'));
          }

          let user = DB.getUserByEmail(email);

          if (!user) {
            console.log('🆕 Creating new user for:', email);
            const userId = crypto.randomUUID();
            user = DB.createUser({
              id: userId,
              email,
              name: profile.displayName,
              provider: 'google',
              provider_id: profile.id,
              credits: 0,
            });
            console.log('✅ User created:', userId);
          } else {
            console.log('✅ Existing user found:', user.id);
          }

          done(null, user);
        } catch (error) {
          console.error('❌ OAuth error:', error);
          done(error as Error);
        }
      }
    )
  );
  
  console.log('✅ Google OAuth strategy configured');
} else {
  console.warn('⚠️  Google OAuth NOT configured - missing credentials');
}

// Auth middleware
const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  console.log('🔒 Auth check - isAuthenticated:', req.isAuthenticated());
  console.log('🔒 Session ID:', req.sessionID);
  console.log('🔒 User:', req.user ? (req.user as any).email : 'none');
  
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ error: 'Authentication required' });
};

// AUTH ROUTES
app.get('/auth/google', (req, res, next) => {
  console.log('🔐 Initiating Google OAuth flow...');
  passport.authenticate('google', {
    scope: ['profile', 'email'],
  })(req, res, next);
});

app.get(
  '/auth/google/callback',
  (req, res, next) => {
    console.log('🔙 Google OAuth callback received');
    console.log('📊 Query params:', req.query);
    next();
  },
  passport.authenticate('google', { 
    failureRedirect: 'https://phone-lookup-frontend.onrender.com/?login=failed' 
  }),
  (req, res) => {
    console.log('✅ OAuth successful, redirecting to frontend...');
    console.log('👤 Authenticated user:', (req.user as any)?.email);
    console.log('🍪 Session ID:', req.sessionID);
    res.redirect('https://phone-lookup-frontend.onrender.com/?login=success');
  }
);

app.post('/auth/logout', (req, res) => {
  console.log('👋 Logout requested for user:', (req.user as any)?.email);
  req.logout((err: any) => {
    if (err) {
      console.error('❌ Logout error:', err);
      return res.status(500).json({ error: 'Logout failed' });
    }
    console.log('✅ Logout successful');
    res.json({ success: true });
  });
});

app.get('/auth/me', (req, res) => {
  console.log('👤 /auth/me called');
  console.log('🔒 isAuthenticated:', req.isAuthenticated());
  console.log('🍪 Session ID:', req.sessionID);
  console.log('📦 Session data:', req.session);
  console.log('👤 User:', req.user ? (req.user as any).email : 'none');
  
  if (req.isAuthenticated()) {
    console.log('✅ Returning user data:', (req.user as any).email);
    res.json({ user: req.user });
  } else {
    console.log('❌ No authenticated user');
    res.json({ user: null });
  }
});

// PHONE LOOKUP
app.post('/api/lookup', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const { phoneNumber, countryCode } = req.body;
    const user = req.user as User;

    console.log('📞 Lookup request from:', user.email);
    console.log('📞 Phone:', phoneNumber, 'Country:', countryCode);

    if (!phoneNumber) {
      res.status(400).json({ error: 'Phone number is required' });
      return;
    }

    const normalizedNumber = phoneNumber.trim();

    // Check cache
    console.log('💾 Checking cache...');
    const cached = DB.getCachedLookup(user.id, normalizedNumber);
    if (cached) {
      console.log('✅ Cache hit! Returning cached data');
      const cachedData = JSON.parse(cached.lookup_data);
      res.json({ ...cachedData, fromCache: true });
      return;
    }
    console.log('❌ Cache miss, performing new lookup');

    // Check credits
    const currentUser = DB.getUser(user.id);
    console.log('💰 User credits:', currentUser?.credits);
    
    if (!currentUser || currentUser.credits < 1) {
      console.log('❌ Insufficient credits');
      res.status(402).json({ 
        error: 'Insufficient credits', 
        credits: currentUser?.credits || 0 
      });
      return;
    }

    // Deduct credit
    console.log('💸 Deducting 1 credit...');
    if (!DB.deductCredit(user.id)) {
      console.log('❌ Failed to deduct credit');
      res.status(402).json({ error: 'Failed to deduct credit' });
      return;
    }
    console.log('✅ Credit deducted, new balance:', (currentUser.credits - 1));

    // Perform lookup
    console.log('🔍 Performing IPQS lookup...');
    const phoneInfo = await PhoneLookupService.lookup(phoneNumber, countryCode);
    console.log('✅ Lookup complete:', phoneInfo.valid ? 'valid' : 'invalid');

    // Save to cache
    console.log('💾 Saving to cache...');
    DB.saveLookup(user.id, normalizedNumber, countryCode, phoneInfo);
    console.log('✅ Cached for future free re-fetches');

    res.json({ ...phoneInfo, fromCache: false });

  } catch (error: any) {
    console.error('❌ Lookup error:', error);
    res.status(500).json({ error: 'Lookup failed' });
  }
});

// HEALTH CHECK
app.get('/api/health', (req: any, res: any) => {
  console.log('💚 Health check called');
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
    stripeConfigured: !!process.env.SECRET_STRIPE_SECRET_KEY,
    googleAuthConfigured: !!process.env.SECRET_GOOGLE_CLIENT_ID,
  });
});

// START SERVER
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  📞 Phone Lookup Pro - Server Running                      ║
║                                                            ║
║  Port: ${PORT}                                             ║
║  Environment: ${process.env.NODE_ENV || 'development'}    ║
║                                                            ║
║  API Status:                                               ║
║  ${process.env.SECRET_IPQS_API_KEY ? '✅' : '❌'} IPQualityScore                                      ║
║  ${process.env.SECRET_STRIPE_SECRET_KEY ? '✅' : '❌'} Stripe Payments                                    ║
║  ${process.env.SECRET_GOOGLE_CLIENT_ID ? '✅' : '❌'} Google OAuth                                       ║
║                                                            ║
║  🔍 Logging: VERBOSE (production debugging enabled)       ║
╚════════════════════════════════════════════════════════════╝
  `);
});
