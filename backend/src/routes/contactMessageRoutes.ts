import { Router } from 'express';
import * as contactMessageController from '../controllers/contactMessageController';
import { verifyToken } from '../middleware/authMiddleware';

const router = Router();

// Public route - anyone can submit a message
router.post('/submit', contactMessageController.submitMessage);

// Protected routes - only admins can view/manage messages
router.get('/', verifyToken, contactMessageController.getAllMessages);
router.get('/unread-count', verifyToken, contactMessageController.getUnreadCount);
router.get('/:id', verifyToken, contactMessageController.getMessageById);
router.patch('/:id/mark-read', verifyToken, contactMessageController.markAsRead);
router.post('/:id/reply', verifyToken, contactMessageController.replyToMessage);
router.delete('/:id', verifyToken, contactMessageController.deleteMessage);

export default router;
