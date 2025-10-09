# 🚀 Deploy to Render - Step by Step

## Prerequisites
- GitHub account (done ✅)
- Render account (free - create at render.com)
- API keys ready (IPQS, Stripe, Google OAuth)

---

## 🎯 Quick Deploy (Automatic)

Render can auto-deploy from your GitHub repo!

### Step 1: Sign Up for Render
1. Go to: https://render.com
2. Click "Get Started"
3. Sign up with GitHub (easiest)
4. Authorize Render to access your repositories

### Step 2: Deploy Backend

1. Click **"New +"** → **"Web Service"**
2. Connect your repository: `matthew-gerstman/phone-lookup-pro`
3. Configure:
   - **Name:** `phone-lookup-api`
   - **Region:** Oregon (or closest to you)
   - **Branch:** `main`
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `node dist/server.js`
   - **Plan:** Free

4. Click **"Advanced"** and add environment variables:
   ```
   SECRET_IPQS_API_KEY = your_ipqs_key
   SECRET_STRIPE_SECRET_KEY = sk_test_...
   SECRET_GOOGLE_CLIENT_ID = ...apps.googleusercontent.com
   SECRET_GOOGLE_CLIENT_SECRET = GOCSPX-...
   SESSION_SECRET = (generate random: openssl rand -hex 32)
   NODE_ENV = production
   ```

5. Click **"Create Web Service"**
6. Wait 2-3 minutes for deployment
7. Copy the URL (e.g., `https://phone-lookup-api.onrender.com`)

### Step 3: Update Google OAuth Redirect

1. Go to Google Cloud Console
2. Edit your OAuth credentials
3. Add new redirect URI:
   ```
   https://phone-lookup-api.onrender.com/auth/google/callback
   ```
4. Save

### Step 4: Deploy Frontend

1. Click **"New +"** → **"Static Site"**
2. Connect same repository: `matthew-gerstman/phone-lookup-pro`
3. Configure:
   - **Name:** `phone-lookup-app`
   - **Branch:** `main`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`

4. Add environment variable:
   ```
   VITE_API_URL = https://phone-lookup-api.onrender.com
   VITE_STRIPE_PUBLISHABLE_KEY = pk_test_...
   ```

5. Click **"Create Static Site"**
6. Wait 2-3 minutes for deployment
7. Your app is live! (e.g., `https://phone-lookup-app.onrender.com`)

---

## 🎉 You're Live!

After deployment:
- ✅ Backend API running on Render
- ✅ Frontend app running on Render
- ✅ Database persists on Render's disk
- ✅ Auto-deploys on git push
- ✅ Free SSL certificates
- ✅ Custom domain support (optional)

**Test it:**
1. Visit your frontend URL
2. Sign in with Google
3. Buy credits with Stripe
4. Perform phone lookups!

---

## ⚙️ Render Features

### **Free Plan Includes:**
- ✅ 750 hours/month (enough for 1 service 24/7)
- ✅ Auto-deploy from GitHub
- ✅ Free SSL
- ✅ Custom domains
- ✅ Persistent disk (for SQLite)

### **Limitations:**
- Services sleep after 15 min of inactivity
- First request after sleep takes ~30 seconds
- 512MB RAM

### **Upgrade to Starter ($7/month):**
- No sleep
- 1GB RAM
- Better performance

---

## 🔧 Troubleshooting

### **Backend won't start:**
- Check environment variables are set
- View logs: Service → Logs tab
- Verify build succeeded

### **Frontend can't reach backend:**
- Ensure `VITE_API_URL` points to backend URL
- Check CORS is enabled
- Verify backend is running

### **OAuth redirect error:**
- Update Google OAuth redirect URI to Render backend URL
- Format: `https://your-backend.onrender.com/auth/google/callback`

### **Database issues:**
- Render provides 1GB persistent disk on free plan
- Database auto-creates on first run
- Check logs for SQLite errors

---

## 📊 Monitoring

### **View Logs:**
1. Go to service in Render dashboard
2. Click "Logs" tab
3. See real-time logs

### **Check Health:**
- Backend: `https://your-backend.onrender.com/api/health`
- Should return: `{"status": "ok", "apiConfigured": true}`

### **Metrics:**
- Render dashboard shows:
  - CPU usage
  - Memory usage
  - Request count
  - Response times

---

## 🔄 Auto-Deploy

Every time you push to GitHub:
1. Render detects the push
2. Automatically rebuilds
3. Deploys new version
4. Zero downtime

Disable auto-deploy: Service Settings → Build & Deploy → Turn off

---

## 🌐 Custom Domain (Optional)

1. Buy domain (Namecheap, Google Domains, etc.)
2. In Render: Service → Settings → Custom Domain
3. Add your domain: `app.yourdomain.com`
4. Update DNS records as shown
5. SSL auto-provisions

---

## 💾 Database Backup

For production, consider:
- Render PostgreSQL (managed database)
- Daily backups to S3
- Or stick with SQLite + Render disk

---

## 🎯 Production Checklist

Before going live:
- [ ] Switch Stripe to live mode (sk_live_, pk_live_)
- [ ] Update Google OAuth to production redirect
- [ ] Set strong SESSION_SECRET
- [ ] Enable error monitoring (Sentry)
- [ ] Set up database backups
- [ ] Add custom domain
- [ ] Test complete payment flow
- [ ] Test OAuth login
- [ ] Load test with multiple users

---

## ✨ You're Ready!

Visit: **https://render.com** and start deploying!

Total time: ~10 minutes for both services.

Let me know if you need help with any step! 🚀
