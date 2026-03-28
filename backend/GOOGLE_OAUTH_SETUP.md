# Google OAuth Setup Guide

## Step 1: Get Google OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Navigate to **APIs & Services** → **Credentials**
4. Click **Create Credentials** → **OAuth client ID**
5. If prompted, configure the OAuth consent screen first:
   - Choose **External** user type
   - Fill in app name: "UmuhinziHub"
   - Add your email as developer contact
   - Skip optional scopes
   - Add test users if in testing mode

6. Create OAuth Client ID:
   - Application type: **Web application**
   - Name: "UmuhinziHub Backend"
   - Authorized JavaScript origins:
     - `http://localhost:3000`
     - `http://localhost:5172`
   - Authorized redirect URIs:
     - `http://localhost:3000/api/auth/google/callback`
   
7. Copy the **Client ID** and **Client Secret**

## Step 2: Update Backend .env File

Add these variables to `umuhinziHub-be/.env`:

```env
# Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id-here.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret-here
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback

# Frontend URL (for redirects after OAuth)
FRONTEND_URL=http://localhost:5172

# Session Secret (required for Passport sessions)
SESSION_SECRET=your-random-secret-key-change-this-in-production

# JWT Secret (if not already set)
JWT_SECRET=your-jwt-secret-key-here

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/umuhinzihub

# Gemini AI (if you're using AI features)
GEMINI_API_KEY=your-gemini-api-key-here
GEMINI_MODEL=gemini-1.5-flash
```

## Step 3: Install Required Packages (Already Done)

Your backend already has these installed:
- `passport`
- `passport-google-oauth20`
- `express-session`

## Step 4: Database Schema

Make sure your `users` table has a `google_id` column:

```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255) UNIQUE;
```

## Step 5: Test the Flow

### Backend Test:
1. Start backend: `npm run dev`
2. Visit: `http://localhost:3000/api/auth/google`
3. You should be redirected to Google login

### Frontend Test:
1. Start frontend: `npm run dev`
2. Go to Login page
3. Click "Continue with Google" button
4. Complete Google sign-in
5. You should be redirected back to `/user` with a token in the URL

## How It Works

1. **User clicks "Continue with Google"**
   - Frontend redirects to: `http://localhost:3000/api/auth/google`

2. **Backend initiates OAuth**
   - Redirects to Google login page

3. **User signs in with Google**
   - Google redirects to: `http://localhost:3000/api/auth/google/callback`

4. **Backend processes callback**
   - Finds or creates user in database
   - Links Google ID if email exists
   - Creates JWT token
   - Redirects to: `http://localhost:5172/user?token=<jwt>`

5. **Frontend receives token**
   - Extracts token from URL
   - Decodes JWT
   - Saves to localStorage via AuthContext
   - Redirects to dashboard

## Troubleshooting

### Error: "redirect_uri_mismatch"
- Make sure `GOOGLE_CALLBACK_URL` in .env matches the redirect URI in Google Console exactly

### Error: "Please login with Google"
- User exists with email/password but tried to login with password
- They should use Google login button instead

### Error: "Token invalid"
- Check JWT_SECRET is set and consistent
- Check token expiration (currently 7 days)

### Error: "Database connection failed"
- Verify DATABASE_URL is correct
- Make sure PostgreSQL is running
- Check `google_id` column exists in users table
