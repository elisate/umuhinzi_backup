import { Router } from 'express';
import { getCurrentWeather, getForecastWeather, geocodeLocation } from '../controllers/weatherController';
import { protect } from '../middleware/authMiddleware';

const router = Router();

router.get('/weather/current', protect, getCurrentWeather);
router.get('/weather/forecast', protect, getForecastWeather);
router.get('/weather/geocode', protect, geocodeLocation);

export default router;