// Run database migrations - Version 2
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://umuhinzihub_user:9Oy0vb1R0q9hg4zUOTQVMI0Hl9AsSaGn@dpg-d3rm8bs9c44c73ar0rog-a.oregon-postgres.render.com/umuhinzihub_db",
  ssl: {
    rejectUnauthorized: false
  }
});

async function runMigrations() {
  try {
    console.log('🚀 Starting database migrations...\n');
    
    // 1. Add status column
    console.log('📝 Adding status column to users table...');
    await pool.query(`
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
    `);
    console.log('✅ Status column added\n');
    
    // 2. Add approved_by column
    console.log('📝 Adding approved_by column...');
    await pool.query(`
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
    `);
    console.log('✅ approved_by column added\n');
    
    // 3. Add approved_at column
    console.log('📝 Adding approved_at column...');
    await pool.query(`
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
    `);
    console.log('✅ approved_at column added\n');
    
    // 4. Add denial_reason column
    console.log('📝 Adding denial_reason column...');
    await pool.query(`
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
    `);
    console.log('✅ denial_reason column added\n');
    
    // 5. Create admin_notifications table
    console.log('📝 Creating admin_notifications table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS admin_notifications (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          type VARCHAR(50) NOT NULL,
          title VARCHAR(255) NOT NULL,
          message TEXT NOT NULL,
          status VARCHAR(20) DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'actioned')),
          created_at TIMESTAMP DEFAULT NOW(),
          read_at TIMESTAMP,
          actioned_at TIMESTAMP
      );
    `);
    console.log('✅ admin_notifications table created\n');
    
    // 6. Create indexes
    console.log('📝 Creating indexes...');
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_admin_notifications_status ON admin_notifications(status);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_admin_notifications_type ON admin_notifications(type);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);`);
    console.log('✅ Indexes created\n');
    
    // 7. Set existing users to approved
    console.log('📝 Setting existing users to approved status...');
    const updateResult = await pool.query(`
      UPDATE users 
      SET status = 'approved' 
      WHERE status IS NULL OR status = 'pending';
    `);
    console.log(`✅ Updated ${updateResult.rowCount} users to 'approved' status\n`);
    
    // Verify
    console.log('🔍 Verifying migration...\n');
    const users = await pool.query(`SELECT id, name, email, status FROM users LIMIT 3;`);
    console.log('Sample users:');
    console.table(users.rows);
    
    const notifTable = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'admin_notifications'
      );
    `);
    console.log(`\nadmin_notifications table exists: ${notifTable.rows[0].exists}`);
    
    await pool.end();
    console.log('\n🎉 All migrations completed successfully!');
    console.log('\n✅ You can now:');
    console.log('  1. Restart your backend: npm run dev');
    console.log('  2. Login to admin dashboard');
    console.log('  3. View farmers page with approval system');
    
  } catch (error) {
    console.error('❌ Migration error:', error.message);
    console.error(error);
    await pool.end();
    process.exit(1);
  }
}

runMigrations();
