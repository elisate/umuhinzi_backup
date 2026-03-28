const jwt = require('jsonwebtoken');
const { Client } = require('pg');

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const idArg = process.argv[2];
    let userId = idArg;
    if (!userId) {
      const res = await client.query("SELECT id, email FROM users LIMIT 1");
      if (res.rows.length === 0) {
        console.error('No users found in database; create one first or pass a user id as argument');
        process.exit(2);
      }
      userId = res.rows[0].id;
      console.log('Using first user from DB with id:', userId, 'email:', res.rows[0].email);
    }

    const token = jwt.sign({ id: userId }, process.env.JWT_SECRET || 'secret', { expiresIn: process.env.JWT_EXPIRE || '7d' });
    console.log('\nTOKEN:');
    console.log(token);
    await client.end();
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
})();
