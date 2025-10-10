import React, { useState, useEffect } from 'react';
import { API } from '../services/api';
import './AdminDashboard.css';

interface AdminUser {
  id: string;
  email: string;
  name?: string;
  credits: number;
  isAdmin: boolean;
  createdAt: string;
  lastLogin: string;
}

interface Lookup {
  id: number;
  phoneNumber: string;
  countryCode: string;
  data: any;
  createdAt: string;
}

export const AdminDashboard: React.FC = () => {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [lookups, setLookups] = useState<Lookup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creditAmount, setCreditAmount] = useState('');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const data = await API.getAdminUsers();
      setUsers(data);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const loadUserLookups = async (userId: string) => {
    try {
      const data = await API.getAdminUserLookups(userId);
      setLookups(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load lookups');
    }
  };

  const handleSelectUser = async (user: AdminUser) => {
    setSelectedUser(user);
    setCreditAmount(user.credits.toString());
    await loadUserLookups(user.id);
  };

  const handleUpdateCredits = async () => {
    if (!selectedUser) return;

    const credits = parseInt(creditAmount);
    if (isNaN(credits) || credits < 0) {
      setError('Invalid credit amount');
      return;
    }

    try {
      await API.setAdminUserCredits(selectedUser.id, credits);
      await loadUsers();
      setSelectedUser({ ...selectedUser, credits });
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to update credits');
    }
  };

  if (loading) {
    return (
      <div className="admin-dashboard">
        <div className="loader">
          <div className="scanner" />
          <div className="loader-text">Loading admin panel...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <div className="admin-header">
        <h2>🔐 Admin Dashboard</h2>
        <p className="admin-subtitle">User Management & System Overview</p>
      </div>

      {error && (
        <div className="admin-error">
          <span>⚠️</span> {error}
        </div>
      )}

      <div className="admin-content">
        <div className="users-panel">
          <h3>All Users ({users.length})</h3>
          <div className="users-list">
            {users.map(user => (
              <div
                key={user.id}
                className={selectedUser?.id === user.id ? 'user-card selected' : 'user-card'}
                onClick={() => handleSelectUser(user)}
              >
                <div className="user-info">
                  <div className="user-email">
                    {user.email}
                    {user.isAdmin && <span className="admin-badge">ADMIN</span>}
                  </div>
                  <div className="user-name">{user.name || 'No name'}</div>
                </div>
                <div className="user-credits">
                  <span className="credits-label">Credits:</span>
                  <span className="credits-value">{user.credits}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {selectedUser && (
          <div className="user-details-panel">
            <div className="details-header">
              <h3>{selectedUser.email}</h3>
              {selectedUser.isAdmin && <span className="admin-badge">ADMIN</span>}
            </div>

            <div className="details-section">
              <h4>Account Information</h4>
              <div className="info-grid">
                <div className="info-item">
                  <span className="info-label">Name:</span>
                  <span className="info-value">{selectedUser.name || 'Not set'}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">User ID:</span>
                  <span className="info-value mono">{selectedUser.id}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Created:</span>
                  <span className="info-value">{new Date(selectedUser.createdAt).toLocaleString()}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Last Login:</span>
                  <span className="info-value">{new Date(selectedUser.lastLogin).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="details-section">
              <h4>Credit Management</h4>
              <div className="credit-controls">
                <input
                  type="number"
                  min="0"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  className="credit-input"
                  placeholder="Enter credits"
                />
                <button onClick={handleUpdateCredits} className="update-btn">
                  Update Credits
                </button>
              </div>
              <p className="credit-hint">
                Current balance: <strong>{selectedUser.credits}</strong> credits
              </p>
            </div>

            <div className="details-section">
              <h4>Lookup History ({lookups.length})</h4>
              <div className="lookups-list">
                {lookups.length === 0 ? (
                  <div className="no-lookups">No lookups yet</div>
                ) : (
                  lookups.map(lookup => (
                    <div key={lookup.id} className="lookup-card">
                      <div className="lookup-header">
                        <span className="lookup-phone">{lookup.phoneNumber}</span>
                        <span className="lookup-country">{lookup.countryCode}</span>
                      </div>
                      <div className="lookup-date">
                        {new Date(lookup.createdAt).toLocaleString()}
                      </div>
                      {lookup.data.valid !== undefined && (
                        <div className="lookup-status">
                          Status: <span className={lookup.data.valid ? 'valid' : 'invalid'}>
                            {lookup.data.valid ? '✓ Valid' : '✗ Invalid'}
                          </span>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
