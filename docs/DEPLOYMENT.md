# Deployment Guide

## Production Deployment

### Backend

1. Set environment variables on your hosting platform
2. Build: `npm run build`
3. Start: `node dist/server.js`
4. Ensure port 3000 is accessible

### Frontend

1. Update `VITE_API_URL` in `.env` to production backend URL
2. Build: `npm run build`
3. Deploy `dist/` folder to static hosting (Vercel, Netlify, etc.)

### Database

- SQLite database will be created automatically in `backend/data/`
- For production, consider PostgreSQL or MySQL
- Database migrations are automatic on first run

### Stripe Webhook

1. In Stripe dashboard, go to Developers → Webhooks
2. Add endpoint: `https://your-backend.com/api/payment/webhook`
3. Select event: `checkout.session.completed`
4. Copy webhook secret
5. Add to backend `.env` as `STRIPE_WEBHOOK_SECRET`
