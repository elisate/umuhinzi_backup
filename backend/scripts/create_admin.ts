import { Client } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const id = uuidv4();
    const email = 'admin@example.com';
    const password = 'adminpassword';
    const name = 'Admin User';
    const role = 'admin';
    const language_preference = 'en';
    
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    await client.query(
      `INSERT INTO users (id, email, password, name, role, language_preference, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, now(), now()) ON CONFLICT (email) DO NOTHING`,
      [id, email, hashedPassword, name, role, language_preference]
    );
    console.log('Inserted admin user with email:', email);
    await client.end();
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
})();
