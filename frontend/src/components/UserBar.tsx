/**
 * UserBar Component
 * 
 * Displays user information and actions when authenticated.
 * Shows: name, credit balance, buy credits button, logout button
 */

import React from 'react';
import type { User } from '../types';
import './UserBar.css';

interface UserBarProps {
  user: User;
  onBuyCredits: () => void;
  onLogout: () => void;
}

export const UserBar: React.FC<UserBarProps> = ({ user, onBuyCredits, onLogout }) => {
  return (
    <div className="user-bar">
      <div className="user-info">
        <span className="user-name">{user.name || user.email}</span>
        <span className="credits-badge">
          {user.credits} {user.credits === 1 ? 'Credit' : 'Credits'}
        </span>
      </div>
      
      <div className="user-actions">
        <button onClick={onBuyCredits} className="buy-credits-btn">
          Buy 10 Credits - $0.99
        </button>
        <button onClick={onLogout} className="logout-btn">
          Logout
        </button>
      </div>
    </div>
  );
};
