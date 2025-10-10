/**
 * Database Layer - SQLite with Better-SQLite3
 * WITH PROPER DIRECTORY INITIALIZATION
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

export interface User {
  id: string;
  email: string;
  name?: string;
  provider: string;
  provider_id: string;
  credits: number;
  created_at: string;
  last_login: string;
}

export interface LookupHistory {
  id: number;
  user_id: string;
  phone_number: string;
  country_code: string;
  lookup_data: string;
  created_at: string;
}

export interface Transaction {
  id: number;
  user_id: string;
  stripe_payment_id: string;
  credits_purchased: number;
  amount_cents: number;
  created_at: string;
}

/**
 * CRITICAL: Ensure /data directory exists BEFORE opening database
 * 
 * Render creates /data but we need to verify it's accessible.
 * If it doesn't exist, we have a fallback to ./data for local dev.
 */
const dataDir = '/data';
const fallbackDir = path.join(__dirname, '../data');

let dbPath: string;

// Try to use /data (Render persistent disk)
if (fs.existsSync(dataDir)) {
  console.log('✅ Using Render persistent disk:', dataDir);
  dbPath = path.join(dataDir, 'phone-lookup.db');
} else {
  // Fallback for local development
  console.log('ℹ️  /data not found, using local directory');
  if (!fs.existsSync(fallbackDir)) {
    fs.mkdirSync(fallbackDir, { recursive: true });
  }
  dbPath = path.join(fallbackDir, 'phone-lookup.db');
}

console.log('💾 Database path:', dbPath);

/**
 * Initialize database connection
 * Now safe because we verified directory exists above
 */
const db = new Database(dbPath);
console.log('✅ Database connected successfully');

/**
 * Initialize schema
 */
console.log('📊 Initializing database schema...');

db.exec(`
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

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    stripe_payment_id TEXT,
    credits_purchased INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_lookup_user_phone ON lookup_history(user_id, phone_number);
  CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
`);

console.log('✅ Database schema initialized');

/**
 * Database Access Layer
 */
export class DB {
  static getUser(id: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined;
  }

  static getUserByEmail(email: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as User | undefined;
  }

  static createUser(user: Omit<User, 'created_at' | 'last_login'>): User {
    console.log('🆕 Creating user:', user.email);
    
    db.prepare(`
      INSERT INTO users (id, email, name, provider, provider_id, credits)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(user.id, user.email, user.name, user.provider, user.provider_id, user.credits);
    
    const created = this.getUser(user.id)!;
    console.log('✅ User created with', created.credits, 'credits');
    return created;
  }

  static updateUserCredits(userId: string, credits: number): void {
    console.log('💰 Adding', credits, 'credits to user:', userId);
    
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?')
      .run(credits, userId);
    
    const user = this.getUser(userId);
    console.log('✅ User now has', user?.credits, 'credits');
  }

  static deductCredit(userId: string): boolean {
    console.log('💸 Deducting 1 credit from:', userId);
    
    const result = db.prepare(
      'UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0'
    ).run(userId);
    
    const success = result.changes > 0;
    console.log(success ? '✅ Credit deducted' : '❌ No credits');
    return success;
  }

  static getCachedLookup(userId: string, phoneNumber: string): LookupHistory | undefined {
    return db.prepare(
      'SELECT * FROM lookup_history WHERE user_id = ? AND phone_number = ?'
    ).get(userId, phoneNumber) as LookupHistory | undefined;
  }

  static saveLookup(userId: string, phoneNumber: string, countryCode: string, data: any): void {
    console.log('💾 Caching lookup:', phoneNumber);
    
    db.prepare(`
      INSERT OR REPLACE INTO lookup_history (user_id, phone_number, country_code, lookup_data)
      VALUES (?, ?, ?, ?)
    `).run(userId, phoneNumber, countryCode, JSON.stringify(data));
    
    console.log('✅ Cached');
  }

  static addTransaction(userId: string, stripePaymentId: string, credits: number, amountCents: number): void {
    console.log('📝 Recording transaction:', credits, 'credits');
    
    db.prepare(`
      INSERT INTO transactions (user_id, stripe_payment_id, credits_purchased, amount_cents)
      VALUES (?, ?, ?, ?)
    `).run(userId, stripePaymentId, credits, amountCents);
    
    console.log('✅ Transaction recorded');
  }

  static getUserTransactions(userId: string): Transaction[] {
    return db.prepare(
      'SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC'
    ).all(userId) as Transaction[];
  }

  static getUserLookups(userId: string, limit: number = 50): LookupHistory[] {
    return db.prepare(
      'SELECT * FROM lookup_history WHERE user_id = ? ORDER BY created_at DESC LIMIT ?'
    ).all(userId, limit) as LookupHistory[];
  }
}

export default db;
