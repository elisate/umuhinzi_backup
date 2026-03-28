# User Approval System Setup

## Overview
New users who register must be approved by an admin before they can login. Admins receive notifications and can approve or deny user registrations from the Farmers Management page.

## Setup Steps

### 1. Run Database Migration
```bash
cd umuhinziHub-be
psql -U postgres -d umuhinzihub -f migrations/add_user_approval_system.sql
```

This adds:
- `status` column to users table (pending/approved/denied)
- `approved_by`, `approved_at`, `denial_reason` columns
- `admin_notifications` table for admin alerts
- Indexes for better performance

### 2. Restart Backend
```bash
npm run dev
```

### 3. Test the Flow

#### User Registration:
1. Go to http://localhost:5172/signup
2. Register a new user
3. User will see: "Registration successful! Your account is pending approval by an administrator."
4. User **cannot login yet** - will see "pending approval" message

#### Admin Approval:
1. Login as admin
2. Go to "Farmers" section in admin dashboard
3. Click "Pending Approval" tab
4. See list of users awaiting approval
5. Click "Approve" or "Deny" button
6. For denial, provide a reason

#### User Login After Approval:
1. User can now login with their credentials
2. If denied, they see: "Your account registration was denied"

## API Endpoints

### Get Users by Status
```
GET /api/admin/users?status=pending
GET /api/admin/users?status=approved
GET /api/admin/users?status=denied
GET /api/admin/users (all users)
```

### Approve User
```
POST /api/admin/users/:userId/approve
```

### Deny User
```
POST /api/admin/users/:userId/deny
Body: { "reason": "Reason for denial" }
```

### Get Admin Notifications
```
GET /api/admin/notifications?status=unread
GET /api/admin/notifications (all notifications)
```

## Features

### Backend
- ✅ User registration creates `pending` status by default
- ✅ Admin notification created when user registers
- ✅ Login blocked for pending/denied users
- ✅ Admin endpoints to approve/deny users
- ✅ Tracks who approved and when
- ✅ Records denial reason

### Frontend
- ✅ Registration shows pending approval message
- ✅ Login shows appropriate error for pending/denied users
- ✅ Admin dashboard shows pending users count
- ✅ Farmers page has status filter tabs
- ✅ Approve/Deny buttons for pending users
- ✅ Status badges (Pending/Approved/Denied)
- ✅ Denial reason dialog

## Database Schema Changes

### Users Table
```sql
ALTER TABLE users ADD COLUMN status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE users ADD COLUMN approved_by VARCHAR(255);
ALTER TABLE users ADD COLUMN approved_at TIMESTAMP;
ALTER TABLE users ADD COLUMN denial_reason TEXT;
```

### Admin Notifications Table
```sql
CREATE TABLE admin_notifications (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(id),
    type VARCHAR(50),
    title VARCHAR(255),
    message TEXT,
    status VARCHAR(20) DEFAULT 'unread',
    created_at TIMESTAMP DEFAULT NOW(),
    read_at TIMESTAMP,
    actioned_at TIMESTAMP
);
```

## Important Notes

1. **Existing Users**: The migration sets all existing users to 'approved' status automatically
2. **Admin Login**: Admin login (using ADMIN_EMAIL and ADMIN_PASSWORD) bypasses approval
3. **Google OAuth**: Users who signup via Google also get 'pending' status
4. **Notifications**: Admin gets a notification in the database for each new registration

## Troubleshooting

### Users can't login after registration
- Check user status in database: `SELECT id, email, status FROM users WHERE email = 'user@example.com';`
- Admin needs to approve the user first

### Admin can't see pending users
- Verify migration ran successfully
- Check backend logs for errors
- Ensure admin is logged in with correct credentials

### Registration not creating notification
- Check `admin_notifications` table: `SELECT * FROM admin_notifications ORDER BY created_at DESC;`
- Verify backend can insert into admin_notifications table

## Future Enhancements

- Email notifications to admins when new user registers
- Email to user when approved/denied
- Bulk approve/deny actions
- User registration form with more fields
- Auto-approve based on email domain
