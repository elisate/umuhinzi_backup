const { Client } = require('pg');

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    await client.query('DROP TABLE IF EXISTS harvests CASCADE;');
    console.log('Dropped harvests table (if it existed).');
    await client.end();
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
})();
