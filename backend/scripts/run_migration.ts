import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function runMigration() {
  try {
    const sqlPath = path.join(__dirname, '../migrations', 'add_approval_columns.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    
    console.log('Running migration to add approval columns...');
    await pool.query(sql);
    console.log('✅ Migration successful: approval columns added.');
  } catch (err) {
    console.error('❌ Migration failed:', err);
  } finally {
    await pool.end();
  }
}

runMigration();
