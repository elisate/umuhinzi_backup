-- Migration: Add user approval system
-- Users will have a status field (pending, approved, denied)
-- Admins can approve or deny user registrations

-- Add status column to users table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'users' 
        AND column_name = 'status'
    ) THEN
        ALTER TABLE users ADD COLUMN status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied'));
        RAISE NOTICE 'Column status added to users table';
    ELSE
        RAISE NOTICE 'Column status already exists';
    END IF;
END $$;

-- Set existing users to 'approved' status
UPDATE users SET status = 'approved' WHERE status IS NULL;

-- Add approved_by column to track which admin approved the user
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'users' 
        AND column_name = 'approved_by'
    ) THEN
        ALTER TABLE users ADD COLUMN approved_by VARCHAR(255);
        RAISE NOTICE 'Column approved_by added to users table';
    ELSE
        RAISE NOTICE 'Column approved_by already exists';
    END IF;
END $$;

-- Add approved_at column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'users' 
        AND column_name = 'approved_at'
    ) THEN
        ALTER TABLE users ADD COLUMN approved_at TIMESTAMP;
        RAISE NOTICE 'Column approved_at added to users table';
    ELSE
        RAISE NOTICE 'Column approved_at already exists';
    END IF;
END $$;

-- Add denial_reason column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'users' 
        AND column_name = 'denial_reason'
    ) THEN
        ALTER TABLE users ADD COLUMN denial_reason TEXT;
        RAISE NOTICE 'Column denial_reason added to users table';
    ELSE
        RAISE NOTICE 'Column denial_reason already exists';
    END IF;
END $$;

-- Create admin_notifications table for user registration requests
CREATE TABLE IF NOT EXISTS admin_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'user_registration', 'user_update', etc.
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'actioned')),
    created_at TIMESTAMP DEFAULT NOW(),
    read_at TIMESTAMP,
    actioned_at TIMESTAMP
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_admin_notifications_status ON admin_notifications(status);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_type ON admin_notifications(type);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

-- Verify changes
SELECT column_name, data_type, column_default 
FROM information_schema.columns 
WHERE table_name = 'users' 
AND column_name IN ('status', 'approved_by', 'approved_at', 'denial_reason')
ORDER BY column_name;
