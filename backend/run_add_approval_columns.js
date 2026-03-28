const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }, // Force SSL for this script
});

async function runMigration() {
  try {
    const sqlPath = path.join(__dirname, 'migrations', 'add_approval_columns.sql');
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
