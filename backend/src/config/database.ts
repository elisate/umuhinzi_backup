import { Pool } from 'pg';
import 'dotenv/config';

const isLocal = process.env.DATABASE_URL?.includes('localhost') || process.env.DATABASE_URL?.includes('127.0.0.1');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocal ? undefined : {
    rejectUnauthorized: false
  },
  connectionTimeoutMillis: 20000, // Wait 20 seconds for connection
  idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
  max: 20 // Max connections
});

// Handle unexpected errors on idle clients
pool.on('error', (err, _client) => {
  console.error('❌ Unexpected error on idle database client', err);
  // Don't exit process
});

pool.on('connect', () => {
  console.log('✅ Database connected successfully');
});

export default pool;