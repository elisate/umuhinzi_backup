import type { Request, Response } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createNotification, getNotificationsByUser } from "../models/Notifications";
import { IUser } from "../types";
import { sendUserNotification } from "../services/emailService";
import pool from "../config/database";

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-1.0-pro";

async function generateNotificationContent(prompt: string): Promise<string> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) throw new Error("GEMINI_API_KEY missing in environment");

  const genAI = new GoogleGenerativeAI(geminiKey);
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });

  try {
    const result = await model.generateContent(prompt); // <-- fixed
    const text = await result.response;
    return text.text();
  } catch (err: any) {
    console.error("Gemini generation error:", err.message);
    return "Failed to generate content";
  }
}

export const createNotificationController = async (req: Request, res: Response): Promise<void> => {
  try {
    let { title, message, user_id } = req.body;

    if (!message) {
      message = await generateNotificationContent(
        "Write a short notification for the user about their recent activity."
      );
    }

    const notification = await createNotification({
      title: title || "AI Notification",
      message,
      user_id,
    });

    // Send email notification to user
    try {
      const userResult = await pool.query('SELECT email, name FROM users WHERE id = $1', [user_id]);
      if (userResult.rows.length > 0) {
        const user = userResult.rows[0];
        await sendUserNotification(user.email, title || "New Notification", message);
        console.log(`Email notification sent to ${user.email}`);
      }
    } catch (emailError) {
      console.error('Failed to send email notification:', emailError);
      // Don't fail the request if email fails
    }

    res.status(201).json({ success: true, notification });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create notification" });
  }
};

export const getNotificationsController = async (req: Request, res: Response) => {
  const user_id = (req.user as IUser)?.id;
  if (!user_id) return res.status(400).json({ error: "User ID required." });

  try {
    const notifications = await getNotificationsByUser(user_id);
    res.json(notifications);
    return; // <-- ensures all code paths return
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch notifications" });
    return;
  }
};

export const markNotificationAsReadController = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const user_id = (req.user as IUser)?.id;

    const result = await pool.query(
      'UPDATE notifications SET is_read = true, updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, user_id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Notification not found or not authorized' });
      return;
    }

    res.json({ success: true, notification: result.rows[0] });
  } catch (err) {
    console.error('Error marking notification as read:', err);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
};

export const deleteNotificationController = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const user_id = (req.user as IUser)?.id;

    const result = await pool.query(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, user_id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Notification not found or not authorized' });
      return;
    }

    res.json({ success: true, message: 'Notification deleted' });
  } catch (err) {
    console.error('Error deleting notification:', err);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
};