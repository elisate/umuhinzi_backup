import pool from '../config/database';
import { v4 as uuidv4 } from 'uuid';

export interface AdminNotification {
  id?: string;
  user_id: string | null;
  type: string;
  title: string;
  message: string;
  status?: 'unread' | 'read' | 'actioned';
  created_at?: Date;
  read_at?: Date;
  actioned_at?: Date;
}

export const createAdminNotification = async (notification: AdminNotification): Promise<any> => {
  const id = notification.id || uuidv4();
  
  const result = await pool.query(
    `INSERT INTO admin_notifications (id, user_id, type, title, message, status) 
     VALUES ($1, $2, $3, $4, $5, $6) 
     RETURNING *`,
    [
      id,
      notification.user_id,
      notification.type,
      notification.title,
      notification.message,
      notification.status || 'unread'
    ]
  );
  
  return result.rows[0];
};

export const getAdminNotifications = async (status?: string): Promise<any[]> => {
  let query = `
    SELECT an.*, u.name as user_name, u.email as user_email 
    FROM admin_notifications an
    LEFT JOIN users u ON an.user_id = u.id
  `;
  
  const params: any[] = [];
  
  if (status) {
    query += ' WHERE an.status = $1';
    params.push(status);
  }
  
  query += ' ORDER BY an.created_at DESC';
  
  const result = await pool.query(query, params);
  return result.rows;
};

export const markNotificationAsRead = async (id: string): Promise<any> => {
  const result = await pool.query(
    `UPDATE admin_notifications 
     SET status = 'read', read_at = NOW() 
     WHERE id = $1 
     RETURNING *`,
    [id]
  );
  
  return result.rows[0];
};

export const markNotificationAsActioned = async (id: string): Promise<any> => {
  const result = await pool.query(
    `UPDATE admin_notifications 
     SET status = 'actioned', actioned_at = NOW() 
     WHERE id = $1 
     RETURNING *`,
    [id]
  );
  
  return result.rows[0];
};

export const deleteAdminNotification = async (id: string): Promise<boolean> => {
  const result = await pool.query(
    'DELETE FROM admin_notifications WHERE id = $1',
    [id]
  );
  
  return (result.rowCount ?? 0) > 0;
};
