import nodemailer from 'nodemailer';
import crypto from 'crypto';
import pool from '../config/database';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

/**
 * Send email verification link
 */
export const sendVerificationEmail = async (email: string, userId: string): Promise<void> => {
  const verificationToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

  // Store verification token in database
  await pool.query(
    `INSERT INTO email_verifications (user_id, token, expires_at) 
     VALUES ($1, $2, $3) 
     ON CONFLICT (user_id) 
     DO UPDATE SET token = $2, expires_at = $3, verified_at = NULL`,
    [userId, verificationToken, expiresAt]
  );

  const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: 'Verify Your Email - UmuhinziHub',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0FA958;">Welcome to UmuhinziHub!</h2>
        <p>Thank you for registering. Please verify your email address by clicking the button below:</p>
        <a href="${verificationUrl}" 
           style="display: inline-block; padding: 12px 24px; background-color: #0FA958; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0;">
          Verify Email
        </a>
        <p>Or copy and paste this link into your browser:</p>
        <p style="color: #666; word-break: break-all;">${verificationUrl}</p>
        <p>This link will expire in 24 hours.</p>
        <hr style="margin-top: 30px; border: none; border-top: 1px solid #ddd;">
        <p style="color: #888; font-size: 12px;">If you didn't create an account, please ignore this email.</p>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Verify email with token
 */
export const verifyEmail = async (token: string): Promise<boolean> => {
  const result = await pool.query(
    `SELECT user_id FROM email_verifications 
     WHERE token = $1 AND expires_at > NOW() AND verified_at IS NULL`,
    [token]
  );

  if (result.rows.length === 0) {
    return false;
  }

  const userId = result.rows[0].user_id;

  // Mark as verified
  await pool.query(
    `UPDATE email_verifications SET verified_at = NOW() WHERE token = $1`,
    [token]
  );

  // Update user email_verified status
  await pool.query(
    `UPDATE users SET email_verified = true WHERE id = $1`,
    [userId]
  );

  return true;
};

/**
 * Check if user's email is verified
 */
export const isEmailVerified = async (userId: string): Promise<boolean> => {
  const result = await pool.query(
    `SELECT email_verified FROM users WHERE id = $1`,
    [userId]
  );

  return result.rows[0]?.email_verified || false;
};

/**
 * Send notification email to admin about user action
 */
export const sendAdminNotification = async (
  subject: string,
  message: string
): Promise<void> => {
  // Get all admin emails
  const admins = await pool.query(
    `SELECT email FROM users WHERE role = 'admin'`
  );

  const adminEmails = admins.rows.map(admin => admin.email);

  if (adminEmails.length === 0) return;

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: adminEmails.join(','),
    subject: `UmuhinziHub Admin: ${subject}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0FA958;">Admin Notification</h2>
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 5px; margin: 20px 0;">
          <p style="margin: 0;">${message}</p>
        </div>
        <p>Login to your admin dashboard to view more details.</p>
        <a href="${process.env.FRONTEND_URL}/admin" 
           style="display: inline-block; padding: 12px 24px; background-color: #0FA958; color: white; text-decoration: none; border-radius: 5px;">
          Go to Admin Dashboard
        </a>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Send notification email to user
 */
export const sendUserNotification = async (
  email: string,
  subject: string,
  message: string
): Promise<void> => {
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: `UmuhinziHub: ${subject}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0FA958;">UmuhinziHub Notification</h2>
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 5px; margin: 20px 0;">
          <p style="margin: 0;">${message}</p>
        </div>
        <p>Login to your dashboard for more details.</p>
        <a href="${process.env.FRONTEND_URL}/user" 
           style="display: inline-block; padding: 12px 24px; background-color: #0FA958; color: white; text-decoration: none; border-radius: 5px;">
          Go to Dashboard
        </a>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
};

/**
 * Send account approval email
 */
export const sendApprovalEmail = async (
  email: string,
  name: string,
  approved: boolean,
  reason?: string
): Promise<void> => {
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: approved ? 'Account Approved - UmuhinziHub' : 'Account Status - UmuhinziHub',
    html: approved
      ? `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #0FA958;">🎉 Account Approved!</h2>
          <p>Hello ${name},</p>
          <p>Great news! Your UmuhinziHub account has been approved.</p>
          <p>You can now login and access all features.</p>
          <a href="${process.env.FRONTEND_URL}/login" 
             style="display: inline-block; padding: 12px 24px; background-color: #0FA958; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0;">
            Login Now
          </a>
        </div>
      `
      : `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #dc2626;">Account Status Update</h2>
          <p>Hello ${name},</p>
          <p>We regret to inform you that your UmuhinziHub account registration could not be approved at this time.</p>
          ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
          <p>If you have any questions, please contact our support team.</p>
        </div>
      `
  };

  await transporter.sendMail(mailOptions);
};
