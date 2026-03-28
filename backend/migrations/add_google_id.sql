-- Migration: Add google_id column to users table for Google OAuth support
-- Run this if you haven't already

-- Add google_id column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'users' 
        AND column_name = 'google_id'
    ) THEN
        ALTER TABLE users ADD COLUMN google_id VARCHAR(255) UNIQUE;
        RAISE NOTICE 'Column google_id added to users table';
    ELSE
        RAISE NOTICE 'Column google_id already exists';
    END IF;
END $$;

-- Make password optional for Google OAuth users
ALTER TABLE users ALTER COLUMN password DROP NOT NULL;

-- Verify the change
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'users' 
AND column_name IN ('google_id', 'password');
