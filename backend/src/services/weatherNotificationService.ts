import axios from 'axios';
import { sendAdminNotification } from './emailService';
import { createAdminNotification } from '../models/adminNotificationModel';

interface WeatherData {
  main: {
    temp: number;
    humidity: number;
  };
  weather: Array<{
    main: string;
    description: string;
  }>;
  wind: {
    speed: number;
  };
  rain?: {
    '1h'?: number;
    '3h'?: number;
  };
}

/**
 * Check weather and send alerts to admin if necessary
 */
export const checkWeatherAndNotify = async (
  location: string = 'Kigali,RW'
): Promise<void> => {
  try {
    const apiKey = process.env.OPENWEATHER_API_KEY;
    if (!apiKey) {
      console.error('OpenWeather API key not configured');
      return;
    }

    const response = await axios.get<WeatherData>(
      `https://api.openweathermap.org/data/2.5/weather?q=${location}&appid=${apiKey}&units=metric`
    );

    const weather = response.data;
    const alerts: string[] = [];

    // Check for heavy rain
    if (weather.rain?.['1h'] && weather.rain['1h'] > 10) {
      alerts.push(`Heavy rainfall detected: ${weather.rain['1h']}mm in the last hour`);
    }

    // Check for extreme temperatures
    if (weather.main.temp > 35) {
      alerts.push(`High temperature alert: ${weather.main.temp}°C - Heat stress risk for crops`);
    } else if (weather.main.temp < 10) {
      alerts.push(`Low temperature alert: ${weather.main.temp}°C - Frost risk for crops`);
    }

    // Check for high wind
    if (weather.wind.speed > 15) {
      alerts.push(`Strong wind alert: ${weather.wind.speed} m/s - Risk of crop damage`);
    }

    // Check for storms
    if (weather.weather[0].main === 'Thunderstorm') {
      alerts.push('Thunderstorm alert - Farmers should take precautions');
    }

    // Send notifications if there are any alerts
    if (alerts.length > 0) {
      const alertMessage = alerts.join('\n');
      const title = 'Weather Alert';
      
      // Create admin notification in database
      await createAdminNotification({
        user_id: null,
        type: 'weather_alert',
        title,
        message: `Location: ${location}\n\n${alertMessage}\n\nCurrent conditions: ${weather.weather[0].description}, ${weather.main.temp}°C`,
        status: 'unread'
      });

      // Send email to admin
      await sendAdminNotification(
        title,
        `
        <h3>Weather Alert for ${location}</h3>
        <ul>
          ${alerts.map(alert => `<li>${alert}</li>`).join('')}
        </ul>
        <p><strong>Current Conditions:</strong></p>
        <ul>
          <li>Weather: ${weather.weather[0].description}</li>
          <li>Temperature: ${weather.main.temp}°C</li>
          <li>Humidity: ${weather.main.humidity}%</li>
          <li>Wind Speed: ${weather.wind.speed} m/s</li>
        </ul>
        <p>Please inform farmers to take necessary precautions.</p>
        `
      );

      console.log(`Weather alert sent to admin: ${alerts.join(', ')}`);
    } else {
      console.log(`Weather check completed for ${location} - No alerts`);
    }
  } catch (error) {
    console.error('Error checking weather:', error);
  }
};

/**
 * Get current weather for a location
 */
export const getCurrentWeather = async (
  location: string = 'Kigali,RW'
): Promise<any> => {
  try {
    const apiKey = process.env.OPENWEATHER_API_KEY;
    if (!apiKey) {
      throw new Error('OpenWeather API key not configured');
    }

    const response = await axios.get(
      `https://api.openweathermap.org/data/2.5/weather?q=${location}&appid=${apiKey}&units=metric`
    );

    return response.data;
  } catch (error) {
    console.error('Error fetching weather:', error);
    throw error;
  }
};

/**
 * Schedule periodic weather checks (call this from your server startup)
 */
export const scheduleWeatherChecks = (): void => {
  // Check weather every 6 hours
  const INTERVAL = 6 * 60 * 60 * 1000; // 6 hours in milliseconds

  console.log('Weather notification service started - checking every 6 hours');

  // Run initial check after 1 minute
  setTimeout(() => {
    checkWeatherAndNotify('Kigali,RW');
  }, 60 * 1000);

  // Then run every 6 hours
  setInterval(() => {
    checkWeatherAndNotify('Kigali,RW');
  }, INTERVAL);
};
