const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://umuhinzihub_user:9Oy0vb1R0q9hg4zUOTQVMI0Hl9AsSaGn@dpg-d3rm8bs9c44c73ar0rog-a.oregon-postgres.render.com/umuhinzihub_db",
  ssl: {
    rejectUnauthorized: false,
  },
});

async function runFix() {
  try {
    console.log("🚀 Running fix migration...");
    const sqlPath = path.join(
      __dirname,
      "migrations",
      "fix_email_verification_constraint.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    await pool.query(sql);

    console.log("✅ Fix applied successfully!");
  } catch (error) {
    console.error("❌ Error running fix:", error);
  } finally {
    await pool.end();
  }
}

runFix();
