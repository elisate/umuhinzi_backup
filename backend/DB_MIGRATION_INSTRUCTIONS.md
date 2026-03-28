# Database Migration Required

To fix the "Failed to load farmers data" error on the admin dashboard, a database migration is required. The `users` table is missing the `approved_by` and `approved_at` columns.

I have created a migration file to add these columns: `migrations/add_approval_columns.sql`.

**To apply the migration, please run the following command from the `be/umuhinziHub-be` directory:**

```bash
psql $DATABASE_URL -f migrations/add_approval_columns.sql
```

**Note:** You need to have `psql` installed and the `DATABASE_URL` environment variable set.

After running the migration, the farmers page on the admin dashboard should work correctly.

I have already restored the backend code to use these columns.
