import pool from './src/config/database';

async function testQuery() {
  try {
    console.log('Testing database query...');
    const result = await pool.query('SELECT id, name, email, role, created_at FROM users');
    console.log('Query successful!');
    console.log('Row count:', result.rows.length);
    if (result.rows.length > 0) {
        console.log('First user:', result.rows[0]);
    }
  } catch (err) {
    console.error('Query failed:', err);
  } finally {
    // Close the pool to allow the script to exit
    await pool.end(); 
  }
}

testQuery();
