/**
 * API Service Layer
 * WITH COMPREHENSIVE LOGGING FOR PRODUCTION DEBUGGING
 */

import type { User, PhoneData, CountryCode, APIError } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

console.log('🔧 API Service initialized');
console.log('🌐 API_URL:', API_URL);
console.log('🔑 Stripe Key configured:', !!import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY);

export class API {
  static async getCurrentUser(): Promise<User | null> {
    console.log('👤 Fetching current user...');
    console.log('📡 Request to:', `${API_URL}/auth/me`);
    
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        credentials: 'include',
      });
      
      console.log('📨 Response status:', response.status);
      console.log('🍪 Response headers:', Object.fromEntries(response.headers.entries()));
      
      const data = await response.json();
      console.log('📦 Response data:', data);
      console.log('👤 User:', data.user ? `${data.user.email} (${data.user.credits} credits)` : 'null');
      
      return data.user;
    } catch (error) {
      console.error('❌ Failed to fetch user:', error);
      return null;
    }
  }

  static async lookupPhone(
    phoneNumber: string,
    countryCode: CountryCode
  ): Promise<PhoneData> {
    console.log('📞 Looking up phone:', phoneNumber, countryCode);
    console.log('📡 Request to:', `${API_URL}/api/lookup`);
    
    const response = await fetch(`${API_URL}/api/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ phoneNumber, countryCode }),
    });

    console.log('📨 Lookup response status:', response.status);
    
    const data = await response.json();
    console.log('📦 Lookup data:', data);

    if (!response.ok) {
      console.error('❌ Lookup failed:', data);
      if (response.status === 402) {
        throw new Error('Insufficient credits! Buy more to continue.');
      }
      throw new Error((data as APIError).error || 'Lookup failed');
    }

    console.log('✅ Lookup successful, fromCache:', data.fromCache);
    return data as PhoneData;
  }

  static async createCheckoutSession(): Promise<{ sessionId: string; url: string }> {
    console.log('💳 Creating checkout session...');
    
    const response = await fetch(`${API_URL}/api/payment/create-checkout`, {
      method: 'POST',
      credentials: 'include',
    });

    console.log('📨 Checkout response status:', response.status);

    if (!response.ok) {
      console.error('❌ Checkout creation failed');
      throw new Error('Failed to create checkout session');
    }

    const data = await response.json();
    console.log('✅ Checkout session created:', data.sessionId);
    return data;
  }

  static async logout(): Promise<void> {
    console.log('👋 Logging out...');
    
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    
    console.log('✅ Logged out');
  }

  static async healthCheck(): Promise<any> {
    console.log('💚 Health check...');
    const response = await fetch(`${API_URL}/api/health`);
    const data = await response.json();
    console.log('💚 Health:', data);
    return data;
  }
}
