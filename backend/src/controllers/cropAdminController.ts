import { Request, Response } from "express";
import pool from "../config/database";

export const getAllCrops = async (_req: Request, res: Response): Promise<Response | void> => {
  try {
    const result = await pool.query("SELECT * FROM crops ORDER BY id DESC");
    return res.status(200).json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Error fetching crops", error });
  }
};

export const getCropById = async (req: Request, res: Response): Promise<Response | void> => {
  const { id } = req.params;
  try {
    const result = await pool.query("SELECT * FROM crops WHERE id = $1", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Crop not found" });
    }
    return res.status(200).json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: "Error retrieving crop", error });
  }
};

export const updateCrop = async (req: Request, res: Response): Promise<Response | void> => {
  const { id } = req.params;
  const { crop_name, variety, planting_date, expected_harvest, location, notes } = req.body;
  try {
    const result = await pool.query(
      `UPDATE crops SET crop_name=$1, variety=$2, planting_date=$3, expected_harvest=$4, location=$5, notes=$6, updated_at=NOW() WHERE id=$7 RETURNING *`,
      [crop_name, variety, planting_date, expected_harvest, location, notes, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Crop not found" });
    }
    return res.status(200).json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: "Error updating crop", error });
  }
};

export const deleteCrop = async (req: Request, res: Response): Promise<Response | void> => {
  const { id } = req.params;
  try {
    const result = await pool.query("DELETE FROM crops WHERE id=$1 RETURNING *", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Crop not found" });
    }
    return res.status(200).json({ message: "Crop deleted successfully" });
  } catch (error) {
    return res.status(500).json({ message: "Error deleting crop", error });
  }
};