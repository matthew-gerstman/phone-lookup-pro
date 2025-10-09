# Backend - Phone Lookup Pro

Express + TypeScript backend with OAuth, Stripe, and SQLite.

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with your API keys
npm run build
npm start
```

## API Endpoints

### Authentication
- `GET /auth/google` - Initiate Google OAuth
- `GET /auth/google/callback` - OAuth callback
- `POST /auth/logout` - Logout user
- `GET /auth/me` - Get current user

### Phone Lookup
- `POST /api/lookup` - Perform phone lookup (requires auth)

### Payments
- `POST /api/payment/create-checkout` - Create Stripe checkout session
- `POST /api/payment/webhook` - Stripe webhook handler

### Health
- `GET /api/health` - Service health check

## Environment Variables

See `.env.example` for required variables.
