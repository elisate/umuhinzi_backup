import { Router, RequestHandler } from 'express';
import {
  addCrop,
  getAllCrops,
  getCropById,
  updateCrop,
  deleteCrop,
  updateCropStatus,
} from '../controllers/cropController';
import { protect } from '../middleware/authMiddleware';

const router = Router();

// We use 'as unknown as RequestHandler' to force TypeScript to accept our custom controller types
router.post('/', protect, addCrop as unknown as RequestHandler);
router.get('/', protect, getAllCrops as unknown as RequestHandler);

router.get('/:id', protect, getCropById as unknown as RequestHandler);
router.put('/:id', protect, updateCrop as unknown as RequestHandler);
router.delete('/:id', protect, deleteCrop as unknown as RequestHandler);

router.patch('/:id/status', protect, updateCropStatus as unknown as RequestHandler);

export default router;