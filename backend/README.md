# UmuhinziHub Backend

A Node.js/Express/TypeScript backend API for the **UmuhinziHub** agricultural management system.

## 🌱 Overview
UmuhinziHub empowers smallholder farmers by providing digital tools for managing their crops, accounts, and notifications efficiently.

## 🚀 Features
- **User Management**: Register, login, and manage profiles.
- **Crop Management**: Add, edit, and track crops and harvests.
- **Notifications API**: Send and receive notifications.
- **Authentication**: JWT-based auth with secure middleware.
- **Database**: PostgreSQL with Sequelize ORM and direct pg connections.
- **Security**: Helmet, CORS, and environment-based configuration.
- **Logging**: Morgan for structured logs.
- **TypeScript Support**: Fully typed codebase for reliability.

---

## 🧰 Tech Stack
- Node.js + Express.js  
- TypeScript  
- PostgreSQL  
- Sequelize ORM  
- JWT + bcryptjs  
- Helmet + Morgan + CORS  

---

## ⚙️ Setup Instructions

### 1. Prerequisites
- Node.js (v16 or higher)
- PostgreSQL running locally
- npm or yarn

### 2. Installation
```bash
git clone <repo-url>
cd umuhinziHub/backend
npm install

```

## Email Notifications

Automatic weekly crop update emails are sent to each registered user using the SMTP details you configure. To enable email delivery, add these variables to your `.env` file (in the project root):

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASS=your-smtp-password
SMTP_FROM="UmuhinziHub <no-reply@umuhinzihub.com>"
```

- **SMTP_HOST/PORT/USER/PASS**: Provided by your mail provider (Gmail, SendGrid, etc.)
- **SMTP_FROM**: Optional display name and sender address

Emails are sent once a week, every 7 days after planting, with crop progress, advice, and things to watch out for, using both real (AI-generated) and fallback messages.

If no SMTP is configured, only in-app notifications will be generated.

### Development (Default: Ethereal Test Email)
If you don't provide any SMTP environment variables, email is delivered to a free, developer-only inbox using [Ethereal Email](https://ethereal.email/). After triggering an email (e.g., through crop test endpoint or cron), check your console for a URL (such as `Ethereal Preview: https://ethereal.email/message/xyz...`). Click this link to see your test email in your browser—no real emails are sent or required!

### Production (Recommended: Real SMTP)
To send emails to real users, add these to your `.env`:

```
SMTP_HOST=...
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM="UmuhinziHub <no-reply@umuhinzihub.com>"
```

If SMTP is not set, Ethereal is used ONLY for development/testing—never for users.