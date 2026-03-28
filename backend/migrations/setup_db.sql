-- ============================================================
-- 🚜 UmuhinziHub Database Setup Script
-- ============================================================

-- 1. Enable UUID Extension (Required for ID generation)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 2. Create Tables (Matches your TypeScript Models)
-- ============================================================

-- Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255), -- Can be null for Google users
    role VARCHAR(50) DEFAULT 'user', -- 'admin' or 'user'
    google_id VARCHAR(255) UNIQUE,
    language_preference VARCHAR(10) DEFAULT 'en',
    reset_token VARCHAR(255),
    reset_token_expiry TIMESTAMP,
    email_verified BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'active', -- 'active', 'pending', 'denied'
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Crops Table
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
    status VARCHAR(50) DEFAULT 'planted', -- 'planted', 'growing', 'harvested', 'failed'
    last_notification_sent_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Notifications Table (User Alerts)
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Admin Notifications Table (System Alerts)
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

-- Email Verifications Table
CREATE TABLE IF NOT EXISTS email_verifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    verified_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    CONSTRAINT unique_user_verification UNIQUE (user_id)
);

-- Contact Messages Table (For contact form)
CREATE TABLE IF NOT EXISTS contact_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'unread',
    created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 3. Insert Valid Test Data
-- ============================================================

-- ⚠️ NOTE: The password hash below is for 'password123'
-- Generated using bcryptjs (10 rounds) which is what your backend uses.

-- 1. Insert Admin User
-- Login: admin@umuhinzihub.com / password123
INSERT INTO users (name, email, password, role, status, email_verified)
VALUES 
('System Administrator', 'admin@umuhinzihub.com', '$2b$10$0cShDC/cxXsKRRiQNLkBa.8NY3KGyXAskmIgtuSuRYLZMWc2.14aK', 'admin', 'active', true)
ON CONFLICT (email) DO NOTHING;

-- 2. Insert Regular Farmer
-- Login: farmer@example.com / password123
INSERT INTO users (name, email, password, role, status, email_verified)
VALUES 
('Test Farmer', 'farmer@example.com', '$2b$10$0cShDC/cxXsKRRiQNLkBa.8NY3KGyXAskmIgtuSuRYLZMWc2.14aK', 'user', 'active', true)
ON CONFLICT (email) DO NOTHING;

-- 3. Insert Specific User (Lydia)
-- Login: lydiakanyamibwa9@gmail.com / Kanyamibwa09#
INSERT INTO users (name, email, password, role, status, email_verified)
VALUES 
('Lydia Kanyamibwa', 'lydiakanyamibwa9@gmail.com', '$2b$10$P9sAoAV4kbYDsEpyk/wq6e3X/A2SECpQb4dobXK2FW.JljtJU2Rem', 'admin', 'active', true)
ON CONFLICT (email) DO NOTHING;

-- 4. Insert Sample Crop for the Farmer
INSERT INTO crops (user_id, crop_name, variety, planting_date, expected_harvest, location, status)
VALUES 
((SELECT id FROM users WHERE email = 'farmer@example.com'), 'Maize', 'Hybrid 614', '2024-01-15', '2024-05-15', 'Musanze District', 'growing');

-- 4. Insert Sample Notification
INSERT INTO notifications (user_id, title, message)
VALUES 
((SELECT id FROM users WHERE email = 'farmer@example.com'), 'Welcome to UmuhinziHub', 'Get started by adding your first crop!');
