import { Request, Response } from 'express';
import axios from 'axios';

export const getCurrentWeather = async (req: Request, res: Response): Promise<void> => {
  try {
    const { latitude = -1.9441,longitude = 30.0619} = req.query;

    if (!process.env.OPENWEATHER_API_KEY) {
      res.status(500).json({
        success: false,
        message: 'OpenWeather API key not configured'
      });
      return;
    }

    const response = await axios.get('https://api.openweathermap.org/data/2.5/weather', {
      params: {
        lat: latitude,
        lon: longitude,
        appid: process.env.OPENWEATHER_API_KEY,
        units: 'metric'
      }
    });

    res.status(200).json({
      success: true,
      data: response.data
    });
  } catch (error: any) {
    console.error('Weather API error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch weather data',
      error: error.message
    });
  }
};

export const getForecastWeather = async (req: Request, res: Response): Promise<void> => {
  try {
    const { latitude = -1.95, longitude = 29.85 } = req.query;

    if (!process.env.OPENWEATHER_API_KEY) {
      res.status(500).json({
        success: false,
        message: 'OpenWeather API key not configured'
      });
      return;
    }

    const response = await axios.get('https://api.openweathermap.org/data/2.5/forecast', {
      params: {
        lat: latitude,
        lon: longitude,
        appid: process.env.OPENWEATHER_API_KEY,
        units: 'metric'
      }
    });

    res.status(200).json({
      success: true,
      data: response.data
    });
  } catch (error: any) {
    console.error('Weather API error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch weather forecast',
      error: error.message
    });
  }
};

export const geocodeLocation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { query } = req.query;

    if (!query) {
      res.status(400).json({
        success: false,
        message: 'Location query is required'
      });
      return;
    }

    if (!process.env.OPENWEATHER_API_KEY) {
      res.status(500).json({
        success: false,
        message: 'OpenWeather API key not configured'
      });
      return;
    }

    const response = await axios.get('http://api.openweathermap.org/geo/1.0/direct', {
      params: {
        q: query,
        limit: 5,
        appid: process.env.OPENWEATHER_API_KEY
      }
    });

    res.status(200).json({
      success: true,
      data: response.data
    });
  } catch (error: any) {
    console.error('Geocoding API error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to geocode location',
      error: error.message
    });
  }
};