-- Migration: Add email verification system
-- Users will need to verify their email addresses
-- Email notifications will be tracked

-- Add email_verified column to users table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'users'
        AND column_name = 'email_verified'
    ) THEN
        ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT false;
        RAISE NOTICE 'Column email_verified added to users table';
    ELSE
        RAISE NOTICE 'Column email_verified already exists';
    END IF;
END $$;

-- Create email_verifications table
CREATE TABLE IF NOT EXISTS email_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    verified_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    CONSTRAINT unique_user_verification UNIQUE (user_id)
);

-- Create email_notifications table to track sent emails
CREATE TABLE IF NOT EXISTS email_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    email_type VARCHAR(50) NOT NULL, -- 'verification', 'notification', 'approval', 'denial'
    subject VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    sent_to VARCHAR(255) NOT NULL,
    sent_at TIMESTAMP DEFAULT NOW(),
    delivered BOOLEAN DEFAULT false,
    error_message TEXT
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_email_verifications_token ON email_verifications(token);
CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_email_notifications_user ON email_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_email_notifications_type ON email_notifications(email_type);

-- Set existing users as verified (for backward compatibility)
UPDATE users SET email_verified = true WHERE email_verified IS NULL;

COMMENT ON TABLE email_verifications IS 'Stores email verification tokens for new user registrations';
COMMENT ON TABLE email_notifications IS 'Tracks all emails sent by the system';
