
const pool = require('../dist/config/database').default;

const alterTable = async () => {
  console.log('Altering "users" table to add "language_preference" column...');
  try {
    await pool.query(`
      ALTER TABLE users
      ADD COLUMN language_preference VARCHAR(2) DEFAULT 'en'
    `);
    console.log('✅ Table "users" altered successfully.');
  } catch (error) {
    console.error('❌ Error altering table:', error);
  } finally {
    pool.end();
  }
};

alterTable();
