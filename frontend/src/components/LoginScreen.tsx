/**
 * LoginScreen Component
 * 
 * Displays when user is not authenticated.
 * Provides OAuth login options (currently Google, expandable to Apple).
 * 
 * Design: Clean, centered panel with Matrix theme maintained
 */

import React from 'react';
import './LoginScreen.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/**
 * Google logo SVG component
 * Inline SVG for faster loading and better control
 */
const GoogleLogo: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" style={{ marginRight: '8px' }}>
    <path fill="currentColor" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
    <path fill="currentColor" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
    <path fill="currentColor" d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707 0-.593.102-1.17.282-1.709V4.958H.957C.347 6.173 0 7.548 0 9c0 1.452.348 2.827.957 4.042l3.007-2.335z"/>
    <path fill="currentColor" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
  </svg>
);

export const LoginScreen: React.FC = () => {
  /**
   * Handle Google OAuth login
   * Redirects to backend OAuth endpoint, which redirects to Google
   */
  const handleGoogleLogin = () => {
    window.location.href = `${API_URL}/auth/google`;
  };

  return (
    <div className="login-panel">
      <h2>Authentication Required</h2>
      <p className="login-subtitle">
        Sign in to access phone intelligence lookups
      </p>
      
      <button onClick={handleGoogleLogin} className="login-btn google-btn">
        <GoogleLogo />
        Sign in with Google
      </button>

      <div className="login-features">
        <div className="feature-item">
          <span className="feature-icon">🔐</span>
          <span>Secure OAuth authentication</span>
        </div>
        <div className="feature-item">
          <span className="feature-icon">💳</span>
          <span>$0.99 for 10 lookups</span>
        </div>
        <div className="feature-item">
          <span className="feature-icon">💾</span>
          <span>Free re-fetches from cache</span>
        </div>
      </div>
    </div>
  );
};
