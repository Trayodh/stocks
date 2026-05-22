# Supabase Setup Guide — NSM Pro

## Step 1: Create a Free Supabase Project

1. Go to **[https://supabase.com](https://supabase.com)** and click **Start your project**
2. Sign in with GitHub or email
3. Click **New project**
4. Fill in:
   - **Name**: `nsm-pro` (or anything)
   - **Database password**: save this somewhere safe
   - **Region**: `ap-south-1 (Mumbai)` ← best for India
5. Click **Create new project** and wait ~1 minute

---

## Step 2: Run the Database Schema

1. In your Supabase project → click **SQL Editor** (left sidebar)
2. Click **New query**
3. Open the file: `supabase/migrations/001_init.sql` in this project
4. Copy all its contents and paste into the SQL editor
5. Click **Run** (or press `Ctrl+Enter`)
6. You should see `Success. No rows returned`

---

## Step 3: Get Your API Credentials

1. Go to **Project Settings** → **API** (left sidebar)
2. Copy:
   - **Project URL** — looks like `https://abcdefgh.supabase.co`
   - **anon public** key — long JWT starting with `eyJhbGci...`

---

## Step 4: Add Credentials to the App

Open the file `.env.local` in the project root and replace the placeholders:

```env
VITE_SUPABASE_URL=https://your-actual-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Then **restart the dev server**:
```bash
npm run dev
```

---

## Step 5: Enable Google OAuth (Optional)

### In Google Cloud Console:
1. Go to **[https://console.cloud.google.com](https://console.cloud.google.com)**
2. Create a new project (or use existing)
3. Go to **APIs & Services → OAuth consent screen** → External → Create
4. Fill in app name, support email, developer email → Save
5. Go to **Credentials → Create Credentials → OAuth Client ID**
6. Application type: **Web application**
7. Authorised redirect URIs — add:
   ```
   https://your-project-id.supabase.co/auth/v1/callback
   ```
8. Copy **Client ID** and **Client Secret**

### In Supabase:
1. Go to **Authentication → Providers → Google**
2. Toggle **Enable**
3. Paste your Google **Client ID** and **Client Secret**
4. Click **Save**

---

## Step 6: Verify Everything Works

1. Open `http://localhost:5173/auth`
2. Sign up with your email + password
3. Check your email for confirmation link, click it
4. Log in → you should see your name in the navbar
5. Upload a CSV in Analysis → holdings auto-save to cloud
6. Log out and back in → holdings still there ✓

---

## What's Stored in Supabase

| Table | What it stores |
|---|---|
| `profiles` | Your name, Gemini API key |
| `portfolio_holdings` | Your stocks (symbol, qty, avg price, date) |
| `analysis_history` | Past analysis runs with signals and portfolio value |

**Row Level Security is enabled** — you can only access your own data.
