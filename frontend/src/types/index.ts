/**
 * TypeScript Type Definitions
 * 
 * Centralized type definitions ensure consistency across the application.
 * All API contracts and data structures are defined here.
 */

/**
 * User profile from authentication
 */
export interface User {
  id: string;
  email: string;
  name?: string;
  provider: string;
  credits: number;
}

/**
 * Phone intelligence data from API
 * Matches backend PhoneInfo interface
 */
export interface PhoneData {
  valid: boolean;
  ownerName?: string;
  fraudScore?: number;
  risky?: boolean;
  carrier?: string;
  location?: string;
  type?: string;
  active?: boolean;
  voip?: boolean;
  prepaid?: boolean | null;
  leaked?: boolean;
  spammer?: boolean;
  recentAbuse?: boolean;
  doNotCall?: boolean;
  formatted?: {
    international: string;
    national: string;
    e164: string;
  };
  fromCache?: boolean;
  apiSource?: string;
}

/**
 * Country codes supported for phone lookup
 */
export type CountryCode = 'US' | 'GB' | 'CA' | 'AU' | 'IN';

/**
 * API error response
 */
export interface APIError {
  error: string;
  credits?: number;
}
