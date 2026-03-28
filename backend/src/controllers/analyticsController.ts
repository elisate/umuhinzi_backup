import { Request, Response } from 'express';
import pool from '../config/database';

/**
 * Get Admin Dashboard Statistics
 */
export const getDashboardStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    // 1. Total Farmers
    const farmersResult = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'farmer' OR role = 'user'");
    const totalFarmers = parseInt(farmersResult.rows[0].count);

    // 2. Active Crops
    const cropsResult = await pool.query("SELECT COUNT(*) FROM crops WHERE status != 'harvested'");
    const activeCrops = parseInt(cropsResult.rows[0].count);

    // 3. AI Queries Today
    const aiResult = await pool.query(
      "SELECT COUNT(*) FROM ai_logs WHERE created_at > NOW() - INTERVAL '24 hours'"
    );
    const aiQueries = parseInt(aiResult.rows[0].count);

    // 4. Reports Pending (Unread Contact Messages)
    const reportsResult = await pool.query("SELECT COUNT(*) FROM contact_messages WHERE status = 'unread'");
    const reportsPending = parseInt(reportsResult.rows[0].count);

    res.json({
      success: true,
      data: {
        totalFarmers,
        activeCrops,
        aiQueries,
        reportsPending
      }
    });
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({ message: 'Server error fetching stats' });
  }
};

/**
 * Get Farmer Activity (New signups per day for last 7 days)
 */
export const getFarmerActivity = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(`
      SELECT 
        TO_CHAR(created_at, 'Dy') as day,
        COUNT(*) as count
      FROM users 
      WHERE created_at > NOW() - INTERVAL '7 days'
      GROUP BY 1, DATE_TRUNC('day', created_at)
      ORDER BY DATE_TRUNC('day', created_at) ASC
    `);

    // Format for Recharts: [{ day: "Mon", Active: 10 }]
    const data = result.rows.map(row => ({
      day: row.day,
      Active: parseInt(row.count)
    }));

    res.json({ success: true, data });
  } catch (error) {
    console.error('Error fetching farmer activity:', error);
    res.status(500).json({ message: 'Server error fetching activity' });
  }
};

/**
 * Get Crop Trends (Crops added per month)
 */
export const getCropTrends = async (_req: Request, res: Response): Promise<void> => {
  try {
    // Get counts of crops by month and crop_name for the last 6 months
    const result = await pool.query(`
      SELECT 
        TO_CHAR(created_at, 'Mon') as month,
        crop_name,
        COUNT(*) as count
      FROM crops 
      WHERE created_at > NOW() - INTERVAL '6 months'
      GROUP BY 1, crop_name, DATE_TRUNC('month', created_at)
      ORDER BY DATE_TRUNC('month', created_at) ASC
    `);

    // Process data to pivot: { month: "Jan", Maize: 10, Rice: 5 }
    const monthlyData: Record<string, any> = {};
    
    result.rows.forEach(row => {
      if (!monthlyData[row.month]) {
        monthlyData[row.month] = { month: row.month };
      }
      // Normalize crop names a bit (e.g., capitalize)
      const cropName = row.crop_name.charAt(0).toUpperCase() + row.crop_name.slice(1).toLowerCase();
      // Simple grouping for common crops, others to 'Other'
      if (['Maize', 'Rice', 'Beans', 'Cassava', 'Potato'].includes(cropName)) {
        monthlyData[row.month][cropName] = parseInt(row.count);
      } else {
        monthlyData[row.month]['Other'] = (monthlyData[row.month]['Other'] || 0) + parseInt(row.count);
      }
    });

    const data = Object.values(monthlyData);

    res.json({ success: true, data });
  } catch (error) {
    console.error('Error fetching crop trends:', error);
    res.status(500).json({ message: 'Server error fetching trends' });
  }
};
