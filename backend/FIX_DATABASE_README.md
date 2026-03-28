# Database Fix Instructions

## Problem
Your database has two issues:
1. **Invalid UUID values** - The crops table has `user_id` values like "admin-0" which are not valid UUIDs
2. **Missing enum value** - The `user_role` enum doesn't include "farmer"

## Solution

Run the fix script:

```bash
cd umuhinziHub-be
npx ts-node scripts/fix-database.ts
```

## What the script does:

1. ✅ Adds "farmer" to the `user_role` enum if missing
2. ✅ Finds all crops with invalid `user_id` values
3. ✅ Assigns those crops to a real admin user
4. ✅ Shows a summary of the database state

## Expected Output:

```
🔧 Starting database fixes...

1️⃣ Checking user_role enum...
✅ user_role enum fixed

2️⃣ Checking for invalid user_ids in crops table...
Found 5 crops with invalid user_ids:
  - Crop ID 1: "Maize" has user_id: "admin-0"
  - Crop ID 2: "Beans" has user_id: "admin-0"
  ...

3️⃣ Assigning invalid crops to admin user: admin@example.com
✅ Fixed 5 crops

4️⃣ Database Summary:
📊 Current State:
  Users: 10 total
    {
      "admin": 1,
      "user": 9
    }
  Crops: 20 total
    {
      "valid_uuids": 20,
      "invalid_uuids": 0
    }

✅ Database fixes completed successfully!
```

## After running the fix:

Restart your backend server:
```bash
npm run dev
```

Your admin dashboard should now work without errors! 🎉

## Alternative Manual Fix (if script doesn't work):

Connect to your PostgreSQL database and run:

```sql
-- 1. Add 'farmer' to enum
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'farmer';

-- 2. Get your admin user ID
SELECT id, email FROM users WHERE role = 'admin' LIMIT 1;

-- 3. Update invalid crops (replace YOUR_ADMIN_UUID with the ID from step 2)
UPDATE crops 
SET user_id = 'YOUR_ADMIN_UUID' 
WHERE user_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
```
