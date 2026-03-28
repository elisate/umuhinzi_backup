// src/jobs/cronJobs.ts
import cron from 'node-cron';
import pool from '../config/database';
import { createNotification } from '../models/Notifications';
import { generateNotification } from '../services/notificationAIService';
import { sendUserNotification } from '../services/emailService';
import axios from 'axios';

// Helper to get weather for coordinates
async function getWeatherForCrop(latitude: number, longitude: number) {
  try {
    const apiKey = process.env.OPENWEATHER_API_KEY;
    if (!apiKey || !latitude || !longitude) return null;

    const response = await axios.get(
      `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${apiKey}&units=metric`
    );
    return response.data;
  } catch (error) {
    console.error('Failed to fetch crop weather:', error);
    return null;
  }
}

/**
 * Core logic for crop notifications
 * Can be called by Cron or Manual Trigger
 */
const processCropNotifications = async () => {
  console.log('🌾 Processing crop notifications...');

  try {
    // Select crops that haven't received a notification in the last 20 hours
    const cropsResult = await pool.query(`
      SELECT 
        c.id, c.user_id, c.crop_name, c.variety, c.planting_date,
        c.expected_harvest, c.location, c.status, c.latitude, c.longitude,
        (CURRENT_DATE - c.planting_date::date) as days_since_planting,
        u.name as user_name, u.email as user_email, u.language_preference
      FROM crops c
      JOIN users u ON u.id = c.user_id
      WHERE c.status IN ('planted', 'growing')
      AND (c.last_notification_sent_at IS NULL OR c.last_notification_sent_at < NOW() - INTERVAL '20 hours')
    `);

    console.log(`Found ${cropsResult.rows.length} crops eligible for notifications.`);

    for (const crop of cropsResult.rows) {
      const days = parseInt(crop.days_since_planting);
      const notificationType = getNotificationType(days);
      
      // If no specific milestone, we might still want to send a weather alert or general tip occasionally
      if (!notificationType && days % 5 !== 0) continue; 

      const type = notificationType || 'general_tip';
      
      // Fetch weather if coordinates exist
      let weatherContext = "";
      if (crop.latitude && crop.longitude) {
        const weather = await getWeatherForCrop(crop.latitude, crop.longitude);
        if (weather) {
          weatherContext = `
          Current local weather: ${weather.weather[0].description}, Temp: ${Math.round(weather.main.temp)}°C, Humidity: ${weather.main.humidity}%.
          Wind: ${Math.round(weather.wind.speed)} m/s.
          `;
        }
      }

      const prompt = buildPrompt(crop, days, type, crop.language_preference, weatherContext);

      // Generate AI message (string)
      const aiResponse = await generateNotification(prompt, crop.language_preference);

      // Save notification to database
      await createNotification({
        user_id: crop.user_id,
        title: aiResponse.title,
        message: aiResponse.message,
      });

      // Update last_notification_sent_at
      await pool.query('UPDATE crops SET last_notification_sent_at = NOW() WHERE id = $1', [crop.id]);

      // Send email notification
      if (crop.user_email) {
        await sendUserNotification(
          crop.user_email, 
          aiResponse.title, 
          aiResponse.message
        );
      }

      console.log(`✅ Notification sent for crop ${crop.crop_name} (User ${crop.user_id}) - Type: ${type}`);
    }

    console.log('✨ Crop notification check completed');
  } catch (err) {
    console.error('❌ Cron job error:', err);
  }
};

/**
 * Crop Notification Job: Runs every hour to check for milestones
 */
export const startCropNotificationCron = () => {
  // Run every hour (at minute 0)
  cron.schedule('0 * * * *', async () => {
    console.log('🌾 Running hourly crop notification check...');
    await processCropNotifications();
  });

  console.log('✅ Cron job scheduled: Hourly crop notifications');
};

/**
 * Determine which notification to send based on days since planting
 */
function getNotificationType(days: number): string | null {
  if (days === 3) return 'welcome_followup';
  if (days % 7 === 0) return 'weekly_update';
  if ([14, 30, 45, 60].includes(days)) return 'fertilizing';
  if ([21].includes(days) || (days > 30 && days % 15 === 0)) return 'pest_check';
  if (days === 75 || days === 90 || days === 105) return 'harvest_prep'; // Check multiple days for harvest prep window
  return null;
}

/**
 * Build AI prompt with multilingual support
 */
function buildPrompt(crop: any, days: number, type: string, language = 'en', weatherContext = ''): string {
  const langPrompt =
    language === 'rw'
      ? 'Please respond in Kinyarwanda. Keep it friendly and helpful for a Rwandan farmer.'
      : 'Respond in English with a friendly and helpful farming tone.';

  let baseContext = `${langPrompt} The crop ${crop.crop_name} (${crop.variety}) was planted ${days} days ago.`;
  
  if (weatherContext) {
    baseContext += ` Weather context: ${weatherContext} Use this weather info to give relevant advice (e.g. delay spraying if windy/rainy, water if hot/dry).`;
  }

  switch (type) {
    case 'welcome_followup':
      return `${baseContext} Give a short check-in message with care tips and early growth advice.`;
    case 'weekly_update':
      return `${baseContext} Provide a weekly update. Mention general growth progress and what to do this week.`;
    case 'fertilizing':
      return `${baseContext} Remind the farmer to check if fertilizer is needed now. Include generic dosage advice or "check local agronomist".`;
    case 'pest_check':
      return `${baseContext} Advise the farmer to check for pests or diseases common at this stage. Give practical preventive advice.`;
    case 'harvest_prep':
      return `${baseContext} The crop is maturing. Give signs of maturity to look for and post-harvest preparation steps.`;
    case 'general_tip':
    default:
      return `${baseContext} Provide a brief, useful farming tip relevant to this crop age.`;
  }
}

/**
 * Manual trigger for testing notifications.
 */
export const testCropNotifications = async () => {
  console.log('🌾 Manually triggering crop notification job...');
  await processCropNotifications();
};
