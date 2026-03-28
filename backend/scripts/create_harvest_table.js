const { Client } = require('pg');

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    const sql = `CREATE TABLE IF NOT EXISTS harvests (
  id UUID PRIMARY KEY,
  crop_id UUID NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quantity DOUBLE PRECISION,
  harvest_date DATE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);`;
    await client.query(sql);
    const res = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name='harvests';");
    console.log(res.rows);
    await client.end();
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
})();
