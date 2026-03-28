-- Fix missing unique constraint on email_verifications table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE table_name = 'email_verifications'
        AND constraint_name = 'unique_user_verification'
    ) THEN
        -- Check if there are duplicates before adding constraint
        -- If duplicates exist, keep the latest one and delete others
        DELETE FROM email_verifications a USING email_verifications b
        WHERE a.user_id = b.user_id 
        AND a.created_at < b.created_at;

        ALTER TABLE email_verifications 
        ADD CONSTRAINT unique_user_verification UNIQUE (user_id);
        
        RAISE NOTICE 'Added unique_user_verification constraint';
    ELSE
        RAISE NOTICE 'Constraint unique_user_verification already exists';
    END IF;
END $$;
