/**
 * useAuth Hook
 * WITH COMPREHENSIVE LOGGING
 */

import { useState, useEffect } from 'react';
import { API } from '../services/api';
import type { User } from '../types';

interface UseAuthReturn {
  user: User | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
}

export const useAuth = (): UseAuthReturn => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  console.log('🔐 useAuth hook initialized');

  const fetchUser = async () => {
    console.log('🔄 Fetching user...');
    
    try {
      const userData = await API.getCurrentUser();
      console.log('✅ User fetched:', userData ? userData.email : 'null');
      setUser(userData);
    } catch (error) {
      console.error('❌ Auth error:', error);
      setUser(null);
    } finally {
      console.log('🏁 Auth loading complete');
      setLoading(false);
    }
  };

  const refreshUser = async () => {
    console.log('🔄 Refreshing user data...');
    await fetchUser();
  };

  useEffect(() => {
    console.log('🎬 useAuth useEffect running');
    fetchUser();
  }, []);

  console.log('📊 useAuth state:', { user: user?.email, loading });

  return { user, loading, refreshUser };
};
