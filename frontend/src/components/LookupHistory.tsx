/**
 * LookupHistory Component
 * 
 * Displays user's previous phone lookups with ability to re-view cached data.
 * Shows when lookups were performed and allows quick re-access.
 */

import React, { useState, useEffect } from 'react';
import { API } from '../services/api';
import type { PhoneData } from '../types';
import './LookupHistory.css';

interface HistoryRecord {
  id: number;
  phoneNumber: string;
  countryCode: string;
  data: PhoneData;
  createdAt: string;
}

interface LookupHistoryProps {
  onSelectLookup: (data: PhoneData) => void;
}

export const LookupHistory: React.FC<LookupHistoryProps> = ({ onSelectLookup }) => {
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    console.log('📜 Fetching lookup history...');
    setLoading(true);
    
    try {
      const data = await API.getHistory();
      console.log('✅ History loaded:', data.length, 'records');
      setHistory(data);
    } catch (err) {
      const error = err as Error;
      console.error('❌ Failed to load history:', error);
      setError('Failed to load history');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <section className="section history-section">
        <h2 className="section-title">⬢ Lookup History</h2>
        <div className="history-loading">
          <div className="mini-scanner" />
          <p>Loading history...</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="section history-section">
        <h2 className="section-title">⬢ Lookup History</h2>
        <div className="history-error">{error}</div>
      </section>
    );
  }

  if (history.length === 0) {
    return (
      <section className="section history-section">
        <h2 className="section-title">⬢ Lookup History</h2>
        <div className="history-empty">
          <p>No lookups yet</p>
          <p className="history-hint">Search a phone number to get started</p>
        </div>
      </section>
    );
  }

  return (
    <section className="section history-section">
      <h2 className="section-title">⬢ Lookup History ({history.length})</h2>
      <div className="history-list">
        {history.map((record) => (
          <div
            key={record.id}
            className="history-item"
            onClick={() => {
              console.log('📋 Re-viewing lookup:', record.phoneNumber);
              onSelectLookup({ ...record.data, fromCache: true });
            }}
          >
            <div className="history-phone">
              {record.data.formatted?.international || record.phoneNumber}
            </div>
            <div className="history-meta">
              <span className="history-owner">
                {record.data.ownerName || 'No name'}
              </span>
              <span className="history-date">{formatDate(record.createdAt)}</span>
            </div>
            <div className="history-badges">
              {record.data.valid && <span className="mini-badge valid">Valid</span>}
              {record.data.risky && <span className="mini-badge danger">Risky</span>}
              <span className="mini-badge">{record.data.type}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
