import { Request, Response } from "express";
import pool from "../config/database";

export const getStats = async (_req: Request, res: Response) => {
  try {
    const [farmerCountResult, cropCountResult] = await Promise.all([
      pool.query("SELECT COUNT(*) FROM users WHERE role = 'farmer'"),
      pool.query("SELECT COUNT(*) FROM crops"),
    ]);

    const stats = {
      totalFarmers: parseInt(farmerCountResult.rows[0].count, 10),
      activeCrops: parseInt(cropCountResult.rows[0].count, 10),
      aiQueries: 0, // Placeholder
      reportsPending: 0, // Placeholder
    };

    res.status(200).json(stats);
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    res.status(500).json({ message: "Error fetching dashboard stats", error });
  }
};

export const getPaginatedFarmers = async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string, 10) || 1;
  const limit = parseInt(req.query.limit as string, 10) || 10;
  const searchTerm = (req.query.searchTerm as string) || "";
  const offset = (page - 1) * limit;

  try {
    const searchTermCondition = searchTerm
      ? `WHERE (name ILIKE $3 OR email ILIKE $3)`
      : "";
    const values = searchTerm ? [limit, offset, `%${searchTerm}%`] : [limit, offset];

    const farmersQuery = `
      SELECT id, name, email, role, created_at 
      FROM users 
      ${searchTermCondition}
      ORDER BY created_at DESC 
      LIMIT $1 OFFSET $2
    `;
    
    const totalQuery = `SELECT COUNT(*) FROM users ${searchTermCondition}`;
    const totalValues = searchTerm ? [`%${searchTerm}%`] : [];

    const [farmersResult, totalResult] = await Promise.all([
      pool.query(farmersQuery, values),
      pool.query(totalQuery, totalValues),
    ]);

    const total = parseInt(totalResult.rows[0].count, 10);
    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      farmers: farmersResult.rows,
      total,
      page,
      totalPages,
    });
  } catch (error) {
    console.error("Error fetching paginated farmers:", error);
    res.status(500).json({ message: "Error fetching paginated farmers", error });
  }
};

export const getPaginatedCrops = async (req: Request, res: Response) => {
  const searchTerm = (req.query.searchTerm as string) || "";

  try {
    let query = `
      SELECT 
        c.*, 
        u.name as farmer_name, 
        u.email as farmer_email 
      FROM crops c 
      LEFT JOIN users u ON c.user_id = u.id
    `;
    const values = [];

    if (searchTerm) {
      query += ` WHERE c.crop_name ILIKE $1 OR u.name ILIKE $1`;
      values.push(`%${searchTerm}%`);
    }
    
    query += ` ORDER BY c.created_at DESC`;

    const result = await pool.query(query, values);

    res.status(200).json(result.rows);
  } catch (error) {
    console.error("Error fetching crops with filters:", error);
    res.status(500).json({ message: "Error fetching crops with filters", error });
  }
};