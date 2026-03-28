import { Router } from 'express';
import { protect } from '../middleware/authMiddleware';
import { isAdmin } from '../middleware/adminMiddleware';
import {
  getPendingUsers,
  getUsersByStatus,
  approveUser,
  denyUser,
  getAdminNotifications,
  markNotificationRead,
  createNotification,
  deleteNotification,
  markAllNotificationsRead,
  deleteUser
} from '../controllers/adminUserController';

const router = Router();

// Create admin notification - accessible by all authenticated users
router.post('/notifications', protect, createNotification);

// All other routes require authentication and admin role
router.use(protect);
router.use(isAdmin);

// Get pending users awaiting approval
router.get('/pending', getPendingUsers);

// Get users by status (pending, approved, denied)
router.get('/users', getUsersByStatus);

// Approve a user
router.post('/users/:userId/approve', approveUser);

// Deny a user
router.post('/users/:userId/deny', denyUser);

// Delete a user
router.delete('/users/:userId', deleteUser);

// Get admin notifications
router.get('/notifications', getAdminNotifications);

// Mark all notifications as read (must come before parameterized routes)
router.patch('/notifications/mark-all-read', markAllNotificationsRead);

// Mark notification as read
router.patch('/notifications/:notificationId/read', markNotificationRead);

// Delete notification
router.delete('/notifications/:notificationId', deleteNotification);

export default router;
