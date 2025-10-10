/**
 * Authentication Service
 * 
 * Handles OAuth authentication with Google (and future providers like Apple).
 * 
 * Design decisions:
 * - Passport.js for OAuth standardization
 * - Session-based auth (simpler than JWT for this use case)
 * - User creation on first login (no separate registration)
 */

import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { DB, User } from '../database';
import crypto from 'crypto';

/**
 * OAuth profile from provider
 */
interface OAuthProfile {
  id: string;
  displayName?: string;
  emails?: Array<{ value: string }>;
}

/**
 * Initialize Passport with OAuth strategies
 * 
 * This sets up the authentication middleware that handles:
 * - OAuth redirects and callbacks
 * - User session serialization
 * - Provider-specific configuration
 */
export class AuthService {
  /**
   * Configure Passport serialization
   * 
   * Serialization determines what data is stored in the session cookie.
   * We only store the user ID to keep cookies small and secure.
   */
  static initializePassport(): void {
    // Store only user ID in session (lightweight)
    passport.serializeUser((user: any, done) => {
      done(null, user.id);
    });

    // Fetch full user data on each request
    passport.deserializeUser((id: string, done) => {
      const user = DB.getUser(id);
      done(null, user);
    });
  }

  /**
   * Configure Google OAuth strategy
   * 
   * Google OAuth flow:
   * 1. User clicks "Sign in with Google"
   * 2. Redirected to Google login
   * 3. User authorizes app
   * 4. Google redirects to callback with code
   * 5. We exchange code for profile
   * 6. Create or update user in database
   */
  static configureGoogle(): void {
    const clientID = process.env.SECRET_GOOGLE_CLIENT_ID;
    const clientSecret = process.env.SECRET_GOOGLE_CLIENT_SECRET;

    if (!clientID || !clientSecret) {
      console.warn('Google OAuth not configured - sign in will not work');
      return;
    }

    passport.use(
      new GoogleStrategy(
        {
          clientID,
          clientSecret,
          callbackURL: '/auth/google/callback',
        },
        async (accessToken, refreshToken, profile, done) => {
          try {
            // Extract email from OAuth profile
            const email = profile.emails?.[0]?.value;
            if (!email) {
              return done(new Error('No email provided by Google'));
            }

            // Check if user exists
            let user = DB.getUserByEmail(email);

            if (!user) {
              // First-time login: create new user with 0 credits
              const userId = crypto.randomUUID();
              user = DB.createUser({
                id: userId,
                email,
                name: profile.displayName,
                provider: 'google',
                provider_id: profile.id,
                credits: 0, // Users start with 0 credits (must purchase)
              });
              
              console.log(`New user created: ${email}`);
            } else {
              console.log(`Existing user logged in: ${email}`);
            }

            done(null, user);
          } catch (error) {
            done(error as Error);
          }
        }
      )
    );
  }

  /**
   * Initialize all authentication strategies
   * Call this once at server startup
   */
  static initialize(): void {
    this.initializePassport();
    this.configureGoogle();
    // Future: Add Apple, Facebook, etc.
  }
}
