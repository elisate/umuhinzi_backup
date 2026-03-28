-- Fix Database Issues
-- Run this in your PostgreSQL database

-- 1. Fix the user_role enum to include 'farmer'
-- First check what values exist
DO $$
BEGIN
    -- Add 'farmer' to the enum if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum 
        WHERE enumlabel = 'farmer' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'user_role')
    ) THEN
        ALTER TYPE user_role ADD VALUE 'farmer';
    END IF;
END$$;

-- 2. Find and fix invalid user_id values in crops table
-- First, let's see what invalid values exist
SELECT DISTINCT user_id FROM crops WHERE user_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- Option A: Delete crops with invalid user_ids (if they're test data)
-- DELETE FROM crops WHERE user_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- Option B: Assign invalid crops to a real admin user
-- First, get a real admin user ID:
-- SELECT id FROM users WHERE role = 'admin' LIMIT 1;

-- Then update the crops (replace 'YOUR_ADMIN_UUID' with the actual UUID from above query):
-- UPDATE crops 
-- SET user_id = 'YOUR_ADMIN_UUID' 
-- WHERE user_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- 3. Check current state
SELECT 
    'Users' as table_name,
    COUNT(*) as total_count,
    COUNT(CASE WHEN role = 'admin' THEN 1 END) as admin_count,
    COUNT(CASE WHEN role = 'user' THEN 1 END) as user_count
FROM users
UNION ALL
SELECT 
    'Crops' as table_name,
    COUNT(*) as total_count,
    COUNT(CASE WHEN user_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN 1 END) as valid_uuid_count,
    COUNT(CASE WHEN user_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN 1 END) as invalid_uuid_count
FROM crops;
