import { useState, useEffect } from 'react'
// Stripe loaded via script tag
import './App.css'

interface User {
  id: string
  email: string
  name?: string
  credits: number
}

interface PhoneData {
  valid: boolean
  ownerName?: string
  fraudScore?: number
  risky?: boolean
  carrier?: string
  location?: string
  type?: string
  active?: boolean
  formatted?: { international: string; national: string; e164: string }
  fromCache?: boolean
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [country, setCountry] = useState('US')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [data, setData] = useState<PhoneData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`${API_URL}/auth/me`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => {
        setUser(d.user)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const handleLogin = () => {
    window.location.href = `${API_URL}/auth/google`
  }

  const handleLogout = async () => {
    await fetch(`${API_URL}/auth/logout`, { method: 'POST', credentials: 'include' })
    setUser(null)
  }

  const handleBuyCredits = async () => {
    try {
      const response = await fetch(`${API_URL}/api/payment/create-checkout`, {
        method: 'POST',
        credentials: 'include',
      })
      const { url } = await response.json()
      window.location.href = url
    } catch (err) {
      alert('Payment failed')
    }
  }

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!phoneNumber.trim()) return

    setLookupLoading(true)
    setError('')
    setData(null)

    try {
      const response = await fetch(`${API_URL}/api/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phoneNumber, countryCode: country }),
      })

      const result = await response.json()
      
      if (response.status === 402) {
        setError('Insufficient credits! Buy more to continue.')
        return
      }
      
      if (!response.ok) throw new Error(result.error)
      
      setData(result)
      
      // Refresh user credits
      const userResponse = await fetch(`${API_URL}/auth/me`, { credentials: 'include' })
      const userData = await userResponse.json()
      setUser(userData.user)
    } catch (err: any) {
      setError(err.message || 'Lookup failed')
    } finally {
      setLookupLoading(false)
    }
  }

  if (loading) {
    return <div className="app"><div className="loader">Loading...</div></div>
  }

  if (!user) {
    return (
      <div className="app">
        <div className="container">
          <header className="header">
            <h1>⬡ SIGINT SYSTEM ⬡</h1>
            <p className="subtitle">Phone Intelligence & Threat Analysis</p>
          </header>
          <div className="login-panel">
            <h2>Authentication Required</h2>
            <p>Sign in to access phone intelligence lookups</p>
            <button onClick={handleLogin} className="login-btn">
              <svg width="18" height="18" viewBox="0 0 18 18" style={{marginRight: '8px'}}>
                <path fill="currentColor" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
                <path fill="currentColor" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
                <path fill="currentColor" d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707 0-.593.102-1.17.282-1.709V4.958H.957C.347 6.173 0 7.548 0 9c0 1.452.348 2.827.957 4.042l3.007-2.335z"/>
                <path fill="currentColor" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
              </svg>
              Sign in with Google
            </button>
          </div>
        </div>
      </div>
    )
  }

  const hasOwner = data?.ownerName && data.ownerName.trim() !== ''

  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <h1>⬡ SIGINT SYSTEM ⬡</h1>
          <p className="subtitle">Phone Intelligence & Threat Analysis</p>
        </header>

        <div className="user-bar">
          <div className="user-info">
            <span className="user-name">{user.name || user.email}</span>
            <span className="credits-badge">{user.credits} Credits</span>
          </div>
          <div className="user-actions">
            <button onClick={handleBuyCredits} className="buy-credits-btn">
              Buy 10 Credits - $0.99
            </button>
            <button onClick={handleLogout} className="logout-btn">Logout</button>
          </div>
        </div>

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
              />
            </div>
            <div className="input-group">
              <label htmlFor="country">Region</label>
              <select
                id="country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                disabled={lookupLoading}
              >
                <option value="US">🇺🇸 United States</option>
                <option value="GB">🇬🇧 United Kingdom</option>
                <option value="CA">🇨🇦 Canada</option>
                <option value="AU">🇦🇺 Australia</option>
                <option value="IN">🇮🇳 India</option>
              </select>
            </div>
            <button type="submit" disabled={lookupLoading || user.credits < 1}>
              {lookupLoading ? 'Analyzing...' : user.credits < 1 ? 'No Credits' : 'Analyze'}
            </button>
          </form>
        </section>

        {lookupLoading && (
          <div className="loader">
            <div className="scanner"></div>
            <div className="loader-text">Scanning Target...</div>
          </div>
        )}

        {error && <div className="error">ERROR: {error}</div>}

        {data && (
          <div className="results">
            {data.fromCache && (
              <div className="cache-notice">
                ℹ️ Retrieved from cache (no credit used)
              </div>
            )}

            <section className={`section owner ${!hasOwner ? 'no-name-section' : ''}`}>
              <h2 className="section-title">⬢ Registered Identity</h2>
              <div className={`owner-name ${!hasOwner ? 'no-name' : ''}`}>
                {hasOwner ? data.ownerName : 'NO NAME REGISTERED'}
              </div>
            </section>

            <section className="section">
              <h2 className="section-title">⬢ Threat Assessment</h2>
              <div className="fraud-score-card">
                <div className={`fraud-score-number ${
                  (data.fraudScore ?? 0) >= 75 ? 'high' : 
                  (data.fraudScore ?? 0) >= 50 ? 'medium' : 'low'
                }`}>
                  {data.fraudScore ?? 0}
                </div>
                <div className="fraud-score-label">Fraud Score / 100</div>
              </div>
              <div className="result-grid">
                <div className="result-item">
                  <div className="result-label">Risk Status</div>
                  <span className={`badge ${data.risky ? 'danger' : 'yes'}`}>
                    {data.risky ? '⚠ HIGH THREAT' : '✓ CLEAR'}
                  </span>
                </div>
              </div>
            </section>

            <section className="section">
              <h2 className="section-title">⬢ Phone Details</h2>
              <div className="result-grid">
                <div className="result-item highlight">
                  <div className="result-label">Valid</div>
                  <span className={`badge ${data.valid ? 'valid' : 'invalid'}`}>
                    {data.valid ? '✓ VALID' : '✗ INVALID'}
                  </span>
                </div>
                <div className="result-item highlight">
                  <div className="result-label">Active</div>
                  <span className={`badge ${data.active ? 'active' : 'inactive'}`}>
                    {data.active ? '✓ ACTIVE' : '✗ INACTIVE'}
                  </span>
                </div>
                <div className="result-item">
                  <div className="result-label">Carrier</div>
                  <div className="result-value">{data.carrier}</div>
                </div>
                <div className="result-item">
                  <div className="result-label">Location</div>
                  <div className="result-value">{data.location}</div>
                </div>
                <div className="result-item">
                  <div className="result-label">Type</div>
                  <div className="result-value">{data.type}</div>
                </div>
                <div className="result-item">
                  <div className="result-label">International</div>
                  <div className="result-value">{data.formatted?.international}</div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
