import { Request, Response } from 'express'; 
import pool from '../config/database';
import { IUser } from '../types';

// Get user profile
export const getProfile = async (req: Request, res: Response): Promise<void> => {
  const userId = (req.user as IUser)?.id;
  try {
    const result = await pool.query('SELECT * FROM profiles WHERE user_id = $1', [userId]);
    if (result.rows.length === 0) {
      res.status(404).json({ message: 'Profile not found' });
      return;
    }
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// Update user profile
export const updateProfile = async (req: Request, res: Response): Promise<void> => {
  const userId = (req.user as IUser)?.id;
  const { full_name, region, village, farm_size, digital_literacy_level } = req.body;

  try {
    const upsertQuery = `
      INSERT INTO profiles (user_id, full_name, region, village, farm_size, digital_literacy_level, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
      ON CONFLICT (user_id) 
      DO UPDATE SET
        full_name = EXCLUDED.full_name,
        region = EXCLUDED.region,
        village = EXCLUDED.village,
        farm_size = EXCLUDED.farm_size,
        digital_literacy_level = EXCLUDED.digital_literacy_level,
        updated_at = NOW()
      RETURNING *;
    `;
    
    const values = [userId, full_name, region, village, farm_size, digital_literacy_level];
    const result = await pool.query(upsertQuery, values);

    res.json(result.rows[0]);

  }  catch (error) {
    console.error('Error in updateProfile:', error); 
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateLanguagePreference = async (req: Request, res: Response): Promise<void> => {
  const userId = (req.user as IUser)?.id;
  const { language } = req.body;

  if (!language || !['en', 'rw'].includes(language)) {
    res.status(400).json({ message: 'Invalid language. Must be "en" or "rw".' });
    return;
  }

  try {
    const result = await pool.query(
      'UPDATE users SET language_preference = $1 WHERE id = $2 RETURNING id, name, email, role, language_preference',
      [language, userId]
    );
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating language preference:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Admin: Get user profile by ID
export const getUserProfileById = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const result = await pool.query('SELECT * FROM profiles WHERE user_id = $1', [id]);
    if (result.rows.length === 0) {
      res.status(404).json({ message: 'Profile not found' });
      return;
    }
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// Admin: Get all user profiles
export const getAllUserProfiles = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query('SELECT * FROM profiles');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// Admin: Delete user profile
export const deleteUserProfile = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const result = await pool.query('DELETE FROM profiles WHERE user_id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      res.status(404).json({ message: 'Profile not found' });
      return;
    }
    res.json({ message: 'Profile deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};