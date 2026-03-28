import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import pool from '../config/database';
import { CropQuery, IUser } from '../types';
import { generateNotification } from "../services/notificationAIService";
import { createNotification } from '../models/Notifications';
import { createAdminNotification } from '../models/adminNotificationModel';
import { sendAdminNotification } from '../services/emailService';

// Removed rate limiter - notifications send immediately now

export const addCrop = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { crop_name, variety, planting_date, expected_harvest, location, latitude, longitude } = req.body;

    if (!crop_name || !planting_date) {
      res.status(400).json({
        success: false,
        message: 'Please provide crop name and planting date',
      });
      return;
    }

    const newCrop = {
      id: uuidv4(),
      user_id: (req.user as IUser).id,
      crop_name,
      variety,
      planting_date,
      expected_harvest,
      location,
      latitude,
      longitude
    };

    const query = `
      INSERT INTO crops (id, user_id, crop_name, variety, planting_date, expected_harvest, location, latitude, longitude)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;

    const values = [
      newCrop.id,
      newCrop.user_id,
      newCrop.crop_name,
      newCrop.variety,
      newCrop.planting_date,
      newCrop.expected_harvest || null, // Handle optional field
      newCrop.location || null,
      newCrop.latitude || null,
      newCrop.longitude || null
    ];

    const result = await pool.query(query, values);
    
    // -----------------------------
    // Admin Notification (Email + Dashboard)
    // -----------------------------
    try {
      const user = req.user as IUser;
      const userName = user?.email ? user.email.split('@')[0] : 'Farmer';
      
      // 1. Create Dashboard Notification
      await createAdminNotification({
        user_id: newCrop.user_id,
        type: 'new_crop',
        title: 'New Crop Added',
        message: `${userName} added a new crop: ${crop_name} (${variety}) at ${location}.`,
        status: 'unread'
      });

      // 2. Send Email Notification
      await sendAdminNotification(
        'New Crop Added',
        `User ${userName} (${user.email}) has added a new crop to their farm.<br><br>
         <strong>Crop:</strong> ${crop_name}<br>
         <strong>Variety:</strong> ${variety}<br>
         <strong>Location:</strong> ${location}<br>
         <strong>Planting Date:</strong> ${new Date(planting_date).toLocaleDateString()}<br>`
      );

      console.log('✅ Admin notification sent for new crop');
    } catch (adminErr) {
      console.error('Failed to notify admins:', adminErr);
    }

    // -----------------------------
    // Auto AI Notification (welcome)
    // -----------------------------
    try {
      const user = req.user as IUser;
      const userName = user?.email ? user.email.split('@')[0] : 'Farmer';
      console.log(`🤖 Generating welcome notification for ${crop_name}...`);

      const language = user?.language_preference || 'en';
      const prompt = `Welcome ${userName}! You just planted ${crop_name}. Give them a helpful tip.`;

      // Generate AI text with retry and fallback logic
      const aiResponse = await generateNotification(prompt, language);

      await createNotification({
        user_id: newCrop.user_id,
        title: aiResponse.title,
        message: aiResponse.message,
      });

      console.log(`✅ Notification generated for crop: ${crop_name}`);
    } catch (err: any) {
      console.error("❌ Notification error:", err.message);
    }

    res.status(201).json({
      success: true,
      message: 'Crop added successfully',
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

// Get all crops
export const getAllCrops = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, sort = 'created_at', order = 'DESC', page = '1', limit } = req.query as CropQuery;

    const pageNum = parseInt(page, 10);
    const limitNum = limit ? parseInt(limit, 10) : null;
    const offset = limitNum ? (pageNum - 1) * limitNum : 0;

    let whereClause = 'WHERE user_id = $1';
    const queryParams: any[] = [(req.user as IUser).id];

    if (status) {
      whereClause += ` AND status = $2`;
      queryParams.push(status);
    }

    // Count total
    const totalQuery = `SELECT COUNT(*) FROM crops ${whereClause}`;
    const totalResult = await pool.query(totalQuery, queryParams);
    const count = parseInt(totalResult.rows[0].count, 10);

    // Fetch crops
    let cropQuery = `SELECT * FROM crops ${whereClause} ORDER BY ${sort} ${order}`;

    if (limitNum) {
      cropQuery += ` LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}`;
      queryParams.push(limitNum, offset);
    } else {
      cropQuery += ` OFFSET $${queryParams.length + 1}`;
      queryParams.push(offset);
    }

    const cropsResult = await pool.query(cropQuery, queryParams);

    res.status(200).json({
      success: true,
      count,
      totalPages: limitNum ? Math.ceil(count / limitNum) : 1,
      currentPage: pageNum,
      data: cropsResult.rows,
    });
  } catch (error) {
    next(error);
  }
};

// Get single crop by ID
export const getCropById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await pool.query(
      'SELECT * FROM crops WHERE id = $1 AND user_id = $2',
      [req.params.id, (req.user as IUser).id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: 'Crop not found',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

// Update crop
export const updateCrop = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { crop_name, variety, planting_date, expected_harvest, location, status, latitude, longitude } = req.body;

    const result = await pool.query(
      `UPDATE crops 
       SET crop_name=$1, variety=$2, planting_date=$3, expected_harvest=$4, location=$5, status=$6, latitude=$7, longitude=$8, updated_at=NOW()
       WHERE id=$9 AND user_id=$10 RETURNING *`,
      [crop_name, variety, planting_date, expected_harvest, location, status, latitude, longitude, id, (req.user as IUser).id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: 'Crop not found',
      });
      return;
    }

    // Admin Notification
    try {
      const user = req.user as IUser;
      const userName = user?.email ? user.email.split('@')[0] : 'User';
      
      await createAdminNotification({
        user_id: (req.user as IUser).id,
        type: 'crop_update',
        title: 'Crop Updated',
        message: `${userName} updated crop details for: ${crop_name}.`,
        status: 'unread'
      });
    } catch (e) { console.error("Admin notif error:", e); }

    res.status(200).json({
      success: true,
      message: 'Crop updated successfully',
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

// Delete crop
export const deleteCrop = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await pool.query(
      'DELETE FROM crops WHERE id = $1 AND user_id = $2 RETURNING *',
      [req.params.id, (req.user as IUser).id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: 'Crop not found',
      });
      return;
    }

    // Admin Notification
    try {
      const user = req.user as IUser;
      const userName = user?.email ? user.email.split('@')[0] : 'User';
      
      await createAdminNotification({
        user_id: (req.user as IUser).id,
        type: 'crop_delete',
        title: 'Crop Deleted',
        message: `${userName} deleted a crop.`,
        status: 'unread'
      });
    } catch (e) { console.error("Admin notif error:", e); }

    res.status(200).json({
      success: true,
      message: 'Crop deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

// Update crop status
export const updateCropStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status } = req.body;

    const valid = ['planted', 'growing', 'harvested', 'failed'];

    if (!valid.includes(status)) {
      res.status(400).json({
        success: false,
        message: `Invalid status. Must be: ${valid.join(', ')}`,
      });
      return;
    }

    const result = await pool.query(
      'UPDATE crops SET status = $1, updated_at=NOW() WHERE id = $2 AND user_id = $3 RETURNING *',
      [status, req.params.id, (req.user as IUser).id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: 'Crop not found',
      });
      return;
    }

    // Admin Notification
    try {
      const user = req.user as IUser;
      const userName = user?.email ? user.email.split('@')[0] : 'User';
      
      await createAdminNotification({
        user_id: (req.user as IUser).id,
        type: 'crop_status_update',
        title: 'Crop Status Updated',
        message: `${userName} updated crop status to ${status}.`,
        status: 'unread'
      });
    } catch (e) { console.error("Admin notif error:", e); }

    res.status(200).json({
      success: true,
      message: 'Status updated successfully',
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};
