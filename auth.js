/**
 * GreenTrace - JWT Auth System (Express + MongoDB)
 * ------------------------------------------------
 * What this file provides (production-ready building blocks):
 * - Registration (farmer/expert/consumer)
 * - Login (email/password)
 * - Access + Refresh tokens (rotation) WITHOUT Redis (stored in MongoDB)
 * - JWT auth middleware + RBAC
 * - Email verification (token stored hashed in MongoDB)
 * - Password reset (token stored hashed in MongoDB)
 * - Security: rate limiting, CORS guidance, safe cookies, CSRF notes
 *
 * IMPORTANT:
 * - This file assumes you have an existing Express app and a MongoDB connection (mongoose.connect) elsewhere.
 * - You can mount this router like: app.use('/api/v1/auth', require('./auth').router)
 *
 * Install deps:
 *   npm i express mongoose jsonwebtoken bcryptjs cookie-parser cors express-rate-limit helmet validator nodemailer
 *
 * Optional deps (recommended in prod):
 *   npm i hpp mongo-sanitize xss-clean compression
 *
 * If you want Cloudinary avatars later, do it in a profile route (not auth) and store URL in user.profile.avatar.
 */

const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const validator = require('validator');
const nodemailer = require('nodemailer');

// If you store refresh token in cookies, you should parse cookies in your app:
// app.use(require('cookie-parser')());

const router = express.Router();

/**
 * -------------------------
 * Config helpers
 * -------------------------
 */

function getEnv(name, { required = true, fallback } = {}) {
  const v = process.env[name] ?? fallback;
  if (required && (v === undefined || v === null || String(v).trim() === '')) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

const ENV = process.env.NODE_ENV || 'development';
const IS_PROD = ENV === 'production';

const JWT_ACCESS_SECRET = getEnv('JWT_ACCESS_SECRET');
const JWT_REFRESH_SECRET = getEnv('JWT_REFRESH_SECRET');
const JWT_ACCESS_EXPIRES_IN = getEnv('JWT_ACCESS_EXPIRES_IN', { fallback: '15m', required: false });
const JWT_REFRESH_EXPIRES_IN = getEnv('JWT_REFRESH_EXPIRES_IN', { fallback: '7d', required: false });

const APP_URL = getEnv('APP_URL', { fallback: 'http://localhost:3000', required: false });
const API_URL = getEnv('API_URL', { fallback: 'http://localhost:5000', required: false });

const COOKIE_NAME = getEnv('REFRESH_COOKIE_NAME', { fallback: 'gt_refresh', required: false });

const BCRYPT_ROUNDS = Number(getEnv('BCRYPT_ROUNDS', { fallback: '12', required: false }));
const VERIFY_EMAIL_TOKEN_TTL_MIN = Number(getEnv('VERIFY_EMAIL_TOKEN_TTL_MIN', { fallback: '60', required: false })); // 1 hour
const RESET_PASSWORD_TOKEN_TTL_MIN = Number(getEnv('RESET_PASSWORD_TOKEN_TTL_MIN', { fallback: '15', required: false })); // 15 mins

/**
 * Cookie settings:
 * - In production, set secure=true and use HTTPS.
 * - SameSite:
 *   - "lax" is usually safe for same-site SPA + API on same domain/subdomain.
 *   - If your frontend and API are on different domains and you need cookies, you may need SameSite="none" + secure=true.
 */
function refreshCookieOptions() {
  const sameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase(); // lax | strict | none
  return {
    httpOnly: true,
    secure: IS_PROD || String(process.env.COOKIE_SECURE || '').toLowerCase() === 'true',
    sameSite,
    path: '/api/v1/auth', // only send cookie to auth endpoints
    // domain: set if needed, e.g. ".greentrace.com"
  };
}

/**
 * -------------------------
 * Error handling primitives
 * -------------------------
 */

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function sendError(res, err) {
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && IS_PROD ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
}

/**
 * -------------------------
 * Models (self-contained for this phase)
 * -------------------------
 * In a real project, move these to `backend/models/*.js`.
 */

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true, minlength: 8, select: false },
    role: {
      type: String,
      enum: ['farmer', 'expert', 'consumer', 'admin'],
      required: true,
      default: 'consumer',
      index: true,
    },
    profile: {
      firstName: { type: String, required: true, trim: true, maxlength: 50 },
      lastName: { type: String, required: true, trim: true, maxlength: 50 },
      phone: { type: String, trim: true, index: true },
      avatar: { type: String, default: null },
      verified: { type: Boolean, default: false, index: true },
    },
    emailVerification: {
      tokenHash: { type: String, default: null, select: false },
      expiresAt: { type: Date, default: null },
    },
    passwordReset: {
      tokenHash: { type: String, default: null, select: false },
      expiresAt: { type: Date, default: null },
      requestedAt: { type: Date, default: null },
    },
    isActive: { type: Boolean, default: true, index: true },
    lastLogin: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.pre('save', async function preSaveHash(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, BCRYPT_ROUNDS);
  next();
});

userSchema.methods.comparePassword = async function comparePassword(candidate) {
  // password is select:false, so ensure you fetched it with +password
  return bcrypt.compare(candidate, this.password);
};

userSchema.index({ email: 1 }, { unique: true });

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, select: false, index: true },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null },
    replacedByTokenHash: { type: String, default: null },
    createdByIp: { type: String, default: null },
    revokedByIp: { type: String, default: null },
    userAgent: { type: String, default: null },
  },
  { timestamps: true }
);

refreshTokenSchema.index({ userId: 1, expiresAt: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL cleanup

// Avoid OverwriteModelError in dev/hot-reload
const User = mongoose.models.User || mongoose.model('User', userSchema);
const RefreshToken = mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);

/**
 * -------------------------
 * Token helpers
 * -------------------------
 */

function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role },
    JWT_ACCESS_SECRET,
    { expiresIn: JWT_ACCESS_EXPIRES_IN }
  );
}

function signRefreshJwt(user) {
  // This is NOT the refresh token we store; it’s an extra layer to bind format/expiry to JWT secret.
  // We still store a random token (opaque) hashed in MongoDB for revocation/rotation.
  return jwt.sign(
    { sub: String(user._id), type: 'refresh' },
    JWT_REFRESH_SECRET,
    { expiresIn: JWT_REFRESH_EXPIRES_IN }
  );
}

function parseExpiresInToMs(expiresIn) {
  // supports "7d", "15m", "3600" (seconds)
  if (typeof expiresIn === 'number') return expiresIn * 1000;
  if (/^\d+$/.test(String(expiresIn))) return Number(expiresIn) * 1000;
  const m = String(expiresIn).match(/^(\d+)(s|m|h|d)$/);
  if (!m) return 7 * 24 * 60 * 60 * 1000;
  const n = Number(m[1]);
  const unit = m[2];
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return n * mult;
}

function sha256(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function randomToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('hex');
}

function getClientIp(req) {
  // If behind proxy/load balancer, configure: app.set('trust proxy', 1)
  return (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() || req.ip;
}

async function issueRefreshToken({ user, req }) {
  const opaque = randomToken(48);
  const refreshJwt = signRefreshJwt(user);
  // Store a combined token that includes both an opaque random part and a JWT part.
  // Client sends it back via cookie; server verifies JWT + checks opaque hash in DB.
  const token = `${opaque}.${refreshJwt}`;
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + parseExpiresInToMs(JWT_REFRESH_EXPIRES_IN));

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    expiresAt,
    createdByIp: getClientIp(req),
    userAgent: req.headers['user-agent'] || null,
  });

  return { token, tokenHash, expiresAt };
}

async function rotateRefreshToken({ token, req }) {
  const tokenHash = sha256(token);

  const stored = await RefreshToken.findOne({ tokenHash }).select('+tokenHash');
  if (!stored) throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
  if (stored.revokedAt) throw new AppError('Refresh token revoked', 401, 'REFRESH_TOKEN_REVOKED');
  if (stored.expiresAt.getTime() <= Date.now()) throw new AppError('Refresh token expired', 401, 'REFRESH_TOKEN_EXPIRED');

  // Verify JWT part
  const parts = token.split('.');
  if (parts.length < 2) throw new AppError('Malformed refresh token', 401, 'MALFORMED_REFRESH_TOKEN');
  const refreshJwt = parts.slice(1).join('.');

  let decoded;
  try {
    decoded = jwt.verify(refreshJwt, JWT_REFRESH_SECRET);
  } catch {
    throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (decoded?.type !== 'refresh') throw new AppError('Invalid refresh token type', 401, 'INVALID_REFRESH_TOKEN');

  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) throw new AppError('User not found or inactive', 401, 'USER_INACTIVE');

  // Rotate: revoke old token, issue new one
  const { token: newToken, tokenHash: newHash, expiresAt } = await issueRefreshToken({ user, req });

  stored.revokedAt = new Date();
  stored.revokedByIp = getClientIp(req);
  stored.replacedByTokenHash = newHash;
  await stored.save();

  return { user, newToken, expiresAt };
}

/**
 * -------------------------
 * Email helpers (Nodemailer)
 * -------------------------
 */

function getMailer() {
  // Works with Gmail App Passwords / SMTP providers like SendGrid, Mailgun, etc.
  const host = getEnv('SMTP_HOST', { required: false });
  const port = Number(getEnv('SMTP_PORT', { fallback: '587', required: false }));
  const user = getEnv('SMTP_USER', { required: false });
  const pass = getEnv('SMTP_PASS', { required: false });

  if (!host || !user || !pass) {
    // In dev, allow running without SMTP (endpoints still work but won't send email).
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

async function sendEmail({ to, subject, html, text }) {
  const from = getEnv('EMAIL_FROM', { fallback: 'GreenTrace <no-reply@greentrace.com>', required: false });
  const mailer = getMailer();
  if (!mailer) {
    // Dev fallback: log to console so you can copy token URLs.
    // eslint-disable-next-line no-console
    console.log('[DEV EMAIL]', { to, subject, text, html });
    return;
  }
  await mailer.sendMail({ from, to, subject, text, html });
}

function buildVerifyEmailUrl(token) {
  // Your frontend should have a page that calls /verify-email with this token
  return `${APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
}

function buildResetPasswordUrl(token) {
  return `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
}

/**
 * -------------------------
 * Security middlewares (route-level)
 * -------------------------
 * Note: For full security, also apply Helmet globally in your main app:
 *   app.use(require('helmet')());
 */

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20, // per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' },
});

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many reset requests. Try again later.' },
});

/**
 * -------------------------
 * Auth middlewares
 * -------------------------
 */

const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError('Missing or invalid Authorization header', 401, 'UNAUTHORIZED');

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_ACCESS_SECRET);
  } catch {
    throw new AppError('Invalid or expired token', 401, 'UNAUTHORIZED');
  }

  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) throw new AppError('User not found or inactive', 401, 'UNAUTHORIZED');

  req.user = { id: String(user._id), role: user.role };
  next();
});

const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new AppError('Unauthorized', 401, 'UNAUTHORIZED'));
  if (!roles.includes(req.user.role)) return next(new AppError('Forbidden', 403, 'FORBIDDEN'));
  next();
};

/**
 * -------------------------
 * Routes
 * -------------------------
 */

// Health check for auth module
router.get('/health', (_req, res) => res.json({ success: true, service: 'auth', env: ENV }));

/**
 * POST /register
 * Body: { email, password, role, firstName, lastName, phone? }
 */
router.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password, role, firstName, lastName, phone } = req.body || {};

    if (!email || !validator.isEmail(String(email))) throw new AppError('Valid email is required', 400, 'VALIDATION_ERROR');
    if (!password || String(password).length < 8) throw new AppError('Password must be at least 8 characters', 400, 'VALIDATION_ERROR');
    if (!firstName || !lastName) throw new AppError('First name and last name are required', 400, 'VALIDATION_ERROR');

    const normalizedEmail = String(email).toLowerCase().trim();
    const userRole = role || 'consumer';
    if (!['farmer', 'expert', 'consumer'].includes(userRole)) {
      throw new AppError('Invalid role. Allowed: farmer, expert, consumer', 400, 'VALIDATION_ERROR');
    }

    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) throw new AppError('Email already in use', 409, 'EMAIL_IN_USE');

    // Email verification token (store hashed)
    const rawVerifyToken = randomToken(32);
    const verifyHash = sha256(rawVerifyToken);
    const verifyExpiresAt = new Date(Date.now() + VERIFY_EMAIL_TOKEN_TTL_MIN * 60 * 1000);

    const user = await User.create({
      email: normalizedEmail,
      password,
      role: userRole,
      profile: { firstName: String(firstName).trim(), lastName: String(lastName).trim(), phone: phone ? String(phone).trim() : undefined },
      emailVerification: { tokenHash: verifyHash, expiresAt: verifyExpiresAt },
    });

    // Send verification email
    const verifyUrl = buildVerifyEmailUrl(rawVerifyToken);
    await sendEmail({
      to: user.email,
      subject: 'Verify your GreenTrace account',
      text: `Verify your email using this link: ${verifyUrl}`,
      html: `<p>Welcome to GreenTrace.</p><p>Please verify your email:</p><p><a href="${verifyUrl}">Verify Email</a></p>`,
    });

    return res.status(201).json({
      success: true,
      message: 'Registered successfully. Please verify your email.',
      data: { id: String(user._id), email: user.email, role: user.role },
      // Dev convenience (remove in prod if you want):
      ...(IS_PROD ? {} : { dev: { verifyUrl } }),
    });
  })
);

/**
 * POST /verify-email
 * Body: { token }
 */
router.post(
  '/verify-email',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { token } = req.body || {};
    if (!token) throw new AppError('Token is required', 400, 'VALIDATION_ERROR');

    const tokenHash = sha256(String(token));
    const user = await User.findOne({ 'emailVerification.tokenHash': tokenHash }).select('+emailVerification.tokenHash');
    if (!user) throw new AppError('Invalid token', 400, 'INVALID_TOKEN');

    if (!user.emailVerification?.expiresAt || user.emailVerification.expiresAt.getTime() <= Date.now()) {
      throw new AppError('Token expired', 400, 'TOKEN_EXPIRED');
    }

    user.profile.verified = true;
    user.emailVerification.tokenHash = null;
    user.emailVerification.expiresAt = null;
    await user.save();

    return res.json({ success: true, message: 'Email verified successfully' });
  })
);

/**
 * POST /resend-verification
 * Body: { email }
 */
router.post(
  '/resend-verification',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = req.body || {};
    if (!email || !validator.isEmail(String(email))) throw new AppError('Valid email is required', 400, 'VALIDATION_ERROR');

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+emailVerification.tokenHash');
    if (!user) {
      // Do not leak whether account exists
      return res.json({ success: true, message: 'If an account exists, verification email has been sent' });
    }
    if (user.profile?.verified) return res.json({ success: true, message: 'Email already verified' });

    const rawVerifyToken = randomToken(32);
    user.emailVerification = {
      tokenHash: sha256(rawVerifyToken),
      expiresAt: new Date(Date.now() + VERIFY_EMAIL_TOKEN_TTL_MIN * 60 * 1000),
    };
    await user.save();

    const verifyUrl = buildVerifyEmailUrl(rawVerifyToken);
    await sendEmail({
      to: user.email,
      subject: 'Verify your GreenTrace account (resend)',
      text: `Verify your email using this link: ${verifyUrl}`,
      html: `<p>Please verify your email:</p><p><a href="${verifyUrl}">Verify Email</a></p>`,
    });

    return res.json({ success: true, message: 'If an account exists, verification email has been sent', ...(IS_PROD ? {} : { dev: { verifyUrl } }) });
  })
);

/**
 * POST /login
 * Body: { email, password }
 * Returns: accessToken and sets refresh cookie
 */
router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !validator.isEmail(String(email))) throw new AppError('Valid email is required', 400, 'VALIDATION_ERROR');
    if (!password) throw new AppError('Password is required', 400, 'VALIDATION_ERROR');

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
    if (!user || !user.isActive) throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');

    const ok = await user.comparePassword(String(password));
    if (!ok) throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');

    // OPTIONAL: enforce email verification before login
    const requireVerified = String(process.env.REQUIRE_EMAIL_VERIFIED || 'true').toLowerCase() === 'true';
    if (requireVerified && !user.profile?.verified) {
      throw new AppError('Please verify your email before logging in', 403, 'EMAIL_NOT_VERIFIED');
    }

    user.lastLogin = new Date();
    await user.save();

    const accessToken = signAccessToken(user);
    const { token: refreshToken } = await issueRefreshToken({ user, req });

    res.cookie(COOKIE_NAME, refreshToken, {
      ...refreshCookieOptions(),
      maxAge: parseExpiresInToMs(JWT_REFRESH_EXPIRES_IN),
    });

    return res.json({
      success: true,
      data: {
        accessToken,
        user: { id: String(user._id), email: user.email, role: user.role, profile: user.profile },
      },
    });
  })
);

/**
 * POST /refresh
 * Reads refresh token from httpOnly cookie, rotates it, returns new accessToken, sets new refresh cookie.
 */
router.post(
  '/refresh',
  authLimiter,
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) throw new AppError('Missing refresh token', 401, 'UNAUTHORIZED');

    const { user, newToken } = await rotateRefreshToken({ token, req });
    const accessToken = signAccessToken(user);

    res.cookie(COOKIE_NAME, newToken, {
      ...refreshCookieOptions(),
      maxAge: parseExpiresInToMs(JWT_REFRESH_EXPIRES_IN),
    });

    return res.json({ success: true, data: { accessToken } });
  })
);

/**
 * POST /logout
 * Clears cookie and revokes current refresh token (if provided).
 */
router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[COOKIE_NAME];
    if (token) {
      const tokenHash = sha256(token);
      await RefreshToken.findOneAndUpdate(
        { tokenHash, revokedAt: null },
        { revokedAt: new Date(), revokedByIp: getClientIp(req) }
      );
    }

    res.clearCookie(COOKIE_NAME, refreshCookieOptions());
    return res.json({ success: true, message: 'Logged out' });
  })
);

/**
 * GET /me
 * Header: Authorization: Bearer <accessToken>
 */
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    return res.json({ success: true, data: { user } });
  })
);

/**
 * POST /forgot-password
 * Body: { email }
 * Sends reset link (does not leak whether email exists).
 */
router.post(
  '/forgot-password',
  resetLimiter,
  asyncHandler(async (req, res) => {
    const { email } = req.body || {};
    if (!email || !validator.isEmail(String(email))) throw new AppError('Valid email is required', 400, 'VALIDATION_ERROR');

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+passwordReset.tokenHash');
    if (!user || !user.isActive) {
      return res.json({ success: true, message: 'If an account exists, a reset link has been sent' });
    }

    const rawToken = randomToken(32);
    user.passwordReset = {
      tokenHash: sha256(rawToken),
      expiresAt: new Date(Date.now() + RESET_PASSWORD_TOKEN_TTL_MIN * 60 * 1000),
      requestedAt: new Date(),
    };
    await user.save();

    const resetUrl = buildResetPasswordUrl(rawToken);
    await sendEmail({
      to: user.email,
      subject: 'Reset your GreenTrace password',
      text: `Reset your password using this link (valid for ${RESET_PASSWORD_TOKEN_TTL_MIN} minutes): ${resetUrl}`,
      html: `<p>You requested a password reset.</p><p>This link is valid for ${RESET_PASSWORD_TOKEN_TTL_MIN} minutes.</p><p><a href="${resetUrl}">Reset Password</a></p>`,
    });

    return res.json({ success: true, message: 'If an account exists, a reset link has been sent', ...(IS_PROD ? {} : { dev: { resetUrl } }) });
  })
);

/**
 * POST /reset-password
 * Body: { token, newPassword }
 */
router.post(
  '/reset-password',
  resetLimiter,
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body || {};
    if (!token) throw new AppError('Token is required', 400, 'VALIDATION_ERROR');
    if (!newPassword || String(newPassword).length < 8) throw new AppError('Password must be at least 8 characters', 400, 'VALIDATION_ERROR');

    const tokenHash = sha256(String(token));
    const user = await User.findOne({ 'passwordReset.tokenHash': tokenHash }).select('+passwordReset.tokenHash +password');
    if (!user || !user.isActive) throw new AppError('Invalid token', 400, 'INVALID_TOKEN');

    if (!user.passwordReset?.expiresAt || user.passwordReset.expiresAt.getTime() <= Date.now()) {
      throw new AppError('Token expired', 400, 'TOKEN_EXPIRED');
    }

    user.password = String(newPassword);
    user.passwordReset.tokenHash = null;
    user.passwordReset.expiresAt = null;
    user.passwordReset.requestedAt = null;
    await user.save();

    // Revoke all refresh tokens for this user (force re-login everywhere)
    await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });

    res.clearCookie(COOKIE_NAME, refreshCookieOptions());
    return res.json({ success: true, message: 'Password reset successful. Please login again.' });
  })
);

/**
 * Example of RBAC-protected route:
 * GET /admin-only
 */
router.get('/admin-only', requireAuth, requireRole('admin'), (_req, res) => {
  res.json({ success: true, message: 'You are an admin.' });
});

/**
 * -------------------------
 * Error handler (router-level)
 * -------------------------
 * If you already have a global error handler in app.js/server.js, remove this and rely on the global one.
 */
// eslint-disable-next-line no-unused-vars
router.use((err, _req, res, _next) => sendError(res, err));

module.exports = {
  router,
  requireAuth,
  requireRole,
  AppError,
};

/**
 * -------------------------
 * Example .env (copy to backend/.env)
 * -------------------------
 *
 * NODE_ENV=development
 * PORT=5000
 * APP_URL=http://localhost:3000
 * API_URL=http://localhost:5000
 *
 * MONGODB_URI=mongodb+srv://USER:PASS@cluster.mongodb.net/greentrace
 *
 * # JWT secrets: use strong random values (min 32 chars). Generate:
 * # node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
 * JWT_ACCESS_SECRET=REPLACE_ME
 * JWT_REFRESH_SECRET=REPLACE_ME
 * JWT_ACCESS_EXPIRES_IN=15m
 * JWT_REFRESH_EXPIRES_IN=7d
 *
 * REFRESH_COOKIE_NAME=gt_refresh
 * COOKIE_SECURE=false
 * COOKIE_SAMESITE=lax
 *
 * BCRYPT_ROUNDS=12
 * REQUIRE_EMAIL_VERIFIED=true
 * VERIFY_EMAIL_TOKEN_TTL_MIN=60
 * RESET_PASSWORD_TOKEN_TTL_MIN=15
 *
 * # Email (optional for dev; required for production verification/reset emails)
 * SMTP_HOST=smtp.gmail.com
 * SMTP_PORT=587
 * SMTP_USER=your_email@gmail.com
 * SMTP_PASS=your_app_password
 * EMAIL_FROM="GreenTrace <no-reply@greentrace.com>"
 *
 * -------------------------
 * Setup suggestions (your side)
 * -------------------------
 * 1) In your main server file:
 *    - app.set('trust proxy', 1)  // if deployed behind a proxy (Render/AWS/Vercel)
 *    - app.use(express.json({ limit: '10kb' }))
 *    - app.use(require('cookie-parser')())
 *    - app.use(require('helmet')())
 *    - app.use(require('cors')({ origin: [APP_URL], credentials: true }))
 *    - app.use('/api/v1/auth', require('./auth').router)
 *
 * 2) CORS:
 *    - If using refresh cookies across domains, set:
 *      COOKIE_SAMESITE=none and COOKIE_SECURE=true and CORS credentials=true.
 *
 * 3) CSRF:
 *    - Because refresh uses cookies, consider CSRF protections if your frontend is on a different domain.
 *    - Easiest approach: keep API + frontend on same site (same domain) and use SameSite=Lax.
 *
 * 4) Production:
 *    - Use HTTPS
 *    - Set COOKIE_SECURE=true
 *    - Store secrets in environment variables (never commit .env)
 */

