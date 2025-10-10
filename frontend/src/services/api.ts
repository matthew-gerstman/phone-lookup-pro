/**
 * API Service Layer
 * 
 * Centralized API communication with type-safe methods.
 * All backend communication flows through this service.
 * 
 * Benefits:
 * - Single source of truth for API endpoints
 * - Consistent error handling
 * - Easy to mock for testing
 * - Type-safe request/response
 */

import type { User, PhoneData, CountryCode, APIError } from '../types';

/**
 * Base API URL from environment
 * Defaults to localhost for development
 */
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/**
 * API Service Class
 * All methods are static for simplicity (no state needed)
 */
export class API {
  /**
   * Fetch current authenticated user
   * 
   * @returns User object if authenticated, null otherwise
   */
  static async getCurrentUser(): Promise<User | null> {
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        credentials: 'include', // Send cookies for session
      });
      
      const data = await response.json();
      return data.user;
    } catch (error) {
      console.error('Failed to fetch user:', error);
      return null;
    }
  }

  /**
   * Perform phone lookup
   * 
   * This is the core feature - fetches phone intelligence data.
   * May return cached data (free) or perform new lookup (costs 1 credit).
   * 
   * @param phoneNumber - Phone number to lookup
   * @param countryCode - Country code for context
   * @returns Phone intelligence data
   * @throws Error if lookup fails or user lacks credits
   */
  static async lookupPhone(
    phoneNumber: string,
    countryCode: CountryCode
  ): Promise<PhoneData> {
    const response = await fetch(`${API_URL}/api/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ phoneNumber, countryCode }),
    });

    const data = await response.json();

    if (!response.ok) {
      // Handle specific error cases
      if (response.status === 402) {
        throw new Error('Insufficient credits! Buy more to continue.');
      }
      throw new Error((data as APIError).error || 'Lookup failed');
    }

    return data as PhoneData;
  }

  /**
   * Create Stripe checkout session
   * 
   * Initiates payment flow by creating a Stripe Checkout session.
   * Returns URL to redirect user to Stripe's payment page.
   * 
   * @returns Checkout session with URL
   * @throws Error if checkout creation fails
   */
  static async createCheckoutSession(): Promise<{ sessionId: string; url: string }> {
    const response = await fetch(`${API_URL}/api/payment/create-checkout`, {
      method: 'POST',
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error('Failed to create checkout session');
    }

    return response.json();
  }

  /**
   * Logout current user
   * Destroys server-side session
   */
  static async logout(): Promise<void> {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  }

  /**
   * Check API health
   * Used to verify backend is reachable
   * 
   * @returns Health status with API configuration info
   */
  static async healthCheck(): Promise<{
    status: string;
    apiConfigured: boolean;
    stripeConfigured: boolean;
    googleAuthConfigured: boolean;
  }> {
    const response = await fetch(`${API_URL}/api/health`);
    return response.json();
  }
}
