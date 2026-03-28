import { Request, Response } from 'express';
import { sendVerificationEmail, verifyEmail, isEmailVerified } from '../services/emailService';
import { IUser } from '../types';

/**
 * Send verification email to user
 */
export const sendVerification = async (req: Request, res: Response): Promise<Response> => {
  try {
    const user = req.user as IUser;
    
    // Check if already verified
    const verified = await isEmailVerified(user.id);
    if (verified) {
      return res.status(400).json({ error: 'Email already verified' });
    }

    await sendVerificationEmail(user.email, user.id);
    
    return res.json({ 
      message: 'Verification email sent. Please check your inbox.' 
    });
  } catch (error: any) {
    console.error('Error sending verification email:', error);
    return res.status(500).json({ error: 'Failed to send verification email' });
  }
};

/**
 * Verify email with token
 */
export const verify = async (req: Request, res: Response): Promise<Response> => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ error: 'Verification token required' });
    }

    const success = await verifyEmail(token);

    if (!success) {
      return res.status(400).json({ error: 'Invalid or expired verification token' });
    }

    return res.json({ 
      message: 'Email verified successfully!' 
    });
  } catch (error: any) {
    console.error('Error verifying email:', error);
    return res.status(500).json({ error: 'Failed to verify email' });
  }
};

/**
 * Check verification status
 */
export const checkVerification = async (req: Request, res: Response): Promise<Response> => {
  try {
    const user = req.user as IUser;
    const verified = await isEmailVerified(user.id);
    
    return res.json({ verified });
  } catch (error: any) {
    console.error('Error checking verification status:', error);
    return res.status(500).json({ error: 'Failed to check verification status' });
  }
};

/**
 * Resend verification email
 */
export const resendVerification = async (req: Request, res: Response): Promise<Response> => {
  try {
    const user = req.user as IUser;
    
    // Check if already verified
    const verified = await isEmailVerified(user.id);
    if (verified) {
      return res.status(400).json({ error: 'Email already verified' });
    }

    await sendVerificationEmail(user.email, user.id);
    
    return res.json({ 
      message: 'Verification email resent successfully' 
    });
  } catch (error: any) {
    console.error('Error resending verification email:', error);
    return res.status(500).json({ error: 'Failed to resend verification email' });
  }
};
