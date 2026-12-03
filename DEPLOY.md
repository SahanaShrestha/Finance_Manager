# Deploying (Render + Neon) and installing on iPhone

## Order
1. Neon database (tables + account created from your PC)  -> see chat steps
2. Backend on Render (Web Service)
3. Frontend on Render (Static Site)
4. Tell the backend the frontend's address (CORS)
5. Install on iPhone

## 2. Backend - Render > New > Web Service
- Repo: SahanaShrestha/Finance_Manager
- Root Directory: server
- Build Command: npm install && npx prisma generate && npx prisma migrate deploy
- Start Command: npm start
- Instance type: Free
- Environment variables:
    DATABASE_URL = (your Neon DIRECT connection string)
    JWT_SECRET   = (long random string, 32+ chars)
    CLIENT_URL   = (set after step 3, e.g. https://finance-web.onrender.com  - no trailing slash)
    TRUST_PROXY  = 1
    NODE_VERSION = 22
- After deploy, open https://YOUR-BACKEND.onrender.com/api/health -> {"ok":true}

## 3. Frontend - Render > New > Static Site
- Repo: same
- Root Directory: client
- Build Command: npm install && npm run build
- Publish Directory: dist
- Environment variables:
    VITE_API_URL  = https://YOUR-BACKEND.onrender.com/api
    VITE_CURRENCY = NPR
- Redirects/Rewrites tab: Source /*   Destination /index.html   Action Rewrite

## 4. CORS
Set CLIENT_URL on the backend to the exact frontend URL, then let it redeploy.

## 5. iPhone
Safari > open the frontend URL > Share > Add to Home Screen.
