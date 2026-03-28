import { Router, RequestHandler } from 'express'; 
import {
  getProfile,
  updateProfile,
  updateLanguagePreference,
  getUserProfileById,
  getAllUserProfiles,
  deleteUserProfile,
} from '../controllers/profileController';
import { protect } from '../middleware/authMiddleware';
import { isAdmin } from '../middleware/adminMiddleware';

const router = Router();

// Updated to use double casting (as unknown as RequestHandler)
router.get('/me', protect, getProfile as unknown as RequestHandler);
router.put('/me', protect, updateProfile as unknown as RequestHandler);
router.put('/language', protect, updateLanguagePreference as unknown as RequestHandler);

// Admin routes usually use standard Request, but if they use AuthRequest, cast them too
router.get('/:id', isAdmin, getUserProfileById as unknown as RequestHandler);
router.get('/', isAdmin, getAllUserProfiles as unknown as RequestHandler);
router.delete('/:id', isAdmin, deleteUserProfile as unknown as RequestHandler);

export default router;