import pool from './config/database';

async function testConnection() {
  try {
    console.log('Testing database connection...');
    await pool.query('SELECT NOW()');
    console.log('Test query executed successfully');
    await pool.end();
  } catch (error) {
    console.error('Test failed:', error);
    process.exit(1);
  }
}

testConnection();
