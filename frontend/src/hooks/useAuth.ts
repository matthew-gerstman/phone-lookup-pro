/**
 * useAuth Hook
 * 
 * Custom React hook for authentication state management.
 * 
 * Benefits:
 * - Centralizes auth logic
 * - Reusable across components
 * - Handles loading states
 * - Type-safe
 */

import { useState, useEffect } from 'react';
import { API } from '../services/api';
import type { User } from '../types';

/**
 * Authentication hook return type
 */
interface UseAuthReturn {
  user: User | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
}

/**
 * useAuth - Authentication state hook
 * 
 * Fetches current user on mount and provides refresh function.
 * 
 * @returns User state, loading state, and refresh function
 */
export const useAuth = (): UseAuthReturn => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  /**
   * Fetch current user from API
   * Called on component mount and after login/logout
   */
  const fetchUser = async () => {
    try {
      const userData = await API.getCurrentUser();
      setUser(userData);
    } catch (error) {
      console.error('Auth error:', error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Refresh user data
   * Useful after operations that change user state (e.g., buying credits)
   */
  const refreshUser = async () => {
    await fetchUser();
  };

  // Fetch user on mount
  useEffect(() => {
    fetchUser();
  }, []);

  return { user, loading, refreshUser };
};
