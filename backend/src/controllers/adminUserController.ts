import { Request, Response } from 'express';
import pool from '../config/database';
import { IUser } from '../types';
import { sendApprovalEmail, sendAdminNotification } from '../services/emailService';
import { createAdminNotification as createAdminNotif, deleteAdminNotification } from '../models/adminNotificationModel';

// Get all pending users
export const getPendingUsers = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(
      `SELECT id, name, email, role, language_preference, created_at, status, approved_by, approved_at 
       FROM users 
       WHERE status = 'pending' 
       ORDER BY created_at DESC`
    );

    res.status(200).json({
      success: true,
      count: result.rows.length,
      users: result.rows
    });
  } catch (error) {
    console.error('Get pending users error:', error);
    res.status(500).json({ error: 'Failed to fetch pending users' });
  }
};

// Get all users with status filter
export const getUsersByStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status } = req.query;
    
    let query = 'SELECT id, name, email, role, language_preference, created_at, status, approved_by, approved_at FROM users';
    const params: any[] = [];
    
    if (status && ['pending', 'approved', 'denied'].includes(status as string)) {
      query += ' WHERE status = $1';
      params.push(status);
    }
    
    query += ' ORDER BY created_at DESC';
    
    const result = await pool.query(query, params);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      users: result.rows
    });
  } catch (error) {
    console.error('Get users by status error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
};

// Approve user
export const approveUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    const adminUser = req.user as IUser;

    // Update user status to approved
    const result = await pool.query(
      `UPDATE users 
       SET status = 'approved',
           approved_by = $2,
           approved_at = NOW()
       WHERE id = $1 
       RETURNING id, name, email, status, approved_by, approved_at`,
      [userId, adminUser.email]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const user = result.rows[0];

    // Mark related admin notification as actioned
    try {
      await pool.query(
        `UPDATE admin_notifications 
         SET status = 'actioned', actioned_at = NOW() 
         WHERE user_id = $1 AND type = 'user_registration'`,
        [userId]
      );
    } catch (notifError) {
      console.error('Failed to update notification:', notifError);
    }

    // Send approval email to user
    try {
      await sendApprovalEmail(user.email, user.name, true);
      console.log('Approval email sent to:', user.email);
    } catch (emailError) {
      console.error('Failed to send approval email:', emailError);
    }

    res.status(200).json({
      success: true,
      message: `User ${user.name} has been approved`,
      user
    });
  } catch (error) {
    console.error('Approve user error:', error);
    res.status(500).json({ error: 'Failed to approve user' });
  }
};

// Deny user
export const denyUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Update user status to denied
    const result = await pool.query(
      `UPDATE users 
       SET status = 'denied', 
           denial_reason = $1
       WHERE id = $2 
       RETURNING id, name, email, status, denial_reason`,
      [reason || 'No reason provided', userId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const user = result.rows[0];

    // Mark related admin notification as actioned
    try {
      await pool.query(
        `UPDATE admin_notifications 
         SET status = 'actioned', actioned_at = NOW() 
         WHERE user_id = $1 AND type = 'user_registration'`,
        [userId]
      );
    } catch (notifError) {
      console.error('Failed to update notification:', notifError);
    }

    // Send denial email to user
    try {
      await sendApprovalEmail(user.email, user.name, false, user.denial_reason);
      console.log('Denial email sent to:', user.email);
    } catch (emailError) {
      console.error('Failed to send denial email:', emailError);
    }

    res.status(200).json({
      success: true,
      message: `User ${user.name} has been denied`,
      user
    });
  } catch (error) {
    console.error('Deny user error:', error);
    res.status(500).json({ error: 'Failed to deny user' });
  }
};

// Get admin notifications
export const getAdminNotifications = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status } = req.query;
    
    let query = `
      SELECT an.*, u.name as user_name, u.email as user_email, u.status as user_status 
      FROM admin_notifications an
      LEFT JOIN users u ON an.user_id = u.id
    `;
    
    const params: any[] = [];
    
    if (status && ['unread', 'read', 'actioned'].includes(status as string)) {
      query += ' WHERE an.status = $1';
      params.push(status);
    }
    
    query += ' ORDER BY an.created_at DESC';
    
    const result = await pool.query(query, params);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      notifications: result.rows
    });
  } catch (error) {
    console.error('Get admin notifications error:', error);
    res.status(500).json({ error: 'Failed to fetch admin notifications' });
  }
};

// Mark notification as read
export const markNotificationRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const { notificationId } = req.params;
    
    const result = await pool.query(
      `UPDATE admin_notifications 
       SET status = 'read', read_at = NOW() 
       WHERE id = $1 
       RETURNING *`,
      [notificationId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }

    res.status(200).json({
      success: true,
      notification: result.rows[0]
    });
  } catch (error) {
    console.error('Mark notification as read error:', error);
    res.status(500).json({ error: 'Failed to update notification' });
  }
};

// Create admin notification (from frontend)
export const createNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const { type, title, message } = req.body;
    
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required' });
      return;
    }

    // Create notification in database (user_id can be empty string for broadcast notifications)
    const notification = await createAdminNotif({
      user_id: '', // Broadcast notification to all admins
      type: type || 'farmer_action',
      title,
      message,
      status: 'unread'
    });

    // Send email to all admins
    try {
      await sendAdminNotification(title, message);
      console.log('Admin notification email sent');
    } catch (emailError) {
      console.error('Failed to send admin notification email:', emailError);
    }

    res.status(201).json({
      success: true,
      notification
    });
  } catch (error) {
    console.error('Create notification error:', error);
    res.status(500).json({ error: 'Failed to create notification' });
  }
};

// Delete admin notification
export const deleteNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const { notificationId } = req.params;
    
    const deleted = await deleteAdminNotification(notificationId);

    if (!deleted) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Notification deleted successfully'
    });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
};

// Mark all notifications as read
export const markAllNotificationsRead = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(
      `UPDATE admin_notifications 
       SET status = 'read', read_at = NOW() 
       WHERE status = 'unread' 
       RETURNING *`
    );

    res.status(200).json({
      success: true,
      count: result.rowCount,
      message: `${result.rowCount} notifications marked as read`
    });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ error: 'Failed to mark all notifications as read' });
  }
};

// Delete user (admin only)
export const deleteUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const adminUser = req.user as IUser;
    
    // Check if user exists
    const userCheck = await pool.query('SELECT id, role FROM users WHERE id = $1', [userId]);
    
    if (userCheck.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const userToDelete = userCheck.rows[0];

    // Prevent deleting admin users
    if (userToDelete.role === 'admin') {
      res.status(403).json({ error: 'Cannot delete admin users' });
      return;
    }

    // Delete user's crops first (due to foreign key constraint)
    await pool.query('DELETE FROM crops WHERE user_id = $1', [userId]);
    
    // Delete user's profile
    await pool.query('DELETE FROM profiles WHERE user_id = $1', [userId]);
    
    // Delete user's notifications
    await pool.query('DELETE FROM notifications WHERE user_id = $1', [userId]);
    
    // Delete the user
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);

    // Create admin notification
    await createAdminNotif({
      user_id: adminUser.id,
      type: 'user_deleted',
      title: 'User Deleted',
      message: `User ${userToDelete.id} has been deleted by admin.`,
      status: 'unread'
    });

    res.status(200).json({
      success: true,
      message: 'User and all related data deleted successfully'
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'Failed to delete user' });
  }
};
