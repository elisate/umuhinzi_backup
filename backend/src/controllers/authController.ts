// src/controllers/authController.ts
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import pool from '../config/database';
import { findUserByEmail, createUser, setResetToken, resetPassword } from '../models/userModel';
import { createAdminNotification } from '../models/adminNotificationModel';
import { sendVerificationEmail, sendAdminNotification } from '../services/emailService';

const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

export const register = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { name, email, password, role } = req.body;
    
    // Validate required fields
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    // Check if email already exists
    const existing = await findUserByEmail(email);
    if (existing) {
      return res.status(400).json({ error: 'This email is already registered. Please login or use a different email.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await createUser({ 
      name, 
      email, 
      password: passwordHash, 
      role,
      language_preference: 'en',
      // google_id is undefined for email/password registrations
    });

    // Send email verification
    try {
      await sendVerificationEmail(email, user.id);
      console.log('Verification email sent to:', email);
    } catch (emailError) {
      console.error('Failed to send verification email:', emailError);
      // Don't fail the registration if email fails
    }

    // Create admin notification for new user registration
    try {
      await createAdminNotification({
        user_id: user.id,
        type: 'user_registration',
        title: 'New User Registration',
        message: `${name} (${email}) has registered and is awaiting approval.`,
        status: 'unread'
      });
      
      // Send email to admins
      await sendAdminNotification(
        'New User Registration',
        `${name} (${email}) has registered and is awaiting approval.`
      );
      
      console.log('Admin notification created for new user registration');
    } catch (notifError) {
      console.error('Failed to create admin notification:', notifError);
      // Don't fail the registration if notification fails
    }

    // Note: User is now in 'pending' status by default (from migration)
    // They cannot login until approved by admin
    res.status(201).json({ 
      message: 'Registration successful! Please verify your email and wait for admin approval.',
      user: { id: user.id, name: user.name, email: user.email, status: 'pending' }
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

export const login = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { email, password } = req.body;

    // Admin login check
    if (email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
      // Try to find the real admin user in DB to get a valid UUID
      const dbAdmin = await findUserByEmail(email);
      
      const adminId = dbAdmin ? dbAdmin.id : 'admin-0';
      const adminName = dbAdmin ? dbAdmin.name : 'System Administrator';
      // Use DB role if available, otherwise 'admin'
      const adminRole = dbAdmin ? dbAdmin.role : 'admin'; 
      
      const adminToken = jwt.sign(
        { id: adminId, email, role: adminRole },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.status(200).json({
        message: 'Admin login successful',
        user: { id: adminId, name: adminName, email, role: adminRole },
        token: adminToken
      });
    }

    // Regular user login
    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    // Check if user account is approved
    if (user.status === 'pending') {
      return res.status(403).json({ 
        error: 'Your account is pending approval by an administrator. Please check back later.' 
      });
    }

    if (user.status === 'denied') {
      return res.status(403).json({ 
        error: 'Your account registration was denied. Please contact support for more information.' 
      });
    }

    if (!user.password) {
      return res.status(400).json({ error: 'Please login with Google' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { password: _, ...userWithoutPassword } = user;

    // Notify admin about user login (only for farmers, not admins)
    if (user.role !== 'admin') {
      try {
        await createAdminNotification({
          user_id: user.id,
          type: 'farmer_action',
          title: 'User Login',
          message: `${user.name} (${user.email}) logged in to the system.`,
          status: 'unread'
        });
        
        await sendAdminNotification(
          'User Login',
          `${user.name} (${user.email}) logged in to the system.`
        );
      } catch (notifError) {
        console.error('Failed to send login notification:', notifError);
      }
    }

    return res.status(200).json({
      message: 'Login successful',
      user: userWithoutPassword,
      token
    });

  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

export const forgotPassword = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { email } = req.body;
    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(400).json({ error: 'Email not found' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = new Date(Date.now() + 10 * 60 * 1000);

    await setResetToken(email, otp, expiry);

    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'UmuhinziHub Password Reset OTP',
      html: `<p>Your OTP code is: <b>${otp}</b></p>`
    });

    res.json({ message: 'OTP sent to your email.' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Server error sending OTP' });
  }
};

export const resetPasswordController = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ error: 'Email, OTP, and new password are required' });
    }

    const user = await findUserByEmail(email);
    if (!user || !user.reset_token || !user.reset_token_expiry) {
      return res.status(400).json({ error: 'No OTP request found' });
    }

    if (user.reset_token !== otp) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    if (new Date(user.reset_token_expiry) < new Date()) {
      return res.status(400).json({ error: 'OTP has expired' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updatedUser = await resetPassword(otp, passwordHash);

    res.json({ message: 'Password reset successful', user: updatedUser });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Server error resetting password' });
  }
};

export const getAllUsers = async (_req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT id, name, email, role, created_at FROM users');
    res.status(200).json({ users: result.rows });
  } catch (err) {
    console.error('Fetch users error:', err);
    res.status(500).json({ error: 'Server error fetching users' });
  }
};