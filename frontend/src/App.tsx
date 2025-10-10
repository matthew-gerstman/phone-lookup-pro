/**
 * App Component - Main Application
 * WITH LOADING STATES AND LOOKUP HISTORY
 */

import React, { useState } from 'react';
import { useAuth } from './hooks/useAuth';
import { LoginScreen } from './components/LoginScreen';
import { UserBar } from './components/UserBar';
import { LookupHistory } from './components/LookupHistory';
import { AdminDashboard } from './components/AdminDashboard';
import { API } from './services/api';
import type { PhoneData, CountryCode } from './types';
import './App.css';

console.log('🚀 App.tsx loaded');

function App() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  
  const [phoneNumber, setPhoneNumber] = useState('');
  const [country, setCountry] = useState<CountryCode>('US');
  const [phoneData, setPhoneData] = useState<PhoneData | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);

  console.log('📊 App render - User:', user?.email, 'Auth loading:', authLoading);

  const isAdmin = (user as any)?.isAdmin === true;

  /**
   * Handle phone lookup with loading state
   */
  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('📞 handleLookup called');
    
    if (!phoneNumber.trim()) {
      setError('Please enter a phone number');
      return;
    }

    setLookupLoading(true);
    setError('');
    setPhoneData(null);

    try {
      const data = await API.lookupPhone(phoneNumber, country);
      setPhoneData(data);
      await refreshUser(); // Update credit balance
    } catch (err: any) {
      console.error('❌ Lookup error:', err);
      setError(err.userMessage || err.message || 'Lookup failed. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  /**
   * Handle buy credits with loading state
   */
  const handleBuyCredits = async () => {
    console.log('💳 handleBuyCredits called');
    
    setPaymentLoading(true);
    setError('');

    try {
      const { url } = await API.createCheckoutSession();
      console.log('🔗 Redirecting to Stripe:', url);
      window.location.href = url;
    } catch (err: any) {
      console.error('❌ Payment error:', err);
      setError(err.userMessage || 'Failed to create checkout session. Please try again.');
      setPaymentLoading(false);
    }
  };

  /**
   * Handle logout
   */
  const handleLogout = async () => {
    console.log('👋 handleLogout called');
    
    try {
      await API.logout();
      await refreshUser();
    } catch (err) {
      console.error('❌ Logout error:', err);
    }
  };

  /**
   * Handle selecting lookup from history
   */
  const handleSelectHistory = (data: PhoneData) => {
    console.log('📋 Selected from history:', data.formatted?.international);
    setPhoneData(data);
    setShowHistory(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Loading state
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

  // Login screen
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


  // Admin dashboard view
  if (showAdmin && isAdmin) {
    return (
      <div className="app">
        <div className="container">
          <header className="header">
            <h1>⬡ SIGINT SYSTEM ⬡</h1>
            <p className="subtitle">Phone Intelligence & Threat Analysis</p>
          </header>

          <UserBar 
            user={user} 
            onBuyCredits={handleBuyCredits}
            onLogout={handleLogout}
          />

          <div style={{ marginBottom: '1rem' }}>
            <button onClick={() => setShowAdmin(false)} className="back-button">
              ← Back to Lookup
            </button>
          </div>

          <AdminDashboard />
        </div>
      </div>
    );
  }

  const hasOwner = phoneData?.ownerName && phoneData.ownerName.trim() !== '';

  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <h1>⬡ SIGINT SYSTEM ⬡</h1>
          <p className="subtitle">Phone Intelligence & Threat Analysis</p>
        </header>

        <UserBar 
          user={user} 
          onBuyCredits={handleBuyCredits}
          onLogout={handleLogout}
        />

        {/* Payment loading overlay */}
        {paymentLoading && (
          <div className="loading-overlay">
            <div className="loading-card">
              <div className="scanner" />
              <div className="loader-text">Redirecting to Stripe Checkout...</div>
              <p className="loading-hint">Please wait...</p>
            </div>
          </div>
        )}

        <section className="search-panel">
          <div className="panel-header">
            <h2 className="panel-title">Target Acquisition</h2>
            <button 
              onClick={() => setShowHistory(!showHistory)}
              className="history-toggle"
              type="button"
            >
              {showHistory ? '🔍 New Search' : '📜 History'}
            </button>
          </div>

          {!showHistory ? (
            <form className="search-box" onSubmit={handleLookup}>
              <div className="input-group">
                <label htmlFor="phone">Target Phone Number</label>
                <input
                  id="phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="e.g., +1-555-123-4567 or (555) 123-4567"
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
                className={lookupLoading ? 'loading' : ''}
              >
                {lookupLoading ? (
                  <>
                    <span className="spinner-small" />
                    Analyzing...
                  </>
                ) : user.credits < 1 ? (
                  'No Credits - Buy Above'
                ) : (
                  'Analyze'
                )}
              </button>
            </form>
          ) : (
            <LookupHistory onSelectLookup={handleSelectHistory} />
          )}
        </section>

        {error && (
          <div className="error" role="alert">
            <strong>⚠️ Error:</strong> {error}
          </div>
        )}

        {phoneData && !showHistory && (
          <div className="results">
            {phoneData.fromCache && (
              <div className="cache-notice">
                💾 Retrieved from cache (no credit used) - This is a free re-fetch!
              </div>
            )}

            <section className={`section owner ${!hasOwner ? 'no-name-section' : ''}`}>
              <h2 className="section-title">⬢ Registered Identity</h2>
              <div className={`owner-name ${!hasOwner ? 'no-name' : ''}`}>
                {hasOwner ? phoneData.ownerName : 'NO NAME REGISTERED'}
              </div>
            </section>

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
                  <div className="result-value">{phoneData.carrier || 'Unknown'}</div>
                </div>
                
                <div className="result-item">
                  <div className="result-label">Location</div>
                  <div className="result-value">{phoneData.location || 'Unknown'}</div>
                </div>
                
                <div className="result-item">
                  <div className="result-label">Type</div>
                  <div className="result-value">{phoneData.type || 'Unknown'}</div>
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
