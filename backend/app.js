const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const morgan = require('morgan');

// Backend-local modules (so dependencies resolve from backend/node_modules)
const auth = require('./auth');
const users = require('./routes/users');
const products = require('./routes/products');
const advisory = require('./routes/advisory');
const mandi = require('./routes/mandi');
const uploads = require('./routes/uploads');
const search = require('./routes/search');

const app = express();

// If you deploy behind a proxy (Render/AWS/NGINX), enable this so req.ip and secure cookies work correctly.
app.set('trust proxy', 1);

app.use(helmet());
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// CORS
const allowedOrigins = (process.env.CORS_ORIGINS || process.env.APP_URL || 'http://localhost:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      // allow non-browser tools (Postman / curl) with no origin
      if (!origin) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
    credentials: true, // needed for refresh cookie
  })
);

if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Routes
app.get('/health', (_req, res) => res.json({ success: true, service: 'greentrace-backend' }));

// Versioned API (recommended). If you prefer /api/*, change these mounts.
app.use('/api/v1/auth', auth.router);
app.use('/api/v1/users', users.router);
app.use('/api/v1/products', products.router);
app.use('/api/v1/advisory', advisory.router);
app.use('/api/v1/mandi', mandi.router);
app.use('/api/v1/uploads', uploads.router);
app.use('/api/v1/search', search.router);

// 404
app.use((_req, res) => res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Route not found' }));

// Global error handler (keeps responses consistent)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[api error]', { path: req.originalUrl, method: req.method, message: err?.message });
  return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Something went wrong' });
});

module.exports = app;

