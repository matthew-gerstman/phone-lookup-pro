/**
 * Phone Lookup Service
 * 
 * Handles all phone intelligence operations.
 */

import { parsePhoneNumber, CountryCode } from 'libphonenumber-js';
import axios from 'axios';

export interface PhoneInfo {
  valid: boolean;
  ownerName?: string;
  fraudScore?: number;
  risky?: boolean;
  carrier?: string;
  location?: string;
  type?: string;
  active?: boolean;
  formatted?: {
    international: string;
    national: string;
    e164: string;
  };
  apiSource?: string;
  fromCache?: boolean;
}

export class PhoneLookupService {
  /**
   * Fetch phone data from IPQualityScore API
   */
  private static async fetchIPQSData(phoneNumber: string): Promise<any> {
    const apiKey = process.env.SECRET_IPQS_API_KEY;
    if (!apiKey) return null;

    try {
      const response = await axios.get(
        `https://ipqualityscore.com/api/json/phone/${apiKey}/${encodeURIComponent(phoneNumber)}`,
        { params: { strictness: 2, enhanced_line_check: 1 }, timeout: 5000 }
      );
      return response.data;
    } catch (error) {
      console.error('IPQS error:', error);
      return null;
    }
  }

  /**
   * Main lookup function
   */
  static async lookup(phoneNumber: string, countryCode: CountryCode = 'US'): Promise<PhoneInfo> {
    let cleanNumber = phoneNumber.trim();
    
    if (!cleanNumber.startsWith('+') && countryCode === 'US') {
      cleanNumber = '+1' + cleanNumber.replace(/\D/g, '');
    }

    let parsed;
    try {
      parsed = parsePhoneNumber(cleanNumber, countryCode);
    } catch (e) {}

    const ipqsData = await this.fetchIPQSData(cleanNumber);

    return {
      valid: ipqsData?.valid ?? false,
      ownerName: ipqsData?.name !== 'N/A' ? ipqsData?.name : undefined,
      fraudScore: ipqsData?.fraud_score,
      risky: ipqsData?.risky,
      carrier: ipqsData?.carrier !== 'N/A' ? ipqsData?.carrier : 'Unknown',
      location: ipqsData ? [ipqsData.city, ipqsData.region, ipqsData.country]
        .filter(v => v && v !== 'N/A').join(', ') : 'Unknown',
      type: ipqsData?.line_type?.toUpperCase() || 'UNKNOWN',
      active: ipqsData?.active,
      formatted: parsed ? {
        international: parsed.formatInternational(),
        national: parsed.formatNational(),
        e164: parsed.format('E.164'),
      } : {
        international: cleanNumber,
        national: cleanNumber,
        e164: cleanNumber,
      },
      apiSource: ipqsData ? 'IPQualityScore' : 'Local Validation',
    };
  }
}
