// src/routes/testRoutes.ts
import { Router } from 'express';
import { testCropNotifications } from '../jobs/cronJobs';
import { generateCropUpdate } from '../services/aiService';

const router = Router();

/**
 * Test endpoint to manually trigger crop notifications
 * POST /api/test/notifications
 */
router.post('/notifications', async (_req, res) => {
  try {
    await testCropNotifications();
    res.json({ 
      success: true, 
      message: 'Test notifications triggered. Check console for output.' 
    });
  } catch (error: any) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

/**
 * Test AI update generation
 * POST /api/test/ai-update
 * Body: { crop_name, variety?, days_since_planting }
 */
router.post('/ai-update', async (req, res) => {
  try {
    const { crop_name, variety, days_since_planting } = req.body;
    
    if (!crop_name || !days_since_planting) {
      res.status(400).json({ 
        error: 'crop_name and days_since_planting are required' 
      });
    }

    const mockCrop = {
      crop_name,
      variety,
      days_since_planting: parseInt(days_since_planting),
      status: 'growing'
    };

    const update = await generateCropUpdate(mockCrop);
    
    res.json({ 
      success: true,
      crop: mockCrop,
      update 
    });
  } catch (error: any) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

/**
 * Test endpoint to manually trigger weekly crop notifications
 * GET /api/test/crop-notifications
 */
router.get('/crop-notifications', async (_req, res) => {
  try {
    await testCropNotifications();
    res.json({
      success: true,
      message: 'Test crop notifications workflow triggered. Emails will be sent (if configured).'
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

export default router;