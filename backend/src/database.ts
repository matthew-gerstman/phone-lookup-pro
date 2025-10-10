/**
 * Database Layer
 * WITH EXTENSIVE LOGGING FOR DEBUGGING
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
  is_admin: number;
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
 * Find database directory with extensive logging
 */
function getDatabasePath(): string {
  console.log('🔍 === DATABASE PATH DETECTION ===');
  
  // Render mounts disk at /opt/render/project/src/backend/data
  const renderPath = '/opt/render/project/src/backend/data';
  const localPath = path.join(__dirname, '../data');
  
  console.log('📂 Checking Render path:', renderPath);
  console.log('📂 Exists?', fs.existsSync(renderPath));
  
  if (fs.existsSync(renderPath)) {
    try {
      // Test if writable
      const testFile = path.join(renderPath, '.write-test');
      console.log('✍️  Testing write access...');
      fs.writeFileSync(testFile, 'test');
      fs.unlinkSync(testFile);
      console.log('✅ Render path is writable');
      
      const dbPath = path.join(renderPath, 'phone-lookup.db');
      console.log('💾 Using database path:', dbPath);
      return dbPath;
    } catch (error) {
      console.error('❌ Render path not writable:', (error as Error).message);
    }
  }
  
  // Fallback to local
  console.log('📂 Using local path:', localPath);
  if (!fs.existsSync(localPath)) {
    console.log('📁 Creating local directory...');
    fs.mkdirSync(localPath, { recursive: true });
  }
  
  const dbPath = path.join(localPath, 'phone-lookup.db');
  console.log('💾 Using database path:', dbPath);
  return dbPath;
}

const dbPath = getDatabasePath();

console.log('🔌 Opening database connection...');
const db = new Database(dbPath);
console.log('✅ Database connected successfully');

console.log('📊 Initializing database schema...');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    provider TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    credits INTEGER DEFAULT 0,
    is_admin INTEGER DEFAULT 0,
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
  CREATE INDEX IF NOT EXISTS idx_users_admin ON users(is_admin);
`);

console.log('✅ Database schema initialized');

export class DB {
  static getUser(id: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined;
  }

  static getUserByEmail(email: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as User | undefined;
  }

  static createUser(user: Omit<User, 'created_at' | 'last_login' | 'is_admin'>): User {
    console.log('🆕 Creating user:', user.email);
    db.prepare(`
      INSERT INTO users (id, email, name, provider, provider_id, credits, is_admin)
      VALUES (?, ?, ?, ?, ?, ?, 0)
    `).run(user.id, user.email, user.name, user.provider, user.provider_id, user.credits);
    return this.getUser(user.id)!;
  }

  static updateUserCredits(userId: string, credits: number): void {
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(credits, userId);
  }

  static deductCredit(userId: string): boolean {
    const result = db.prepare(
      'UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0'
    ).run(userId);
    return result.changes > 0;
  }

  static getCachedLookup(userId: string, phoneNumber: string): LookupHistory | undefined {
    return db.prepare(
      'SELECT * FROM lookup_history WHERE user_id = ? AND phone_number = ?'
    ).get(userId, phoneNumber) as LookupHistory | undefined;
  }

  static saveLookup(userId: string, phoneNumber: string, countryCode: string, data: any): void {
    db.prepare(`
      INSERT OR REPLACE INTO lookup_history (user_id, phone_number, country_code, lookup_data)
      VALUES (?, ?, ?, ?)
    `).run(userId, phoneNumber, countryCode, JSON.stringify(data));
  }

  static addTransaction(userId: string, stripePaymentId: string, credits: number, amountCents: number): void {
    db.prepare(`
      INSERT INTO transactions (user_id, stripe_payment_id, credits_purchased, amount_cents)
      VALUES (?, ?, ?, ?)
    `).run(userId, stripePaymentId, credits, amountCents);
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

  // Admin methods
  static getAllUsers(): User[] {
    return db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as User[];
  }

  static setUserAdmin(userId: string, isAdmin: boolean): void {
    db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(isAdmin ? 1 : 0, userId);
  }

  static isUserAdmin(userId: string): boolean {
    const user = this.getUser(userId);
    return user?.is_admin === 1;
  }

  static setUserCredits(userId: string, credits: number): void {
    db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(credits, userId);
  }

  static getAllLookupsForUser(userId: string): LookupHistory[] {
    return db.prepare(
      'SELECT * FROM lookup_history WHERE user_id = ? ORDER BY created_at DESC'
    ).all(userId) as LookupHistory[];
  }
}

export default db;
