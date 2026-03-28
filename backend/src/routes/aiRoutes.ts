import { Router, RequestHandler } from 'express';
import { getAIGeneratedText } from '../controllers/aiController';// import { protect } from '../middleware/auth'; // Commented out - not used in testing
import upload from '../middleware/upload';
import rateLimit from 'express-rate-limit';

const router = Router();

// AI rate limiter: 5 requests per minute per IP
const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 requests per minute
  message: { 
    success: false, 
    message: 'Too many AI requests. Please try again in a minute.' 
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * POST /api/ai/ask
 * Get AI-powered crop advice, ask a question, or analyze an image.
 * 
 * TESTING MODE: Authentication temporarily disabled
 * To enable auth, uncomment the 'protect as RequestHandler' line
 * 
 * Body (for text-based requests - application/json):
 * - crop_name: string (optional)
 * - planting_date: string (optional)
 * - location: string (optional)
 * - question: string (required if no crop_name)
 * - language: string (optional, default: 'English')
 * 
 * Body (for image analysis - multipart/form-data):
 * - file: file (required - plant image)
 * - question: string (optional, for context)
 * - language: string (optional)
 */
router.post(
  '/ask', 
  aiLimiter,
  // protect as RequestHandler, // Uncomment this for authentication
  upload.single('file'), // Must match form-data field name
  getAIGeneratedText as RequestHandler
);

// Test endpoint to verify routes are working
router.get('/test', (_req, res) => {
  res.json({ 
    success: true, 
    message: 'AI routes are working!',
    endpoint: '/api/ai/ask',
    methods: ['POST']
  });
});

export default router;