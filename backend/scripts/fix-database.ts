import pool from '../src/config/database';

async function fixDatabase() {
  try {
    console.log('Starting database fixes...\n');

    // 1. Check and fix user_role enum
    console.log(' Checking user_role enum...');
    try {
      await pool.query(`
        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM pg_enum 
                WHERE enumlabel = 'farmer' 
                AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'user_role')
            ) THEN
                ALTER TYPE user_role ADD VALUE 'farmer';
                RAISE NOTICE 'Added farmer to user_role enum';
            ELSE
                RAISE NOTICE 'farmer already exists in user_role enum';
            END IF;
        END$$;
      `);
      console.log('✅ user_role enum fixed\n');
    } catch (error) {
      console.log('⚠️  user_role enum might already be correct\n');
    }

    // 2. Find invalid user_ids in crops
    console.log('2️⃣ Checking for invalid user_ids in crops table...');
    const invalidCrops = await pool.query(`
      SELECT id, user_id::text, crop_name 
      FROM crops 
      WHERE user_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      LIMIT 10
    `);

    if (invalidCrops.rows.length > 0) {
      console.log(`Found ${invalidCrops.rows.length} crops with invalid user_ids:`);
      invalidCrops.rows.forEach(crop => {
        console.log(`  - Crop ID ${crop.id}: "${crop.crop_name}" has user_id: "${crop.user_id}"`);
      });

      // Get a real admin user
      const adminUser = await pool.query(`
        SELECT id, name, email FROM users WHERE role = 'admin' LIMIT 1
      `);

      if (adminUser.rows.length === 0) {
        console.log('\n❌ No admin user found! Please create an admin user first.');
        process.exit(1);
      }

      const adminId = adminUser.rows[0].id;
      console.log(`\n3️⃣ Assigning invalid crops to admin user: ${adminUser.rows[0].email}`);

      // Update invalid crops
      const updateResult = await pool.query(`
        UPDATE crops 
        SET user_id = $1 
        WHERE user_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        RETURNING id
      `, [adminId]);

      console.log(`✅ Fixed ${updateResult.rows.length} crops\n`);
    } else {
      console.log('✅ No invalid user_ids found\n');
    }

    // 4. Summary
    console.log('4️⃣ Database Summary:');
    const summary = await pool.query(`
      SELECT 
        'Users' as table_name,
        COUNT(*) as total_count,
        json_build_object(
          'admin', COUNT(CASE WHEN role = 'admin' THEN 1 END),
          'user', COUNT(CASE WHEN role = 'user' THEN 1 END)
        ) as breakdown
      FROM users
      UNION ALL
      SELECT 
        'Crops' as table_name,
        COUNT(*) as total_count,
        json_build_object(
          'valid_uuids', COUNT(CASE WHEN user_id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN 1 END),
          'invalid_uuids', COUNT(CASE WHEN user_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN 1 END)
        ) as breakdown
      FROM crops
    `);

    console.log('\n📊 Current State:');
    summary.rows.forEach(row => {
      console.log(`  ${row.table_name}: ${row.total_count} total`);
      console.log(`    ${JSON.stringify(row.breakdown, null, 2)}`);
    });

    console.log('\n✅ Database fixes completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error fixing database:', error);
    process.exit(1);
  }
}

fixDatabase();
