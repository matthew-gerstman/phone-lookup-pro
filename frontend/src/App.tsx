/**
console.log("🚀 App.tsx loaded");
 * App Component - Main Application
 * 
 * Root component that orchestrates the entire application.
 * 
 * Architecture:
 * - Conditional rendering based on auth state
 * - Service layer for API calls
 * - Custom hooks for state management
 * - Component composition for clean code
 * 
 * Flow:
 * 1. Check authentication (useAuth hook)
 * 2. Show LoginScreen if not authenticated
 * 3. Show main app if authenticated
 * 4. Handle phone lookups, payments, and state updates
 */

import React, { useState } from 'react';
import { useAuth } from './hooks/useAuth';
import { LoginScreen } from './components/LoginScreen';
import { UserBar } from './components/UserBar';
import { API } from './services/api';
import type { PhoneData, CountryCode } from './types';
import './App.css';

function App() {
  // ============================================================================
  // STATE MANAGEMENT
  // ============================================================================
  
  /**
   * Authentication state from custom hook
   * Automatically fetches user on mount
   */
  const { user, loading: authLoading, refreshUser } = useAuth();
  console.log("📊 App render - user:", user?.email, "loading:", authLoading);

  /**
   * Phone lookup form state
   */
  const [phoneNumber, setPhoneNumber] = useState('');
  const [country, setCountry] = useState<CountryCode>('US');

  /**
   * Lookup results and loading state
   */
  const [phoneData, setPhoneData] = useState<PhoneData | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [error, setError] = useState('');

  // ============================================================================
  // EVENT HANDLERS
  // ============================================================================

  /**
   * Handle phone lookup submission
   * 
   * Flow:
   * 1. Validate input
   * 2. Call API (may use cache or deduct credit)
   * 3. Display results
   * 4. Refresh user to update credit balance
   */
  const handleLookup = async (e: React.FormEvent) => {
    console.log("📞 handleLookup called with:", phoneNumber, country);
    e.preventDefault();
    
    if (!phoneNumber.trim()) {
      setError('Please enter a phone number');
      return;
    }

    setLookupLoading(true);
    setError('');
    setPhoneData(null);

    try {
      // Perform lookup (may come from cache)
      const data = await API.lookupPhone(phoneNumber, country);
      setPhoneData(data);

      // Refresh user to update credit balance
      await refreshUser();
    } catch (err: any) {
      setError(err.message || 'Lookup failed');
    } finally {
      setLookupLoading(false);
    }
  };

  /**
   * Handle buy credits button
   * Redirects to Stripe Checkout
   */
  const handleBuyCredits = async () => {
    console.log("💳 handleBuyCredits called");
    try {
      const { url } = await API.createCheckoutSession();
      window.location.href = url;
    } catch (err) {
      setError('Failed to create checkout session');
    }
  };

  /**
   * Handle logout
   * Calls API and refreshes auth state
   */
  const handleLogout = async () => {
    console.log("👋 handleLogout called");
    try {
      await API.logout();
      await refreshUser();
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  /**
   * Show loading state while checking authentication
   */
  if (authLoading) {
    return (
      <div className="app">
        <div className="container">
          <div className="loader">
            <div className="scanner" />
            <div className="loader-text">Initializing System...</div>
          </div>
        </div>
      </div>
    );
  }

  /**
   * Show login screen if not authenticated
   */
  if (!user) {
    return (
      <div className="app">
        <div className="container">
          <header className="header">
            <h1>⬡ SIGINT SYSTEM ⬡</h1>
            <p className="subtitle">Phone Intelligence & Threat Analysis</p>
          </header>
          <LoginScreen />
        </div>
      </div>
    );
  }

  /**
   * Main authenticated app
   */
  const hasOwner = phoneData?.ownerName && phoneData.ownerName.trim() !== '';

  return (
    <div className="app">
      <div className="container">
        {/* Header */}
        <header className="header">
          <h1>⬡ SIGINT SYSTEM ⬡</h1>
          <p className="subtitle">Phone Intelligence & Threat Analysis</p>
        </header>

        {/* User info bar with credits */}
        <UserBar 
          user={user} 
          onBuyCredits={handleBuyCredits}
          onLogout={handleLogout}
        />

        {/* Search form */}
        <section className="search-panel">
          <h2 className="panel-title">Target Acquisition</h2>
          <form className="search-box" onSubmit={handleLookup}>
            <div className="input-group">
              <label htmlFor="phone">Target Phone Number</label>
              <input
                id="phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Enter number..."
                disabled={lookupLoading}
                required
              />
            </div>
            
            <div className="input-group">
              <label htmlFor="country">Region</label>
              <select
                id="country"
                value={country}
                onChange={(e) => setCountry(e.target.value as CountryCode)}
                disabled={lookupLoading}
              >
                <option value="US">🇺🇸 United States</option>
                <option value="GB">🇬🇧 United Kingdom</option>
                <option value="CA">🇨🇦 Canada</option>
                <option value="AU">🇦🇺 Australia</option>
                <option value="IN">🇮🇳 India</option>
              </select>
            </div>
            
            <button 
              type="submit" 
              disabled={lookupLoading || user.credits < 1}
              title={user.credits < 1 ? 'Buy credits to perform lookups' : 'Analyze phone number'}
            >
              {lookupLoading ? 'Analyzing...' : user.credits < 1 ? 'No Credits' : 'Analyze'}
            </button>
          </form>
        </section>

        {/* Loading state */}
        {lookupLoading && (
          <div className="loader">
            <div className="scanner" />
            <div className="loader-text">Scanning Target... Analyzing Threat Level...</div>
          </div>
        )}

        {/* Error display */}
        {error && (
          <div className="error" role="alert">
            ERROR: {error}
          </div>
        )}

        {/* Results */}
        {phoneData && (
          <div className="results">
            {/* Cache notice */}
            {phoneData.fromCache && (
              <div className="cache-notice">
                ℹ️ Retrieved from cache (no credit used)
              </div>
            )}

            {/* Owner section */}
            <section className={`section owner ${!hasOwner ? 'no-name-section' : ''}`}>
              <h2 className="section-title">⬢ Registered Identity</h2>
              <div className={`owner-name ${!hasOwner ? 'no-name' : ''}`}>
                {hasOwner ? phoneData.ownerName : 'NO NAME REGISTERED'}
              </div>
            </section>

            {/* Threat assessment */}
            <section className="section">
              <h2 className="section-title">⬢ Threat Assessment</h2>
              <div className="fraud-score-card">
                <div className={`fraud-score-number ${
                  (phoneData.fraudScore ?? 0) >= 75 ? 'high' : 
                  (phoneData.fraudScore ?? 0) >= 50 ? 'medium' : 'low'
                }`}>
                  {phoneData.fraudScore ?? 0}
                </div>
                <div className="fraud-score-label">Fraud Score / 100</div>
              </div>
              
              <div className="result-grid">
                <div className="result-item">
                  <div className="result-label">Risk Status</div>
                  <span className={`badge ${phoneData.risky ? 'danger' : 'yes'}`}>
                    {phoneData.risky ? '⚠ HIGH THREAT' : '✓ CLEAR'}
                  </span>
                </div>
              </div>
            </section>

            {/* Phone details */}
            <section className="section">
              <h2 className="section-title">⬢ Phone Details</h2>
              <div className="result-grid">
                <div className="result-item highlight">
                  <div className="result-label">Valid</div>
                  <span className={`badge ${phoneData.valid ? 'valid' : 'invalid'}`}>
                    {phoneData.valid ? '✓ VALID' : '✗ INVALID'}
                  </span>
                </div>
                
                <div className="result-item highlight">
                  <div className="result-label">Active</div>
                  <span className={`badge ${phoneData.active ? 'active' : 'inactive'}`}>
                    {phoneData.active ? '✓ ACTIVE' : '✗ INACTIVE'}
                  </span>
                </div>
                
                <div className="result-item">
                  <div className="result-label">Carrier</div>
                  <div className="result-value">{phoneData.carrier || 'N/A'}</div>
                </div>
                
                <div className="result-item">
                  <div className="result-label">Location</div>
                  <div className="result-value">{phoneData.location || 'N/A'}</div>
                </div>
                
                <div className="result-item">
                  <div className="result-label">Type</div>
                  <div className="result-value">{phoneData.type || 'N/A'}</div>
                </div>
                
                <div className="result-item">
                  <div className="result-label">International</div>
                  <div className="result-value">{phoneData.formatted?.international || 'N/A'}</div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
