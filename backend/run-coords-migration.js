const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function runMigration() {
  try {
    const sqlPath = path.join(__dirname, 'migrations', 'add_crop_coordinates.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    
    console.log('Running migration for crop coordinates...');
    await pool.query(sql);
    console.log('✅ Migration successful: latitude/longitude columns added.');
  } catch (err) {
    console.error('❌ Migration failed:', err);
  } finally {
    await pool.end();
  }
}

runMigration();
