/**
 * Core middleware: error handler, logger, validation, rate limit, CORS, JWT auth, RBAC, sanitization (basic).
 */

const cors = require('cors');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const xss = require('xss');
const jwt = require('jsonwebtoken');
const { AppError, asyncHandler } = require('./validators');
const { getUserModel } = require('../models/User');

const User = getUserModel();

// Logger (minimal) - use morgan in app.js for HTTP logs
function requestLogger(req, _res, next) {
  // eslint-disable-next-line no-console
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
}

// CORS config
function corsMiddleware() {
  const allowedOrigins = (process.env.CORS_ORIGINS || process.env.APP_URL || '').split(',').map((s) => s.trim()).filter(Boolean);
  return cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.length === 0) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
  });
}

// Rate limiting
function rateLimiter({ windowMs = 15 * 60 * 1000, max = 100 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' },
  });
}

// JWT auth
function jwtAuth() {
  return asyncHandler(async (req, _res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    } catch {
      throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
    }
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
    req.user = { id: String(user._id), role: user.role };
    next();
  });
}

// RBAC
const requireRole = (...roles) =>
  (req, _res, next) => {
    if (!req.user) return next(new AppError('Unauthorized', 401, 'UNAUTHORIZED'));
    if (!roles.includes(req.user.role)) return next(new AppError('Forbidden', 403, 'FORBIDDEN'));
    return next();
  };

// Request sanitization (basic XSS clean on strings in body/query)
function sanitizeRequest(req, _res, next) {
  const clean = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;
    for (const k of Object.keys(obj)) {
      if (typeof obj[k] === 'string') obj[k] = xss(obj[k]);
      else if (typeof obj[k] === 'object') clean(obj[k]);
    }
  };
  clean(req.body);
  clean(req.query);
  next();
}

// Validation middleware factory: expects a validator function that throws AppError on failure.
const validate = (fn) =>
  (req, _res, next) => {
    try {
      fn(req);
      next();
    } catch (err) {
      next(err);
    }
  };

// Global error handler
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  // eslint-disable-next-line no-console
  console.error('[error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
}

module.exports = {
  requestLogger,
  corsMiddleware,
  rateLimiter,
  jwtAuth,
  requireRole,
  sanitizeRequest,
  validate,
  errorHandler,
  helmet, // export helmet to plug in at app level
};

