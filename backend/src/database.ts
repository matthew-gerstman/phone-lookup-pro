import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(__dirname, '../data/phone-lookup.db'));

// Initialize database schema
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

export class DB {
  static getUser(id: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined;
  }

  static getUserByEmail(email: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as User | undefined;
  }

  static createUser(user: Omit<User, 'created_at' | 'last_login'>): User {
    db.prepare(`
      INSERT INTO users (id, email, name, provider, provider_id, credits)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(user.id, user.email, user.name, user.provider, user.provider_id, user.credits);
    
    return this.getUser(user.id)!;
  }

  static updateUserCredits(userId: string, credits: number): void {
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(credits, userId);
  }

  static deductCredit(userId: string): boolean {
    const result = db.prepare('UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0').run(userId);
    return result.changes > 0;
  }

  static getCachedLookup(userId: string, phoneNumber: string): LookupHistory | undefined {
    return db.prepare('SELECT * FROM lookup_history WHERE user_id = ? AND phone_number = ?')
      .get(userId, phoneNumber) as LookupHistory | undefined;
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
}

// Create data directory
import fs from 'fs';
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export default db;
