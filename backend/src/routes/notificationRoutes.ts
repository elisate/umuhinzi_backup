import { Router } from 'express';
import { protect } from '../middleware/authMiddleware';
import { createNotificationController, getNotificationsController, markNotificationAsReadController, deleteNotificationController } from '../controllers/notificationController';

const router = Router();

// GET /api/notifications - Get all notifications for the logged-in user
router.get('/', protect, getNotificationsController);

// POST /api/notifications - Create a new notification
router.post('/', protect, createNotificationController);

// PUT /api/notifications/:id/read - Mark notification as read
router.put('/:id/read', protect, markNotificationAsReadController);

// DELETE /api/notifications/:id - Delete a notification
router.delete('/:id', protect, deleteNotificationController);

export default router;
