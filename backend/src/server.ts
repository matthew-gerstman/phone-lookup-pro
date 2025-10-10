/**
 * Phone Lookup Pro - Main Server
 * 
 * A production-ready phone intelligence system with:
 * - OAuth authentication (Google, expandable to Apple)
 * - Stripe payment processing ($0.99 for 10 credits)
 * - Smart lookup caching (free re-fetches)
 * - IPQualityScore API integration
 * 
 * Architecture:
 * - Service layer pattern for business logic
 * - Middleware for authentication and validation
 * - RESTful API design
 * - SQLite for data persistence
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

// ============================================================================
// MIDDLEWARE CONFIGURATION
// ============================================================================

/**
 * CORS Configuration
 * 
 * Allow credentials (cookies) for session management.
 * In production, specify exact origins for security.
 */
app.use(cors({
  origin: true,              // Accept all origins in dev (restrict in prod)
  credentials: true,         // Allow cookies for sessions
}));

/**
 * Body parsing middleware
 * Parses JSON request bodies for API endpoints
 */
app.use(express.json());

/**
 * Session middleware
 * 
 * Sessions store user authentication state in cookies.
 * We use server-side sessions (not JWT) for simplicity and security.
 * 
 * Security considerations:
 * - httpOnly: Prevents XSS attacks
 * - secure: Should be true in production (HTTPS only)
 * - maxAge: 7 days keeps users logged in
 */
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-in-production',
  resave: false,            // Don't save session if unmodified
  saveUninitialized: false, // Don't create session until something stored
  cookie: {
    secure: process.env.NODE_ENV === 'production', // HTTPS only in prod
    httpOnly: true,         // Prevent JavaScript access (XSS protection)
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
}));

/**
 * Initialize Passport authentication
 */
app.use(passport.initialize());
app.use(passport.session());

// ============================================================================
// PASSPORT CONFIGURATION
// ============================================================================

/**
 * Serialize user for session storage
 * Only store user ID to keep session data minimal
 */
passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

/**
 * Deserialize user from session
 * Fetch full user data from database on each request
 */
passport.deserializeUser((id: string, done) => {
  const user = DB.getUser(id);
  done(null, user);
});

/**
 * Google OAuth Strategy Configuration
 * 
 * Handles the OAuth flow with Google:
 * 1. User clicks "Sign in with Google"
 * 2. Redirected to Google for authorization
 * 3. Google redirects back with authorization code
 * 4. We exchange code for user profile
 * 5. Create or update user in our database
 */
if (process.env.SECRET_GOOGLE_CLIENT_ID && process.env.SECRET_GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.SECRET_GOOGLE_CLIENT_ID,
        clientSecret: process.env.SECRET_GOOGLE_CLIENT_SECRET,
        callbackURL: '/auth/google/callback',
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) {
            return done(new Error('No email from Google'));
          }

          // Find existing user by email
          let user = DB.getUserByEmail(email);

          if (!user) {
            // First login: create new user
            const userId = crypto.randomUUID();
            user = DB.createUser({
              id: userId,
              email,
              name: profile.displayName,
              provider: 'google',
              provider_id: profile.id,
              credits: 0, // Start with 0 credits (must purchase)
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

// ============================================================================
// AUTHENTICATION MIDDLEWARE
// ============================================================================

/**
 * Require authentication middleware
 * 
 * Protects routes that require a logged-in user.
 * Returns 401 Unauthorized if user is not authenticated.
 * 
 * Usage:
 *   app.post('/api/protected-route', requireAuth, handler)
 */
const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ error: 'Authentication required' });
};

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

/**
 * Initiate Google OAuth flow
 * Redirects user to Google's login page
 */
app.get('/auth/google', passport.authenticate('google', {
  scope: ['profile', 'email'],
}));

/**
 * Google OAuth callback
 * 
 * Google redirects here after user authorizes.
 * Passport handles the token exchange and user creation.
 * On success, redirect to app homepage with login success flag.
 */
app.get(
  '/auth/google/callback',
  passport.authenticate('google', { failureRedirect: 'https://phone-lookup-frontend.onrender.com/?login=failed' }),
  (req, res) => {
    res.redirect('https://phone-lookup-frontend.onrender.com/?login=success');
  }
);

/**
 * Logout endpoint
 * Destroys session and logs user out
 */
app.post('/auth/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }
    res.json({ success: true });
  });
});

/**
 * Get current user
 * Returns user profile if authenticated, null otherwise
 */
app.get('/auth/me', (req, res) => {
  if (req.isAuthenticated()) {
    res.json({ user: req.user });
  } else {
    res.json({ user: null });
  }
});

// ============================================================================
// PHONE LOOKUP ROUTES
// ============================================================================

/**
 * Phone lookup endpoint (protected)
 * 
 * Flow:
 * 1. Check if user is authenticated
 * 2. Check cache for previous lookup (free if found)
 * 3. Check user has credits
 * 4. Deduct 1 credit
 * 5. Perform lookup via IPQualityScore
 * 6. Save to cache for future free re-fetches
 * 7. Return results
 */
app.post('/api/lookup', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const { phoneNumber, countryCode } = req.body;
    const user = req.user as User;

    // Validate input
    if (!phoneNumber) {
      res.status(400).json({ error: 'Phone number is required' });
      return;
    }

    // Normalize phone number for consistent caching
    const normalizedNumber = phoneNumber.trim();

    // Step 1: Check cache first (free re-fetch)
    const cached = DB.getCachedLookup(user.id, normalizedNumber);
    if (cached) {
      const cachedData = JSON.parse(cached.lookup_data);
      res.json({ ...cachedData, fromCache: true });
      return;
    }

    // Step 2: Check user has sufficient credits
    const currentUser = DB.getUser(user.id);
    if (!currentUser || currentUser.credits < 1) {
      res.status(402).json({ 
        error: 'Insufficient credits', 
        credits: currentUser?.credits || 0 
      });
      return;
    }

    // Step 3: Deduct credit (atomic operation prevents race conditions)
    if (!DB.deductCredit(user.id)) {
      res.status(402).json({ error: 'Failed to deduct credit' });
      return;
    }

    // Step 4: Perform lookup
    const phoneInfo = await PhoneLookupService.lookup(phoneNumber, countryCode);

    // Step 5: Save to cache for future free re-fetches
    DB.saveLookup(user.id, normalizedNumber, countryCode, phoneInfo);

    // Step 6: Return results
    res.json({ ...phoneInfo, fromCache: false });

  } catch (error: any) {
    console.error('Lookup error:', error);
    res.status(500).json({ error: 'Lookup failed' });
  }
});

// ============================================================================
// PAYMENT ROUTES
// ============================================================================

/**
 * Create Stripe checkout session (protected)
 * 
 * Generates a Stripe Checkout URL where users can pay.
 * User is redirected to Stripe's hosted payment page.
 */
app.post('/api/payment/create-checkout', requireAuth, async (req, res) => {
  try {
    const user = req.user as User;
    const origin = req.headers.origin || 'http://localhost:5173';

    // Import payment service here to avoid initialization errors
    const { PaymentService } = await import('./services/payment.service');
    
    const session = await PaymentService.createCheckoutSession(
      user.id,
      `${origin}/?payment=success`,
      `${origin}/?payment=cancelled`
    );

    res.json(session);
  } catch (error: any) {
    console.error('Checkout error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Stripe webhook endpoint
 * 
 * Receives payment confirmation from Stripe.
 * Must use raw body for signature verification.
 * 
 * Important: This endpoint must be registered in Stripe dashboard
 */
app.post(
  '/api/payment/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    try {
      const signature = req.headers['stripe-signature'] as string;
      
      const { PaymentService } = await import('./services/payment.service');
      const success = await PaymentService.processWebhook(req.body, signature);

      if (success) {
        res.json({ received: true });
      } else {
        res.status(400).json({ error: 'Webhook processing failed' });
      }
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }
);

// ============================================================================
// HEALTH & STATUS ROUTES
// ============================================================================

/**
 * Health check endpoint
 * 
 * Used by:
 * - Render.com to verify service is running
 * - Frontend to check API availability
 * - Monitoring systems
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    apiConfigured: !!process.env.SECRET_IPQS_API_KEY,
    stripeConfigured: !!process.env.SECRET_STRIPE_SECRET_KEY,
    googleAuthConfigured: !!process.env.SECRET_GOOGLE_CLIENT_ID,
  });
});

// ============================================================================
// SERVER STARTUP
// ============================================================================

/**
 * Start the Express server
 * 
 * Binds to 0.0.0.0 to accept connections from any network interface.
 * This is required for deployment platforms like Render.
 */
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
╚════════════════════════════════════════════════════════════╝
  `);
});
