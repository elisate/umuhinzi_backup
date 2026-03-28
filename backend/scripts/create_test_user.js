const { Client } = require('pg');
const { v4: uuidv4 } = require('uuid');

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const id = uuidv4();
    const email = 'test@example.com';
    const password = 'password';
    const first_name = 'Test';
    const last_name = 'User';
    const preferred_language = 'en';
    const is_verified = false;
    await client.query(
      `INSERT INTO users (id, email, password, first_name, last_name, preferred_language, is_verified, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,now(),now()) ON CONFLICT (id) DO NOTHING`,
      [id, email, password, first_name, last_name, preferred_language, is_verified]
    );
    console.log('Inserted user with id:', id, 'email:', email);
    await client.end();
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
})();
