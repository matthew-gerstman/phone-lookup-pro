/**
 * Phone Lookup Pro - Main Server
 * 
 * IMPORTANT: DO NOT REMOVE LOGGING
 * These logs are essential for production debugging and monitoring.
 * They help diagnose auth issues, payment failures, and API problems.
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import session from 'express-session';
import passport from 'passport';
import { Strategy as GoogleStrategy, Profile, VerifyCallback } from 'passport-google-oauth20';
import { DB, User } from './database';
import { PhoneLookupService } from './services/phoneLookup.service';
import crypto from 'crypto';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

/**
 * LOGGING: Server initialization
 * DO NOT REMOVE - helps verify environment configuration on startup
 */
console.log('🚀 Starting Phone Lookup Pro Server...');
console.log('📊 Environment:', process.env.NODE_ENV);
console.log('🔑 IPQS Configured:', !!process.env.SECRET_IPQS_API_KEY);
console.log('💳 Stripe Configured:', !!process.env.SECRET_STRIPE_SECRET_KEY);
console.log('🔐 Google OAuth Configured:', !!process.env.SECRET_GOOGLE_CLIENT_ID);
console.log('🪝 Webhook Secret Configured:', !!process.env.STRIPE_WEBHOOK_SECRET);

// ============================================================================
// MIDDLEWARE CONFIGURATION
// ============================================================================

/**
 * CORS Configuration
 * Allows frontend to make authenticated requests to backend
 */
const corsOptions: cors.CorsOptions = {
  origin: 'https://phone-lookup-frontend.onrender.com',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));

/**
 * CRITICAL: Webhook route MUST be registered BEFORE express.json()
 * Stripe requires raw body for signature verification
 * DO NOT MOVE THIS ROUTE - it must come before express.json()
 */
app.post('/api/payment/webhook',
  express.raw({ type: 'application/json' }),
  async (req: Request, res: Response): Promise<void> => {
    /**
     * LOGGING: Webhook received
     * DO NOT REMOVE - critical for debugging payment issues
     */
    console.log('🪝 Stripe webhook received');
    console.log('📦 Payload size:', req.body.length, 'bytes');
    console.log('🔐 Signature present:', !!req.headers['stripe-signature']);
    
    try {
      const signature = req.headers['stripe-signature'] as string;
      
      if (!signature) {
        console.error('❌ No signature in webhook request');
        res.status(400).json({ error: 'No signature' });
        return;
      }
      
      const { PaymentService } = await import('./services/payment.service');
      const success = await PaymentService.processWebhook(req.body, signature);

      if (success) {
        console.log('✅ Webhook processed successfully');
        res.json({ received: true });
      } else {
        console.warn('⚠️  Webhook processing returned false');
        res.status(400).json({ error: 'Processing failed' });
      }
    } catch (error) {
      const err = error as Error;
      console.error('❌ Webhook error:', err.message);
      console.error('Stack:', err.stack);
      res.status(400).json({ error: err.message });
    }
  }
);

/**
 * Body parsing middleware for all other routes
 * Must come AFTER webhook route
 */
app.use(express.json());

/**
 * Session configuration for authentication
 * sameSite: 'none' and secure: true required for cross-domain cookies
 */
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-in-production',
  resave: false,
  saveUninitialized: false,
  proxy: true, // Trust Render's proxy
  cookie: {
    secure: true,           // HTTPS only
    httpOnly: true,         // Prevent XSS
    sameSite: 'none',       // Allow cross-domain (required for separate domains)
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
}));

app.use(passport.initialize());
app.use(passport.session());

console.log('✅ Middleware configured');

// ============================================================================
// PASSPORT CONFIGURATION
// ============================================================================

/**
 * Serialize user for session storage
 * Only store user ID to keep session lightweight
 */
passport.serializeUser((user: any, done: (err: any, id?: string) => void) => {
  const typedUser = user as User;
  /**
   * LOGGING: User serialization
   * DO NOT REMOVE - helps debug session issues
   */
  console.log('📝 Serializing user:', typedUser.id, typedUser.email);
  done(null, typedUser.id);
});

/**
 * Deserialize user from session
 * Fetch full user data from database on each request
 */
passport.deserializeUser((id: string, done: (err: any, user?: any) => void) => {
  /**
   * LOGGING: User deserialization
   * DO NOT REMOVE - helps debug authentication persistence
   */
  console.log('📖 Deserializing user ID:', id);
  
  const user = DB.getUser(id);
  
  if (user) {
    console.log('👤 User found:', user.email, 'Credits:', user.credits);
  } else {
    console.warn('⚠️  User not found in database:', id);
  }
  
  done(null, user || null);
});

/**
 * Google OAuth Strategy Configuration
 */
if (process.env.SECRET_GOOGLE_CLIENT_ID && process.env.SECRET_GOOGLE_CLIENT_SECRET) {
  console.log('🔐 Configuring Google OAuth...');
  
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.SECRET_GOOGLE_CLIENT_ID,
        clientSecret: process.env.SECRET_GOOGLE_CLIENT_SECRET,
        callbackURL: '/auth/google/callback',
      },
      async (
        accessToken: string,
        refreshToken: string,
        profile: Profile,
        done: VerifyCallback
      ) => {
        /**
         * LOGGING: OAuth callback
         * DO NOT REMOVE - essential for debugging OAuth flow
         */
        console.log('🔐 Google OAuth callback triggered');
        console.log('👤 Profile ID:', profile.id);
        console.log('📧 Email:', profile.emails?.[0]?.value);
        console.log('👤 Display Name:', profile.displayName);
        
        try {
          const email = profile.emails?.[0]?.value;
          
          if (!email) {
            console.error('❌ No email provided by Google');
            return done(new Error('No email from Google'));
          }

          // Check if user exists
          let user = DB.getUserByEmail(email);

          if (!user) {
            /**
             * LOGGING: New user creation
             * DO NOT REMOVE - tracks user acquisition
             */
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
            
            console.log('✅ User created:', userId, 'Credits:', user.credits);
          } else {
            console.log('✅ Existing user logged in:', user.id, 'Credits:', user.credits);
          }

          done(null, user);
        } catch (error) {
          const err = error as Error;
          console.error('❌ OAuth error:', err.message);
          console.error('Stack:', err.stack);
          done(err);
        }
      }
    )
  );
  
  console.log('✅ Google OAuth configured');
} else {
  console.warn('⚠️  Google OAuth NOT configured - missing CLIENT_ID or CLIENT_SECRET');
}

// ============================================================================
// AUTHENTICATION MIDDLEWARE
// ============================================================================

/**
 * Require authentication middleware
 * Protects routes that need a logged-in user
 */
const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  /**
   * LOGGING: Authentication check
   * DO NOT REMOVE - helps debug protected route access issues
   */
  console.log('🔒 Auth check for:', req.path);
  console.log('🔒 Authenticated:', req.isAuthenticated());
  console.log('🔒 Session ID:', req.sessionID);
  console.log('🔒 User:', req.user ? (req.user as User).email : 'none');
  
  if (req.isAuthenticated()) {
    return next();
  }
  
  console.warn('⚠️  Unauthorized access attempt to:', req.path);
  res.status(401).json({ error: 'Authentication required' });
};

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

/**
 * Initiate Google OAuth flow
 */
app.get('/auth/google', (req: Request, res: Response, next: NextFunction) => {
  console.log('🔐 Initiating Google OAuth flow...');
  passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

/**
 * Google OAuth callback
 * User returns here after authorizing on Google
 */
app.get('/auth/google/callback',
  (req: Request, res: Response, next: NextFunction) => {
    /**
     * LOGGING: OAuth callback received
     * DO NOT REMOVE - tracks OAuth flow completion
     */
    console.log('🔙 Google OAuth callback received');
    console.log('📊 Query params:', req.query);
    next();
  },
  passport.authenticate('google', { 
    failureRedirect: 'https://phone-lookup-frontend.onrender.com/?login=failed' 
  }),
  (req: Request, res: Response) => {
    const user = req.user as User;
    
    /**
     * LOGGING: OAuth success
     * DO NOT REMOVE - confirms successful authentication
     */
    console.log('✅ OAuth successful for:', user.email);
    console.log('🍪 Session ID:', req.sessionID);
    console.log('💰 User credits:', user.credits);
    console.log('🔄 Redirecting to frontend...');
    
    res.redirect('https://phone-lookup-frontend.onrender.com/?login=success');
  }
);

/**
 * Logout endpoint
 */
app.post('/auth/logout', (req: Request, res: Response) => {
  const user = req.user as User | undefined;
  
  /**
   * LOGGING: Logout request
   * DO NOT REMOVE - tracks user sessions
   */
  console.log('👋 Logout requested for:', user?.email || 'unknown');
  
  req.logout((err: Error | undefined) => {
    if (err) {
      console.error('❌ Logout error:', err);
      return res.status(500).json({ error: 'Logout failed' });
    }
    console.log('✅ Logout successful');
    res.json({ success: true });
  });
});

/**
 * Get current authenticated user
 */
app.get('/auth/me', (req: Request, res: Response) => {
  /**
   * LOGGING: User info request
   * DO NOT REMOVE - most frequent endpoint, helps debug auth state
   */
  console.log('👤 /auth/me called');
  console.log('🔒 Authenticated:', req.isAuthenticated());
  console.log('🍪 Session ID:', req.sessionID);
  console.log('👤 User:', req.user ? (req.user as User).email : 'none');
  
  if (req.isAuthenticated()) {
    const user = req.user as User;
    console.log('✅ Returning user data:', user.email, 'Credits:', user.credits);
    res.json({ user });
  } else {
    console.log('❌ No authenticated user');
    res.json({ user: null });
  }
});

// ============================================================================
// PAYMENT ROUTES
// ============================================================================

/**
 * Create Stripe checkout session
 * Protected: requires authentication
 */
app.post('/api/payment/create-checkout', requireAuth, async (req: Request, res: Response) => {
  const user = req.user as User;
  
  /**
   * LOGGING: Checkout creation
   * DO NOT REMOVE - tracks payment initiation
   */
  console.log('💳 Creating checkout session for:', user.email);
  console.log('💰 Current credits:', user.credits);
  
  try {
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
    console.log('🔗 Checkout URL:', session.url);
    
    res.json(session);
  } catch (error) {
    const err = error as Error;
    console.error('❌ Checkout creation error:', err.message);
    console.error('Stack:', err.stack);
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// PHONE LOOKUP ROUTES
// ============================================================================

/**
 * Phone lookup endpoint
 * Protected: requires authentication and credits
 */
app.post('/api/lookup', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const user = req.user as User;
  const { phoneNumber, countryCode } = req.body;

  /**
   * LOGGING: Lookup request
   * DO NOT REMOVE - tracks API usage and helps debug lookup issues
   */
  console.log('📞 Lookup request from:', user.email);
  console.log('📞 Phone:', phoneNumber, 'Country:', countryCode);
  console.log('💰 User credits before:', user.credits);

  try {
    if (!phoneNumber) {
      console.warn('⚠️  No phone number provided');
      res.status(400).json({ error: 'Phone number required' });
      return;
    }

    const normalizedNumber = phoneNumber.trim();

    // Check cache first
    console.log('💾 Checking cache for:', normalizedNumber);
    const cached = DB.getCachedLookup(user.id, normalizedNumber);
    
    if (cached) {
      /**
       * LOGGING: Cache hit
       * DO NOT REMOVE - tracks cache effectiveness and cost savings
       */
      console.log('✅ Cache hit! Returning cached data (no credit used)');
      const cachedData = JSON.parse(cached.lookup_data);
      res.json({ ...cachedData, fromCache: true });
      return;
    }
    
    console.log('❌ Cache miss - new lookup required');

    // Check credits
    const currentUser = DB.getUser(user.id);
    console.log('💰 Current user credits:', currentUser?.credits);
    
    if (!currentUser || currentUser.credits < 1) {
      console.warn('❌ Insufficient credits for user:', user.email);
      res.status(402).json({ 
        error: 'Insufficient credits', 
        credits: currentUser?.credits || 0 
      });
      return;
    }

    // Deduct credit (atomic operation)
    console.log('💸 Deducting 1 credit...');
    const deducted = DB.deductCredit(user.id);
    
    if (!deducted) {
      console.error('❌ Failed to deduct credit (race condition or no credits)');
      res.status(402).json({ error: 'Failed to deduct credit' });
      return;
    }
    
    console.log('✅ Credit deducted successfully');
    console.log('💰 New balance:', (currentUser.credits - 1));

    // Perform lookup
    console.log('🔍 Performing IPQS lookup...');
    const phoneInfo = await PhoneLookupService.lookup(phoneNumber, countryCode);
    console.log('✅ Lookup complete - Valid:', phoneInfo.valid);
    console.log('📊 Owner:', phoneInfo.ownerName || 'N/A');
    console.log('📊 Fraud Score:', phoneInfo.fraudScore);

    // Save to cache
    console.log('💾 Saving to cache for future free re-fetches...');
    DB.saveLookup(user.id, normalizedNumber, countryCode, phoneInfo);
    console.log('✅ Cached successfully');

    res.json({ ...phoneInfo, fromCache: false });
  } catch (error) {
    const err = error as Error;
    console.error('❌ Lookup error:', err.message);
    console.error('Stack:', err.stack);
    res.status(500).json({ error: 'Lookup failed' });
  }
});

// ============================================================================
// HEALTH CHECK
// ============================================================================

/**
 * Health check endpoint
 * Used by Render and frontend to verify service status
 */
app.get('/api/health', (req: Request, res: Response) => {
  /**
   * LOGGING: Health check
   * DO NOT REMOVE - helps monitor service availability
   */
  console.log('💚 Health check called from:', req.headers['user-agent']?.substring(0, 50));
  
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
    stripeConfigured: !!process.env.SECRET_STRIPE_SECRET_KEY,
    googleAuthConfigured: !!process.env.SECRET_GOOGLE_CLIENT_ID,
    webhookSecretConfigured: !!process.env.STRIPE_WEBHOOK_SECRET,
  };
  
  console.log('💚 Health status:', health);
  res.json(health);
});

// ============================================================================
// SERVER STARTUP
// ============================================================================

app.listen(PORT, '0.0.0.0', () => {
  /**
   * LOGGING: Server started
   * DO NOT REMOVE - confirms successful startup and shows configuration
   */
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  📞 Phone Lookup Pro - Server Running                      ║
║                                                            ║
║  Port: ${PORT}                                             ║
║  Environment: ${process.env.NODE_ENV || 'development'}    ║
║                                                            ║
║  Configuration Status:                                     ║
║  ${process.env.SECRET_IPQS_API_KEY ? '✅' : '❌'} IPQualityScore API                                  ║
║  ${process.env.SECRET_STRIPE_SECRET_KEY ? '✅' : '❌'} Stripe Secret Key                                  ║
║  ${process.env.SECRET_GOOGLE_CLIENT_ID ? '✅' : '❌'} Google OAuth Client                                ║
║  ${process.env.STRIPE_WEBHOOK_SECRET ? '✅' : '❌'} Stripe Webhook Secret                              ║
║                                                            ║
║  🔍 Logging: ENABLED (production debugging)               ║
║  ⚠️  DO NOT DISABLE LOGS - required for monitoring        ║
╚════════════════════════════════════════════════════════════╝
  `);
  
  console.log('🌐 Server ready to accept connections');
  console.log('📍 Webhook endpoint: /api/payment/webhook');
  console.log('📍 Health check: /api/health');
});

// ============================================================================
// HISTORY ROUTES
// ============================================================================

/**
 * Get user's lookup history
 * Returns recent lookups with cached data
 */
app.get('/api/history', requireAuth, (req: Request, res: Response) => {
  const user = req.user as User;
  
  /**
   * LOGGING: History request
   * DO NOT REMOVE - tracks feature usage
   */
  console.log('📜 History requested by:', user.email);
  
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const history = DB.getUserLookups(user.id, limit);
    
    console.log('✅ Returning', history.length, 'lookup records');
    
    // Transform for frontend
    const formattedHistory = history.map(record => ({
      id: record.id,
      phoneNumber: record.phone_number,
      countryCode: record.country_code,
      data: JSON.parse(record.lookup_data),
      createdAt: record.created_at,
    }));
    
    res.json(formattedHistory);
  } catch (error) {
    const err = error as Error;
    console.error('❌ History error:', err.message);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

/**
 * Get user's transaction history
 * Returns payment records
 */
app.get('/api/transactions', requireAuth, (req: Request, res: Response) => {
  const user = req.user as User;
  
  console.log('💳 Transactions requested by:', user.email);
  
  try {
    const transactions = DB.getUserTransactions(user.id);
    console.log('✅ Returning', transactions.length, 'transactions');
    res.json(transactions);
  } catch (error) {
    const err = error as Error;
    console.error('❌ Transaction history error:', err.message);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

console.log('✅ History routes registered');
