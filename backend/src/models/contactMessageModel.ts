import pool from '../config/database';

export interface ContactMessage {
  id?: string;
  name: string;
  email: string;
  message: string;
  status?: 'unread' | 'read';
  created_at?: Date;
}

export const createMessage = async (messageData: ContactMessage) => {
  const { name, email, message } = messageData;
  
  const query = `
    INSERT INTO contact_messages (name, email, message, status)
    VALUES ($1, $2, $3, 'unread')
    RETURNING *
  `;
  
  const result = await pool.query(query, [name, email, message]);
  return result.rows[0];
};

export const getAllMessages = async () => {
  const query = `
    SELECT * FROM contact_messages
    ORDER BY created_at DESC
  `;
  
  const result = await pool.query(query);
  return result.rows;
};

export const getMessageById = async (id: string) => {
  const query = `
    SELECT * FROM contact_messages
    WHERE id = $1
  `;
  
  const result = await pool.query(query, [id]);
  return result.rows[0];
};

export const updateMessageStatus = async (id: string, status: 'read' | 'unread') => {
  const query = `
    UPDATE contact_messages
    SET status = $1
    WHERE id = $2
    RETURNING *
  `;
  
  const result = await pool.query(query, [status, id]);
  return result.rows[0];
};

export const deleteMessage = async (id: string) => {
  const query = `
    DELETE FROM contact_messages
    WHERE id = $1
    RETURNING *
  `;
  
  const result = await pool.query(query, [id]);
  return result.rows[0];
};

export const getUnreadCount = async () => {
  const query = `
    SELECT COUNT(*) as count
    FROM contact_messages
    WHERE status = 'unread'
  `;
  
  const result = await pool.query(query);
  return parseInt(result.rows[0].count);
};
