import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import session from 'express-session'; // ✅ Add this import
import 'dotenv/config';
import http from 'http';
import pool from './config/database';

import path from 'path';
import YAML from 'yamljs';
import swaggerUi from 'swagger-ui-express';

import authRoutes from './routes/authRoutes';
import notificationRoutes from './routes/notificationRoutes';
import cropRoutes from './routes/cropRoutes';
import profileRoutes from './routes/profileRoutes';
import cropAdminRoutes from "./routes/cropAdminRoutes";
import adminUserRoutes from './routes/adminUserRoutes';
import testRoutes from './routes/testRoutes';
import aiRoutes from './routes/aiRoutes';
import weatherRoutes from './routes/weatherRoutes';
import contactMessageRoutes from './routes/contactMessageRoutes';
import analyticsRoutes from './routes/analyticsRoutes';

// Import cron jobs
import { startCropNotificationCron } from './jobs/cronJobs';
import { scheduleWeatherChecks } from './services/weatherNotificationService';

const app = express();

const PORT = process.env.PORT || 4000;

// ✅ IMPORTANT: Helmet should allow certain headers for OAuth
app.use(helmet({
  contentSecurityPolicy: false, // Disable CSP for OAuth redirects
  crossOriginEmbedderPolicy: false,
}));

// ✅ CORS must be configured BEFORE routes
app.use(cors({
  origin: '*',
  credentials: true, // This is correct - needed for OAuth
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: '*',
}));

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ✅ Session middleware - MUST come BEFORE passport and routes
// This is needed for Google OAuth flow
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'keyboard_cat_secret_change_this',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production', // true in production (HTTPS)
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    },
  })
);

// Health check
app.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
  });
});

app.get('/', (_req, res) => res.send('UmuhinziHub Backend Running'));

// Routes - Register all specific routes BEFORE the catch-all
app.use('/api/auth', authRoutes); // ✅ Auth routes include Passport initialization
app.use('/api/notifications', notificationRoutes);
app.use('/api/crops', cropRoutes);
app.use('/api/profiles', profileRoutes);
app.use("/api/admin/crops", cropAdminRoutes);
app.use('/api/admin', adminUserRoutes); // Admin user management routes
app.use('/api/ai', aiRoutes);
app.use('/api/test', testRoutes);
app.use('/api', weatherRoutes); // ✅ MOVED HERE - AFTER app is created
app.use('/api/contact-messages', contactMessageRoutes);
app.use('/api/admin/analytics', analyticsRoutes);

console.log('✅ AI Routes registered at /api/ai');
console.log('✅ Weather Routes registered at /api/weather');
console.log('✅ Analytics Routes registered at /api/admin/analytics');

// Swagger docs
const swaggerDocument = YAML.load(path.join(__dirname, '../docs/openapi.yaml'));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Error handling middleware BEFORE catch-all
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Error:', err);
  return res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// Catch-all 404 handler - MUST BE LAST
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

let server: http.Server | null = null;

const startServer = async () => {
  try {
    // Retry logic for database connection (Render DBs sleep and take time to wake up)
    let retries = 5;
    while (retries > 0) {
      try {
        await pool.query('SELECT NOW()');
        console.log('✅ Database connected');
        break;
      } catch (err) {
        console.log(`⏳ Database connection failed. Retrying in 5 seconds... (${retries} attempts left)`);
        retries--;
        if (retries === 0) throw err;
        await new Promise(res => setTimeout(res, 5000));
      }
    }

    // Start cron jobs
    startCropNotificationCron();
    console.log('✅ Cron jobs started');

    // Start weather notification service
    scheduleWeatherChecks();
    console.log('✅ Weather notification service started');

    server = http.createServer(app);

    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use. Please use a different port.`);
        process.exit(1);
      } else {
        console.error('❌ Server error:', err);
        process.exit(1);
      }
    });

    server.listen(PORT, () => {
      console.log(`🚀 Server is running on http://localhost:${PORT}`);
      console.log(`📡 Network URL: http://192.168.1.156:${PORT}`);
      console.log(`📚 API Docs: http://localhost:${PORT}/api-docs`);
      console.log(`🔐 Google OAuth: http://localhost:${PORT}/api/auth/google`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🎯 Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:5172'}`);
    });
  } catch (error) {
    console.error('❌ Unable to connect to the database:', error);
    process.exit(1);
  }
};

const gracefulShutdown = async (signal: string) => {
  console.log(`${signal} received, shutting down gracefully...`);
  try {
    if (server) {
      server.close(() => console.log('HTTP server closed'));
    }
    await pool.end();
    console.log('Database connection closed');
    process.exit(0);
  } catch (err) {
    console.error('Error during graceful shutdown', err);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

startServer();

export default app;