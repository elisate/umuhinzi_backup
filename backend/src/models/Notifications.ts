import pool from "../config/database";

export interface Notification {
  id?: number;
  user_id: string;  // UUID string
  title: string;
  message: string;
  is_read?: boolean;
  created_at?: Date;
  updated_at?: Date;
}

export const createNotification = async (notification: Notification) => {
  const query = `INSERT INTO notifications (user_id, title, message) VALUES ($1, $2, $3) RETURNING *;`;
  const values = [notification.user_id, notification.title, notification.message];
  const result = await pool.query(query, values);
  return result.rows[0];
};

export const getNotificationsByUser = async (user_id: string) => {
  const result = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`,
    [user_id]
  );
  return result.rows;
};