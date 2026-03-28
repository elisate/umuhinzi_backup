import { Pool } from 'pg';
import 'dotenv/config';
import bcrypt from 'bcryptjs';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false } // Force SSL for Render
});

const seed = async () => {
  try {
    console.log('🌱 Connecting to database...');
    
    // 1. Create Tables
    console.log('🛠️ Creating tables...');
    await pool.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

      CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password VARCHAR(255),
          role VARCHAR(50) DEFAULT 'user',
          google_id VARCHAR(255) UNIQUE,
          language_preference VARCHAR(10) DEFAULT 'en',
          reset_token VARCHAR(255),
          reset_token_expiry TIMESTAMP,
          email_verified BOOLEAN DEFAULT FALSE,
          status VARCHAR(20) DEFAULT 'active',
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS crops (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          crop_name VARCHAR(255) NOT NULL,
          variety VARCHAR(255),
          planting_date DATE NOT NULL,
          expected_harvest DATE,
          location VARCHAR(255),
          latitude DECIMAL(10, 8),
          longitude DECIMAL(11, 8),
          status VARCHAR(50) DEFAULT 'planted',
          last_notification_sent_at TIMESTAMP,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS notifications (
          id SERIAL PRIMARY KEY,
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          title VARCHAR(255) NOT NULL,
          message TEXT NOT NULL,
          is_read BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS admin_notifications (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID REFERENCES users(id) ON DELETE SET NULL,
          type VARCHAR(50) NOT NULL,
          title VARCHAR(255) NOT NULL,
          message TEXT NOT NULL,
          status VARCHAR(20) DEFAULT 'unread',
          created_at TIMESTAMP DEFAULT NOW(),
          read_at TIMESTAMP,
          actioned_at TIMESTAMP
      );
    `);

    // 2. Create Users
    console.log('👤 Creating users...');
    const passwordHash = await bcrypt.hash('password123', 10);

    // Admin
    await pool.query(`
      INSERT INTO users (name, email, password, role, status, email_verified)
      VALUES ('System Admin', 'admin@umuhinzihub.com', $1, 'admin', 'active', true)
      ON CONFLICT (email) DO NOTHING;
    `, [passwordHash]);

    // Farmer
    const farmerRes = await pool.query(`
      INSERT INTO users (name, email, password, role, status, email_verified)
      VALUES ('Test Farmer', 'farmer@example.com', $1, 'user', 'active', true)
      ON CONFLICT (email) DO UPDATE SET email=EXCLUDED.email RETURNING id;
    `, [passwordHash]);

    const farmerId = farmerRes.rows[0].id;

    // 3. Create Crop
    console.log('🌾 Creating sample crop...');
    await pool.query(`
      INSERT INTO crops (user_id, crop_name, variety, planting_date, expected_harvest, location, status)
      VALUES ($1, 'Maize', 'Hybrid 614', '2024-01-15', '2024-05-15', 'Musanze', 'growing');
    `, [farmerId]);

    console.log('✅ Database seeded successfully!');
    console.log('👉 Login with: farmer@example.com / password123');
    
  } catch (err) {
    console.error('❌ Error seeding database:', err);
  } finally {
    await pool.end();
  }
};

seed();
