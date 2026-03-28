import { Router } from 'express';
import { getDashboardStats, getFarmerActivity, getCropTrends } from '../controllers/analyticsController';
import { protect } from '../middleware/authMiddleware';
import { isAdmin } from '../middleware/adminMiddleware';

const router = Router();

// All analytics routes require Admin access
router.use(protect);
router.use(isAdmin);

router.get('/stats', getDashboardStats);
router.get('/activity', getFarmerActivity);
router.get('/trends', getCropTrends);

export default router;
