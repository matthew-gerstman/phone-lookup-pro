/**
 * API Service Layer
 * WITH COMPREHENSIVE LOGGING AND BETTER ERROR MESSAGES
 */

import type { User, PhoneData, CountryCode } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

console.log('🔧 API Service initialized');
console.log('🌐 API_URL:', API_URL);

/**
 * Custom error class with user-friendly messages
 */
class APIErrorWithMessage extends Error {
  constructor(
    message: string,
    public userMessage: string,
    public statusCode?: number
  ) {
    super(message);
    this.name = 'APIError';
  }
}

export class API {
  /**
   * Handle API errors with user-friendly messages
   */
  private static handleError(error: any, context: string): never {
    console.error(`❌ ${context} error:`, error);
    
    if (error instanceof APIErrorWithMessage) {
      throw error;
    }
    
    if (error.message) {
      throw new APIErrorWithMessage(error.message, error.message);
    }
    
    throw new APIErrorWithMessage(
      `${context} failed`,
      'Something went wrong. Please try again.'
    );
  }

  /**
   * Get current authenticated user
   */
  static async getCurrentUser(): Promise<User | null> {
    console.log('👤 Fetching current user...');
    
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        credentials: 'include',
      });
      
      console.log('📨 /auth/me response:', response.status);
      
      const data = await response.json();
      console.log('👤 User data:', data.user ? `${data.user.email} (${data.user.credits} credits)` : 'null');
      
      return data.user;
    } catch (error) {
      console.error('❌ Failed to fetch user:', error);
      return null;
    }
  }

  /**
   * Perform phone lookup
   */
  static async lookupPhone(
    phoneNumber: string,
    countryCode: CountryCode
  ): Promise<PhoneData> {
    console.log('📞 Looking up:', phoneNumber, countryCode);
    
    try {
      const response = await fetch(`${API_URL}/api/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phoneNumber, countryCode }),
      });

      console.log('📨 Lookup response:', response.status);
      
      const data = await response.json();

      if (!response.ok) {
        console.error('❌ Lookup failed:', data);
        
        // Better error messages based on status code
        if (response.status === 401) {
          throw new APIErrorWithMessage(
            'Unauthorized',
            'Please sign in to perform lookups',
            401
          );
        }
        
        if (response.status === 402) {
          throw new APIErrorWithMessage(
            'Insufficient credits',
            `You need credits to perform lookups. You have ${data.credits || 0} credits remaining. Buy more to continue!`,
            402
          );
        }
        
        if (response.status === 400) {
          throw new APIErrorWithMessage(
            'Invalid input',
            'Please enter a valid phone number (e.g., +1-555-123-4567 or (555) 123-4567)',
            400
          );
        }
        
        throw new APIErrorWithMessage(
          data.error || 'Lookup failed',
          data.error || 'Unable to lookup phone number. Please try again.',
          response.status
        );
      }

      console.log('✅ Lookup successful');
      console.log('💾 From cache:', data.fromCache);
      console.log('📊 Valid:', data.valid, 'Owner:', data.ownerName || 'N/A');
      
      return data as PhoneData;
    } catch (error) {
      this.handleError(error, 'Phone lookup');
    }
  }

  /**
   * Get lookup history
   */
  static async getHistory(limit: number = 50): Promise<any[]> {
    console.log('📜 Fetching lookup history...');
    
    try {
      const response = await fetch(`${API_URL}/api/history?limit=${limit}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch history');
      }

      const data = await response.json();
      console.log('✅ History loaded:', data.length, 'records');
      return data;
    } catch (error) {
      this.handleError(error, 'History fetch');
    }
  }

  /**
   * Get transaction history
   */
  static async getTransactions(): Promise<any[]> {
    console.log('💳 Fetching transactions...');
    
    try {
      const response = await fetch(`${API_URL}/api/transactions`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch transactions');
      }

      const data = await response.json();
      console.log('✅ Transactions loaded:', data.length, 'records');
      return data;
    } catch (error) {
      this.handleError(error, 'Transaction fetch');
    }
  }

  /**
   * Create Stripe checkout session
   */
  static async createCheckoutSession(): Promise<{ sessionId: string; url: string }> {
    console.log('💳 Creating checkout session...');
    
    try {
      const response = await fetch(`${API_URL}/api/payment/create-checkout`, {
        method: 'POST',
        credentials: 'include',
      });

      console.log('📨 Checkout response:', response.status);

      if (!response.ok) {
        if (response.status === 401) {
          throw new APIErrorWithMessage(
            'Unauthorized',
            'Please sign in to purchase credits',
            401
          );
        }
        
        throw new Error('Failed to create checkout session');
      }

      const data = await response.json();
      console.log('✅ Checkout session created');
      return data;
    } catch (error) {
      this.handleError(error, 'Checkout');
    }
  }

  /**
   * Logout current user
   */
  static async logout(): Promise<void> {
    console.log('👋 Logging out...');
    
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      
      console.log('✅ Logged out successfully');
    } catch (error) {
      this.handleError(error, 'Health check');
    }
  }

  // Admin API methods
  static async getAdminUsers(): Promise<any[]> {
    console.log('🔐 Fetching all users (admin)...');
    
    try {
      const response = await fetch(`${API_URL}/api/admin/users`, {
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 403) {
          throw new APIErrorWithMessage(
            'Forbidden',
            'Admin access required',
            403
          );
        }
        throw new Error('Failed to fetch users');
      }

      const data = await response.json();
      console.log('✅ Users loaded:', data.length);
      return data;
    } catch (error) {
      this.handleError(error, 'Admin users fetch');
    }
  }

  static async setAdminUserCredits(userId: string, credits: number): Promise<void> {
    console.log('💰 Setting user credits (admin):', userId, credits);
    
    try {
      const response = await fetch(`${API_URL}/api/admin/users/${userId}/credits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ credits }),
      });

      if (!response.ok) {
        throw new Error('Failed to update credits');
      }

      console.log('✅ Credits updated');
    } catch (error) {
      this.handleError(error, 'Admin credit update');
    }
  }

  static async getAdminUserLookups(userId: string): Promise<any[]> {
    console.log('📞 Fetching user lookups (admin):', userId);
    
    try {
      const response = await fetch(`${API_URL}/api/admin/users/${userId}/lookups`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch lookups');
      }

      const data = await response.json();
      console.log('✅ Lookups loaded:', data.length);
      return data;
    } catch (error) {
      this.handleError(error, 'Admin lookups fetch');
    }
  }
}
