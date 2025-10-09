# 📞 SIGINT Phone Lookup Pro

Advanced phone intelligence and threat analysis system with authentication, payments, and lookup caching.

![Matrix Theme](https://img.shields.io/badge/Theme-Matrix%20Green-58d68d?style=for-the-badge)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)

## ✨ Features

- 🔐 **Google OAuth Authentication** - Secure sign-in
- 💳 **Stripe Payments** - $0.99 for 10 lookups
- 💾 **Smart Caching** - Re-fetch previous lookups for FREE
- 📊 **Fraud Detection** - Real-time threat assessment
- 👤 **Owner Lookup** - Registered name identification
- 🌍 **Carrier Intelligence** - Real carrier, location, line type
- 📱 **Fully Responsive** - iPhone to 27" displays
- 🎨 **Matrix Theme** - Cybersecurity aesthetic

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn
- API keys (see setup guide below)

### Installation

```bash
# Clone repository
git clone <your-repo-url>
cd phone-lookup-github

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### Environment Variables

Create `.env` files in both backend and frontend:

**Backend `.env`:**
```env
SECRET_IPQS_API_KEY=your_ipqs_key
SECRET_STRIPE_SECRET_KEY=sk_test_...
SECRET_GOOGLE_CLIENT_ID=...apps.googleusercontent.com
SECRET_GOOGLE_CLIENT_SECRET=GOCSPX-...
SESSION_SECRET=your_random_secret_key
```

**Frontend `.env`:**
```env
VITE_API_URL=http://localhost:3000
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

### Running Locally

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

Open http://localhost:5173

## 📚 API Keys Setup

### 1. IPQualityScore (Phone Intelligence)
1. Go to https://www.ipqualityscore.com/create-account
2. Sign up for free (5,000 lookups/month)
3. Get your API key from dashboard
4. Add to backend `.env` as `SECRET_IPQS_API_KEY`

### 2. Stripe (Payments)
1. Go to https://dashboard.stripe.com/register
2. Create account (use test mode)
3. Navigate to Developers → API keys
4. Copy **Publishable key** (pk_test_...) → Frontend `.env`
5. Copy **Secret key** (sk_test_...) → Backend `.env`

### 3. Google OAuth (Authentication)
1. Go to https://console.cloud.google.com
2. Create new project
3. Configure OAuth consent screen (External)
4. Create OAuth client ID (Web application)
5. Add redirect URI: `http://localhost:3000/auth/google/callback`
6. Copy Client ID and Secret → Backend `.env`

## 🏗️ Architecture

```
┌─────────────────────────────────────────┐
│         React Frontend (Vite)           │
│  - OAuth login UI                       │
│  - Stripe checkout integration          │
│  - Phone lookup interface               │
│  - Results visualization                │
└──────────────┬──────────────────────────┘
               │
               ↓ REST API
┌─────────────────────────────────────────┐
│      Express Backend (TypeScript)       │
│  - Passport.js (Google OAuth)           │
│  - Stripe payment processing            │
│  - IPQualityScore API integration       │
│  - SQLite database                      │
│  - Lookup caching logic                 │
└─────────────────────────────────────────┘
```

## 💾 Database Schema

### Users Table
```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  provider TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  credits INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Lookup History Table
```sql
CREATE TABLE lookup_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  lookup_data TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, phone_number)
);
```

### Transactions Table
```sql
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  stripe_payment_id TEXT,
  credits_purchased INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

## 🎮 User Flow

1. **Sign In** → Google OAuth
2. **Buy Credits** → $0.99 for 10 lookups via Stripe
3. **Search Phone** → Uses 1 credit, saves to database
4. **Re-search** → FREE from cache
5. **View Results** → Owner, fraud score, carrier, location

## 🧪 Testing

### Backend Tests
```bash
cd backend
npm test
```

### Frontend Tests
```bash
cd frontend
npm test
```

### Test Payment
Use Stripe test card:
- Card: `4242 4242 4242 4242`
- Expiry: Any future date
- CVC: Any 3 digits
- ZIP: Any 5 digits

## 📊 Pricing

- **10 Lookups:** $0.99
- **Cost per lookup:** ~$0.10
- **Cached lookups:** FREE (unlimited)

## 🛡️ Security

- ✅ OAuth 2.0 authentication
- ✅ Secure session management
- ✅ API keys stored as environment variables
- ✅ CORS protection
- ✅ Input validation
- ✅ SQL injection prevention (prepared statements)

## 📱 Responsive Design

- ✅ Mobile-first approach
- ✅ Breakpoints: 480px, 640px, 1024px, 1440px
- ✅ Touch-optimized (44px+ targets)
- ✅ Safari iOS compatible
- ✅ Fluid typography with clamp()

## 🎨 Design

- **Theme:** Matrix-inspired cybersecurity aesthetic
- **Colors:** Green (#58d68d) on dark background
- **Font:** JetBrains Mono
- **Animations:** Scanning radar, pulsing indicators
- **Accessibility:** WCAG 2.1 Level AA compliant

## 📄 License

MIT

## 🤝 Contributing

Contributions welcome! Please open an issue or PR.

## 🔗 Links

- [IPQualityScore API Docs](https://www.ipqualityscore.com/documentation/phone-number-validation-api/overview)
- [Stripe API Docs](https://stripe.com/docs/api)
- [Google OAuth Docs](https://developers.google.com/identity/protocols/oauth2)

## 💬 Support

For issues or questions, please open a GitHub issue.

---

Made with 💚 and TypeScript
