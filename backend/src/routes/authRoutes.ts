// src/routes/authRoutes.ts
import { Router, Request, Response } from "express";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import jwt from "jsonwebtoken";
import pool from "../config/database";
import {
  register,
  login,
  forgotPassword,
  resetPasswordController,
  getAllUsers,
} from "../controllers/authController";
import {
  findUserByGoogleId,
  findUserByEmail,
  createUser,
  linkGoogleAccount,
} from "../models/userModel";
import { verifyToken } from "../middleware/authMiddleware";
import { isAdmin } from "../middleware/adminMiddleware";

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

// Regular auth routes
router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPasswordController);

// Admin only route
router.get("/users", verifyToken, isAdmin, getAllUsers);

// Get current user details (useful after Google login)
router.get("/me", verifyToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const result = await pool.query(
      'SELECT id, name, email, role, language_preference FROM users WHERE id = $1',
      [userId]
    );
    
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    return res.json({ user: result.rows[0] });
  } catch (err) {
    console.error('Get user error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});

// ✅ Configure Google OAuth Strategy
passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: process.env.GOOGLE_CALLBACK_URL!,
    },
    async (_accessToken, _refreshToken, profile, done) => {
      try {
        // 1. Get info from Google profile
        const googleId = profile.id;
        const email = profile.emails?.[0].value;
        const name = profile.displayName;

        if (!email) {
          return done(new Error("No email found from Google profile"), undefined);
        }

        console.log("Google OAuth - Processing user:", { googleId, email, name });

        // 2. Check if user with this Google ID exists
        let user = await findUserByGoogleId(googleId);
        if (user) {
          console.log("Found existing user by Google ID:", user.id);
          return done(undefined, user);
        }

        // 3. Check if user with this email exists (email/password signup)
        let existingUser = await findUserByEmail(email);
        if (existingUser) {
          console.log("Found existing user by email, linking Google account");
          // Link Google ID to existing account
          user = await linkGoogleAccount(email, googleId);
          return done(undefined, user);
        }

        // 4. Create new user with Google account
        console.log("Creating new user from Google login");
        user = await createUser({
          name: name,
          email: email,
          google_id: googleId,
          role: 'user',
          language_preference: 'en',
          // password is undefined, which is correct for Google users
        });
        
        console.log("New user created:", user.id);
        return done(undefined, user);

      } catch (err) {
        console.error("Google OAuth error:", err);
        return done(err, undefined);
      }
    }
  )
);

// ✅ Note: Session is initialized in app.ts
// We only need to initialize Passport here
router.use(passport.initialize());
router.use(passport.session());

// Serialize user into session
passport.serializeUser((user: any, done) => {
  console.log("Serializing user:", user.id);
  done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser(async (id: string, done) => {
  try {
    const result = await pool.query(
      'SELECT id, name, email, role, language_preference FROM users WHERE id = $1',
      [id]
    );
    console.log("Deserializing user:", id);
    done(null, result.rows[0]);
  } catch (err) {
    console.error("Deserialize error:", err);
    done(err, null);
  }
});

/* ============================
    Google OAuth Routes
============================ */

// Initiate Google login
router.get(
  "/google",
  passport.authenticate("google", { 
    scope: ["profile", "email"],
    prompt: "select_account" // Force account selection
  })
);

// Google callback handler
router.get(
  "/google/callback",
  passport.authenticate("google", { 
    failureRedirect: "http://localhost:5172/login?error=auth_failed",
    session: false // We're using JWT, not sessions for auth
  }),
  (req: Request, res: Response) => {
    try {
      const user = req.user as any;

      if (!user) {
        console.error("No user in callback");
        return res.redirect("http://localhost:5172/login?error=no_user");
      }

      console.log("Google callback - Creating JWT for user:", user.id);

      // Create JWT token with same structure as email/password login
      const token = jwt.sign(
        { 
          id: user.id, 
          email: user.email, 
          role: user.role || 'user',
          name: user.name
        },
        JWT_SECRET,
        { expiresIn: "7d" }
      );

      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5172";
      return res.redirect(`${frontendUrl}/login?token=${token}`);
      
    } catch (error) {
      console.error("Callback error:", error);
      return res.redirect("http://localhost:5172/login?error=callback_failed");
    }
  }
);

router.post("/logout", (req: Request, res: Response) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({ error: "Logout failed" });
    }
    return res.json({ message: "Logged out successfully" });
  });
});

export default router;