/**
 * GreenTrace - User Management Routes (Express + MongoDB)
 * ------------------------------------------------------
 * Endpoints implemented (mount at /api/users):
 * 1) GET    /api/users                     - Get all users (pagination + filters) [admin only]
 * 2) GET    /api/users/:id                 - Get single user profile [public (safe fields)]
 * 3) PUT    /api/users/:id                 - Update user profile [self or admin]
 * 4) DELETE /api/users/:id                 - Delete user account (soft delete) [self or admin]
 * 5) GET    /api/users/nearby/:lat/:lng    - Nearby users (geo query) [auth required]
 * 6) PUT    /api/users/:id/avatar          - Upload profile avatar to Cloudinary [self or admin]
 * 7) GET    /api/users/:id/ratings         - Get farmer ratings/reviews [public]
 * 8) PUT    /api/users/:id/verification    - Update verification status [admin only]
 * 9) GET    /api/users/role/:role          - Get users by role [admin only]
 *
 * Dependencies:
 *   npm i express mongoose multer cloudinary validator
 *
 * Requires auth module:
 *   const { requireAuth, requireRole, AppError } = require('./auth');
 *
 * Notes:
 * - This file is self-contained for schemas (like auth.js). In a real project, move models to /backend/models.
 * - Uses Cloudinary for avatar upload; if Cloudinary env vars are missing, returns a clear setup error.
 */

const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const validator = require('validator');

const { requireAuth, requireRole, AppError } = require('./auth');

let cloudinary;
try {
  // optional dependency; only required if you use avatar upload
  // eslint-disable-next-line global-require
  cloudinary = require('cloudinary').v2;
} catch {
  cloudinary = null;
}

const router = express.Router();

/**
 * -------------------------
 * Models (minimal)
 * -------------------------
 */

// Ensure User model exists (auth.js registers it). If not, define a compatible one.
let User;
try {
  User = mongoose.model('User');
} catch {
  const userSchema = new mongoose.Schema(
    {
      email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
      password: { type: String, required: true, minlength: 8, select: false },
      role: { type: String, enum: ['farmer', 'expert', 'consumer', 'admin'], default: 'consumer', index: true },
      profile: {
        firstName: { type: String, required: true, trim: true, maxlength: 50 },
        lastName: { type: String, required: true, trim: true, maxlength: 50 },
        phone: { type: String, trim: true, index: true },
        avatar: { type: String, default: null },
        verified: { type: Boolean, default: false, index: true },
        address: {
          street: { type: String, trim: true },
          city: { type: String, trim: true, index: true },
          state: { type: String, trim: true, index: true },
          zipCode: { type: String, trim: true },
          country: { type: String, trim: true, default: 'India' },
        },
      },
      // GeoJSON Point for nearby queries
      location: {
        type: {
          type: String,
          enum: ['Point'],
          default: 'Point',
        },
        coordinates: {
          type: [Number], // [lng, lat]
          default: undefined,
        },
      },
      isActive: { type: Boolean, default: true, index: true },
      lastLogin: { type: Date, default: null },
    },
    { timestamps: true }
  );

  userSchema.index({ location: '2dsphere' });
  User = mongoose.model('User', userSchema);
}

// Reviews: used for /:id/ratings
let Review;
try {
  Review = mongoose.model('Review');
} catch {
  const reviewSchema = new mongoose.Schema(
    {
      orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', index: true },
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', index: true },
      farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
      consumerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      rating: { type: Number, required: true, min: 1, max: 5, index: true },
      title: { type: String, trim: true, maxlength: 100 },
      comment: { type: String, maxlength: 1000 },
      images: [{ type: String }],
      helpful: { type: Number, default: 0, min: 0 },
      verifiedPurchase: { type: Boolean, default: true, index: true },
      status: { type: String, enum: ['pending', 'approved', 'rejected', 'flagged'], default: 'approved', index: true },
    },
    { timestamps: true }
  );

  reviewSchema.index({ farmerId: 1, createdAt: -1 });
  reviewSchema.index({ productId: 1, createdAt: -1 });
  Review = mongoose.model('Review', reviewSchema);
}

/**
 * -------------------------
 * Utilities
 * -------------------------
 */

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function ok(res, data, meta) {
  return res.json({ success: true, ...(meta ? { meta } : {}), data });
}

function pick(obj, allowed) {
  const out = {};
  for (const k of allowed) {
    if (obj && Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(String(id));
}

function isSelfOrAdmin(req, userId) {
  return req.user?.role === 'admin' || String(req.user?.id) === String(userId);
}

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function safeUserProjection() {
  // Never expose password hashes, email verification tokens, password reset, etc.
  return 'email role profile isActive createdAt updatedAt lastLogin location';
}

/**
 * -------------------------
 * Multer (avatar upload)
 * -------------------------
 */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    const okTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!okTypes.includes(file.mimetype)) return cb(new AppError('Only JPG/PNG/WEBP images are allowed', 400, 'INVALID_FILE'));
    return cb(null, true);
  },
});

function ensureCloudinaryConfigured() {
  if (!cloudinary) throw new AppError('Cloudinary SDK not installed. Run: npm i cloudinary', 500, 'CLOUDINARY_NOT_INSTALLED');
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new AppError(
      'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET in .env',
      500,
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
}

function uploadBufferToCloudinary(buffer, { folder }) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [
          { width: 512, height: 512, crop: 'fill', gravity: 'face' },
          { fetch_format: 'auto', quality: 'auto' },
        ],
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

/**
 * -------------------------
 * (1) GET /api/users
 * Admin only. Supports filters + pagination + search.
 *
 * Query params:
 * - page, limit
 * - role: farmer|expert|consumer|admin
 * - verified: true|false
 * - isActive: true|false
 * - city, state
 * - q: search by email or name (prefix-ish)
 *
 * Response:
 * { success, meta: { page, limit, total, pages }, data: { users: [] } }
 */
router.get('/', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);

  const filter = {};
  if (req.query.role) filter.role = String(req.query.role);
  if (req.query.verified !== undefined) filter['profile.verified'] = String(req.query.verified).toLowerCase() === 'true';
  if (req.query.isActive !== undefined) filter.isActive = String(req.query.isActive).toLowerCase() === 'true';
  if (req.query.city) filter['profile.address.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
  if (req.query.state) filter['profile.address.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');

  if (req.query.q) {
    const q = String(req.query.q).trim();
    filter.$or = [
      { email: new RegExp(escapeRegExp(q), 'i') },
      { 'profile.firstName': new RegExp(escapeRegExp(q), 'i') },
      { 'profile.lastName': new RegExp(escapeRegExp(q), 'i') },
    ];
  }

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).select(safeUserProjection()).sort({ createdAt: -1 }).skip(skip).limit(limit),
  ]);

  const pages = Math.ceil(total / limit) || 1;
  return ok(res, { users }, { page, limit, total, pages });
}));

/**
 * (3) PUT /api/users/:id
 * Update profile fields (self or admin).
 * Body (allowed):
 *  - profile.firstName, profile.lastName, profile.phone
 *  - profile.address: street, city, state, zipCode, country
 *  - location: { lat, lng } OR { coordinates: [lng, lat] } (recommended for nearby)
 *
 * Security:
 * - Cannot change role here (admin should have a separate admin route if needed).
 * - Cannot directly flip verified here (use /verification admin route).
 */
router.put('/:id', requireAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  if (!isSelfOrAdmin(req, id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const user = await User.findById(id);
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  // Validate + apply allowed updates only
  const profileUpdates = (req.body && req.body.profile) || {};
  const allowedProfile = pick(profileUpdates, ['firstName', 'lastName', 'phone']);
  if (allowedProfile.firstName !== undefined) {
    if (!String(allowedProfile.firstName).trim()) throw new AppError('First name cannot be empty', 400, 'VALIDATION_ERROR');
    user.profile.firstName = String(allowedProfile.firstName).trim();
  }
  if (allowedProfile.lastName !== undefined) {
    if (!String(allowedProfile.lastName).trim()) throw new AppError('Last name cannot be empty', 400, 'VALIDATION_ERROR');
    user.profile.lastName = String(allowedProfile.lastName).trim();
  }
  if (allowedProfile.phone !== undefined) {
    const phone = String(allowedProfile.phone).trim();
    if (phone && !validator.isMobilePhone(phone, 'any')) throw new AppError('Invalid phone number', 400, 'VALIDATION_ERROR');
    user.profile.phone = phone || null;
  }

  const addr = profileUpdates.address || {};
  if (addr && typeof addr === 'object') {
    const allowedAddr = pick(addr, ['street', 'city', 'state', 'zipCode', 'country']);
    user.profile.address = user.profile.address || {};
    for (const [k, v] of Object.entries(allowedAddr)) {
      if (v === undefined) continue;
      user.profile.address[k] = String(v).trim();
    }
  }

  // Location update
  if (req.body && req.body.location) {
    const loc = req.body.location;
    const lat = loc.lat ?? loc.latitude;
    const lng = loc.lng ?? loc.longitude;
    const coords = Array.isArray(loc.coordinates) ? loc.coordinates : null;

    const setFromLatLng = (la, lo) => {
      const latNum = Number(la);
      const lngNum = Number(lo);
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) throw new AppError('Invalid lat/lng', 400, 'VALIDATION_ERROR');
      if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) throw new AppError('lat/lng out of range', 400, 'VALIDATION_ERROR');
      user.location = { type: 'Point', coordinates: [lngNum, latNum] };
    };

    if (coords) {
      if (coords.length !== 2) throw new AppError('location.coordinates must be [lng, lat]', 400, 'VALIDATION_ERROR');
      setFromLatLng(coords[1], coords[0]);
    } else if (lat !== undefined && lng !== undefined) {
      setFromLatLng(lat, lng);
    }
  }

  await user.save();
  return ok(res, { user: await User.findById(id).select(safeUserProjection()) });
}));

/**
 * (4) DELETE /api/users/:id
 * Soft delete: isActive=false (self or admin)
 * Also revokes refresh tokens if RefreshToken model exists (from auth.js).
 */
router.delete('/:id', requireAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  if (!isSelfOrAdmin(req, id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const user = await User.findById(id);
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  user.isActive = false;
  await user.save();

  // Best-effort revoke refresh tokens if auth.js RefreshToken model exists
  try {
    const RefreshToken = mongoose.model('RefreshToken');
    await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
  } catch {
    // ignore if model not present
  }

  return ok(res, { message: 'Account deleted (deactivated) successfully' });
}));

/**
 * (5) GET /api/users/nearby/:lat/:lng
 * Auth required.
 * Query params:
 * - radiusKm (default 50)
 * - role (optional)
 *
 * Requires user.location as GeoJSON Point with 2dsphere index.
 */
router.get('/nearby/:lat/:lng', requireAuth, asyncHandler(async (req, res) => {
  const lat = Number(req.params.lat);
  const lng = Number(req.params.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new AppError('Invalid lat/lng', 400, 'VALIDATION_ERROR');
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new AppError('lat/lng out of range', 400, 'VALIDATION_ERROR');

  const radiusKm = req.query.radiusKm ? Number(req.query.radiusKm) : 50;
  if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 500) throw new AppError('radiusKm must be between 1 and 500', 400, 'VALIDATION_ERROR');

  const filter = { isActive: true, location: { $exists: true } };
  if (req.query.role) filter.role = String(req.query.role);

  const users = await User.find({
    ...filter,
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radiusKm * 1000,
      },
    },
  })
    .select(safeUserProjection())
    .limit(100);

  return ok(res, { users, center: { lat, lng }, radiusKm });
}));

/**
 * (6) PUT /api/users/:id/avatar
 * Auth required. self/admin. Multipart form-data: avatar=<file>
 * Stores image on Cloudinary and saves URL in user.profile.avatar.
 */
router.put('/:id/avatar', requireAuth, upload.single('avatar'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  if (!isSelfOrAdmin(req, id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const user = await User.findById(id);
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  if (!req.file) throw new AppError('avatar file is required (multipart form-data)', 400, 'VALIDATION_ERROR');

  ensureCloudinaryConfigured();

  const result = await uploadBufferToCloudinary(req.file.buffer, { folder: 'greentrace/avatars' });
  user.profile.avatar = result.secure_url;
  await user.save();

  return ok(res, { avatarUrl: user.profile.avatar, user: await User.findById(id).select(safeUserProjection()) });
}));

/**
 * (7) GET /api/users/:id/ratings
 * Public.
 * Query params: page, limit
 * Returns rating summary + reviews (for farmers via Review.farmerId).
 */
router.get('/:id/ratings', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');

  const { page, limit, skip } = parsePagination(req);

  const user = await User.findById(id).select('role isActive profile');
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  // For now: ratings are based on farmer reviews (consumer->farmer). Extend later for expert ratings if you add them.
  const match = { farmerId: user._id, status: 'approved' };

  const [summary] = await Review.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$farmerId',
        count: { $sum: 1 },
        avg: { $avg: '$rating' },
        stars1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
        stars2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
        stars3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
        stars4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
        stars5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
      },
    },
    {
      $project: {
        _id: 0,
        count: 1,
        average: { $round: ['$avg', 1] },
        distribution: { 1: '$stars1', 2: '$stars2', 3: '$stars3', 4: '$stars4', 5: '$stars5' },
      },
    },
  ]);

  const [total, reviews] = await Promise.all([
    Review.countDocuments(match),
    Review.find(match)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('rating title comment images helpful verifiedPurchase consumerId createdAt')
      .populate('consumerId', 'profile.firstName profile.lastName profile.avatar'),
  ]);

  const pages = Math.ceil(total / limit) || 1;
  return ok(res, { summary: summary || { count: 0, average: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }, reviews }, { page, limit, total, pages });
}));

/**
 * (8) PUT /api/users/:id/verification
 * Admin only.
 * Body: { verified: boolean }
 */
router.put('/:id/verification', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');

  const { verified } = req.body || {};
  if (typeof verified !== 'boolean') throw new AppError('verified must be boolean', 400, 'VALIDATION_ERROR');

  const user = await User.findById(id);
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  user.profile.verified = verified;
  await user.save();
  return ok(res, { user: await User.findById(id).select(safeUserProjection()) });
}));

/**
 * (9) GET /api/users/role/:role
 * Admin only. Supports pagination.
 */
router.get('/role/:role', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const role = String(req.params.role);
  if (!['farmer', 'expert', 'consumer', 'admin'].includes(role)) throw new AppError('Invalid role', 400, 'VALIDATION_ERROR');

  const { page, limit, skip } = parsePagination(req);
  const filter = { role };

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).select(safeUserProjection()).sort({ createdAt: -1 }).skip(skip).limit(limit),
  ]);
  const pages = Math.ceil(total / limit) || 1;
  return ok(res, { users }, { page, limit, total, pages });
}));

/**
 * (2) GET /api/users/:id
 * Public-safe user profile.
 *
 * NOTE: Keep this route AFTER more specific routes like /nearby, /role, /:id/ratings
 * to avoid Express treating "nearby" or "role" as an :id.
 */
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');

  const user = await User.findById(id).select(safeUserProjection());
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  // If you want to hide email publicly, remove `email` from safeUserProjection() above.
  return ok(res, { user });
}));

/**
 * -------------------------
 * Error handler
 * -------------------------
 * If you already have a global error handler, you can remove this and rely on the global one.
 */
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  // Minimal logging (safe): do not log passwords/tokens
  // eslint-disable-next-line no-console
  console.error('[users.js error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });

  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
});

module.exports = { router };

/**
 * -------------------------
 * Mounting example (server.js)
 * -------------------------
 * const app = express();
 * app.use(express.json());
 * app.use(require('cookie-parser')());
 * app.use('/api/v1/auth', require('./auth').router);
 * app.use('/api/users', require('./users').router); // or /api/v1/users (recommended)
 *
 * IMPORTANT:
 * Your prompt uses /api/users, but your architecture used /api/v1.
 * Pick ONE convention. Recommendation: /api/v1/users.
 *
 * -------------------------
 * Cloudinary env
 * -------------------------
 * CLOUDINARY_CLOUD_NAME=...
 * CLOUDINARY_API_KEY=...
 * CLOUDINARY_API_SECRET=...
 */

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

