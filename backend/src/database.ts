/**
 * Database Layer - SQLite with Better-SQLite3
 * 
 * This module handles all database operations for the phone lookup system.
 * We use SQLite for simplicity and portability, with better-sqlite3 for
 * synchronous operations (faster and simpler than async in this use case).
 * 
 * Schema Design:
 * - users: OAuth user profiles with credit balance
 * - lookup_history: Cached phone lookups (enables free re-fetches)
 * - transactions: Payment history for audit trail
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

/**
 * User entity from OAuth providers (Google, Apple)
 */
export interface User {
  id: string;              // UUID v4
  email: string;           // Primary identifier
  name?: string;           // Display name from OAuth
  provider: string;        // 'google' | 'apple'
  provider_id: string;     // OAuth provider's user ID
  credits: number;         // Remaining lookup credits
  created_at: string;      // ISO timestamp
  last_login: string;      // ISO timestamp
}

/**
 * Cached phone lookup result
 * Stored as JSON to preserve all IPQS fields
 */
export interface LookupHistory {
  id: number;              // Auto-increment
  user_id: string;         // Foreign key to users
  phone_number: string;    // E.164 format (e.g., +14155552671)
  country_code: string;    // ISO country code (e.g., 'US')
  lookup_data: string;     // Serialized PhoneInfo JSON
  created_at: string;      // ISO timestamp
}

/**
 * Payment transaction record
 * Tracks all Stripe payments for audit and reconciliation
 */
export interface Transaction {
  id: number;
  user_id: string;
  stripe_payment_id: string;
  credits_purchased: number;
  amount_cents: number;    // Stored in cents to avoid float precision issues
  created_at: string;
}

/**
 * Initialize database connection and schema
 * 
 * We create the data directory if it doesn't exist to avoid runtime errors.
 * The database file is created automatically by better-sqlite3 if missing.
 */
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(path.join(dataDir, 'phone-lookup.db'));

/**
 * Initialize database schema
 * 
 * Using IF NOT EXISTS allows safe re-runs without errors.
 * Indexes are created for common query patterns to improve performance.
 * UNIQUE constraints prevent duplicate lookups per user.
 */
db.exec(`
  -- Users table: OAuth profiles with credit balance
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    provider TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    credits INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_login DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Lookup history: Cached phone intelligence data
  -- UNIQUE(user_id, phone_number) prevents duplicate caches per user
  CREATE TABLE IF NOT EXISTS lookup_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    country_code TEXT NOT NULL,
    lookup_data TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    UNIQUE(user_id, phone_number)
  );

  -- Transactions: Payment audit trail
  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    stripe_payment_id TEXT,
    credits_purchased INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Performance indexes for common queries
  CREATE INDEX IF NOT EXISTS idx_lookup_user_phone 
    ON lookup_history(user_id, phone_number);
  
  CREATE INDEX IF NOT EXISTS idx_transactions_user 
    ON transactions(user_id);
`);

/**
 * Database Access Layer
 * 
 * All database operations are abstracted into static methods for:
 * - Type safety with TypeScript
 * - Consistent error handling
 * - Easy testing and mocking
 * - Clear separation of concerns
 */
export class DB {
  /**
   * Get user by ID
   * @param id - User UUID
   * @returns User object or undefined if not found
   */
  static getUser(id: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined;
  }

  /**
   * Get user by email address
   * Used during OAuth login to find existing users
   * @param email - User's email from OAuth provider
   * @returns User object or undefined if not found
   */
  static getUserByEmail(email: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as User | undefined;
  }

  /**
   * Create new user from OAuth data
   * @param user - User data (without timestamps)
   * @returns Created user with timestamps
   */
  static createUser(user: Omit<User, 'created_at' | 'last_login'>): User {
    db.prepare(`
      INSERT INTO users (id, email, name, provider, provider_id, credits)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(user.id, user.email, user.name, user.provider, user.provider_id, user.credits);
    
    return this.getUser(user.id)!;
  }

  /**
   * Add credits to user account
   * Used after successful Stripe payment
   * @param userId - User UUID
   * @param credits - Number of credits to add
   */
  static updateUserCredits(userId: string, credits: number): void {
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?')
      .run(credits, userId);
  }

  /**
   * Deduct one credit from user account
   * Uses atomic SQL operation to prevent race conditions
   * @param userId - User UUID
   * @returns true if credit was deducted, false if insufficient credits
   */
  static deductCredit(userId: string): boolean {
    // Only deduct if user has credits (prevents negative balance)
    const result = db.prepare(
      'UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0'
    ).run(userId);
    
    return result.changes > 0;
  }

  /**
   * Get cached lookup result
   * Enables free re-fetches of previously searched numbers
   * @param userId - User UUID
   * @param phoneNumber - Phone number in E.164 format
   * @returns Cached lookup or undefined if not found
   */
  static getCachedLookup(userId: string, phoneNumber: string): LookupHistory | undefined {
    return db.prepare(
      'SELECT * FROM lookup_history WHERE user_id = ? AND phone_number = ?'
    ).get(userId, phoneNumber) as LookupHistory | undefined;
  }

  /**
   * Save lookup result to cache
   * Uses INSERT OR REPLACE to update existing cache entries
   * @param userId - User UUID
   * @param phoneNumber - Phone number in E.164 format
   * @param countryCode - ISO country code
   * @param data - Phone intelligence data to cache
   */
  static saveLookup(
    userId: string, 
    phoneNumber: string, 
    countryCode: string, 
    data: any
  ): void {
    db.prepare(`
      INSERT OR REPLACE INTO lookup_history 
        (user_id, phone_number, country_code, lookup_data)
      VALUES (?, ?, ?, ?)
    `).run(userId, phoneNumber, countryCode, JSON.stringify(data));
  }

  /**
   * Record payment transaction
   * Creates audit trail for all purchases
   * @param userId - User UUID
   * @param stripePaymentId - Stripe payment intent ID
   * @param credits - Number of credits purchased
   * @param amountCents - Amount paid in cents (avoids float precision issues)
   */
  static addTransaction(
    userId: string,
    stripePaymentId: string,
    credits: number,
    amountCents: number
  ): void {
    db.prepare(`
      INSERT INTO transactions 
        (user_id, stripe_payment_id, credits_purchased, amount_cents)
      VALUES (?, ?, ?, ?)
    `).run(userId, stripePaymentId, credits, amountCents);
  }

  /**
   * Get user's transaction history
   * @param userId - User UUID
   * @returns Array of transactions, newest first
   */
  static getUserTransactions(userId: string): Transaction[] {
    return db.prepare(
      'SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC'
    ).all(userId) as Transaction[];
  }

  /**
   * Get user's lookup history
   * @param userId - User UUID
   * @param limit - Maximum number of results (default: 50)
   * @returns Array of lookup history, newest first
   */
  static getUserLookups(userId: string, limit: number = 50): LookupHistory[] {
    return db.prepare(
      'SELECT * FROM lookup_history WHERE user_id = ? ORDER BY created_at DESC LIMIT ?'
    ).all(userId, limit) as LookupHistory[];
  }
}

export default db;
