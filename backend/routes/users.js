/**
 * Backend Users Router (uses backend/models/*)
 * Mount: /api/v1/users
 */

const express = require('express');
const multer = require('multer');
const validator = require('validator');
const mongoose = require('mongoose');

const { requireAuth, requireRole, AppError } = require('../../auth');
const { getUserModel } = require('../models/User');
const { getReviewModel } = require('../models/Review');

let cloudinary;
try {
  // eslint-disable-next-line global-require
  cloudinary = require('cloudinary').v2;
} catch {
  cloudinary = null;
}

const router = express.Router();
const User = getUserModel();
const Review = getReviewModel();

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function ok(res, data, meta) {
  return res.json({ success: true, ...(meta ? { meta } : {}), data });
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

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeUserProjection() {
  return 'email role profile isActive createdAt updatedAt lastLogin location expertProfile farmerProfile';
}

// Multer for avatar upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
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
    throw new AppError('Cloudinary is not configured. Set CLOUDINARY_* in backend/.env', 500, 'CLOUDINARY_NOT_CONFIGURED');
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
}

function uploadBufferToCloudinary(buffer, { folder }) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [{ width: 512, height: 512, crop: 'fill', gravity: 'face' }, { fetch_format: 'auto', quality: 'auto' }],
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
 * 1) GET /api/users (admin only)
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
 * 5) GET /api/users/nearby/:lat/:lng (auth)
 */
router.get('/nearby/:lat/:lng', requireAuth, asyncHandler(async (req, res) => {
  const lat = Number(req.params.lat);
  const lng = Number(req.params.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new AppError('Invalid lat/lng', 400, 'VALIDATION_ERROR');
  }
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
  }).select(safeUserProjection()).limit(100);

  return ok(res, { users, center: { lat, lng }, radiusKm });
}));

/**
 * 9) GET /api/users/role/:role (admin)
 */
router.get('/role/:role', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const role = String(req.params.role);
  if (!['farmer', 'expert', 'consumer', 'admin'].includes(role)) throw new AppError('Invalid role', 400, 'VALIDATION_ERROR');
  const { page, limit, skip } = parsePagination(req);
  const [total, users] = await Promise.all([
    User.countDocuments({ role }),
    User.find({ role }).select(safeUserProjection()).sort({ createdAt: -1 }).skip(skip).limit(limit),
  ]);
  const pages = Math.ceil(total / limit) || 1;
  return ok(res, { users }, { page, limit, total, pages });
}));

/**
 * 7) GET /api/users/:id/ratings (public)
 */
router.get('/:id/ratings', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(String(id))) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  const { page, limit, skip } = parsePagination(req);

  const user = await User.findById(id).select('role isActive profile');
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  const match = { farmerId: user._id, status: 'approved' };
  const [summary] = await Review.aggregate([
    { $match: match },
    { $group: { _id: '$farmerId', count: { $sum: 1 }, avg: { $avg: '$rating' } } },
    { $project: { _id: 0, count: 1, average: { $round: ['$avg', 1] } } },
  ]);

  const [total, reviews] = await Promise.all([
    Review.countDocuments(match),
    Review.find(match).sort({ createdAt: -1 }).skip(skip).limit(limit)
      .select('rating title comment images helpful verifiedPurchase consumerId createdAt')
      .populate('consumerId', 'profile.firstName profile.lastName profile.avatar'),
  ]);

  const pages = Math.ceil(total / limit) || 1;
  return ok(res, { summary: summary || { count: 0, average: 0 }, reviews }, { page, limit, total, pages });
}));

/**
 * 6) PUT /api/users/:id/avatar (self/admin)
 */
router.put('/:id/avatar', requireAuth, upload.single('avatar'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(String(id))) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  if (!isSelfOrAdmin(req, id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');
  if (!req.file) throw new AppError('avatar file is required (multipart form-data)', 400, 'VALIDATION_ERROR');

  const user = await User.findById(id);
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  ensureCloudinaryConfigured();
  const result = await uploadBufferToCloudinary(req.file.buffer, { folder: 'greentrace/avatars' });
  user.profile.avatar = result.secure_url;
  await user.save();
  return ok(res, { avatarUrl: user.profile.avatar, user: await User.findById(id).select(safeUserProjection()) });
}));

/**
 * 8) PUT /api/users/:id/verification (admin)
 */
router.put('/:id/verification', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(String(id))) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  const { verified } = req.body || {};
  if (typeof verified !== 'boolean') throw new AppError('verified must be boolean', 400, 'VALIDATION_ERROR');
  const user = await User.findById(id);
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
  user.profile.verified = verified;
  await user.save();
  return ok(res, { user: await User.findById(id).select(safeUserProjection()) });
}));

/**
 * 2) GET /api/users/:id (public) — keep last to avoid path collisions
 */
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(String(id))) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  const user = await User.findById(id).select(safeUserProjection());
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');
  return ok(res, { user });
}));

/**
 * 3) PUT /api/users/:id (self/admin)
 */
router.put('/:id', requireAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(String(id))) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  if (!isSelfOrAdmin(req, id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const user = await User.findById(id);
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');

  const profile = req.body?.profile || {};
  if (profile.firstName !== undefined) user.profile.firstName = String(profile.firstName).trim();
  if (profile.lastName !== undefined) user.profile.lastName = String(profile.lastName).trim();
  if (profile.phone !== undefined) {
    const phone = String(profile.phone).trim();
    if (phone && !validator.isMobilePhone(phone, 'any')) throw new AppError('Invalid phone number', 400, 'VALIDATION_ERROR');
    user.profile.phone = phone || null;
  }
  if (profile.address && typeof profile.address === 'object') {
    user.profile.address = user.profile.address || {};
    for (const k of ['street', 'city', 'state', 'zipCode', 'country']) {
      if (profile.address[k] !== undefined) user.profile.address[k] = String(profile.address[k]).trim();
    }
  }
  if (req.body?.location) {
    const loc = req.body.location;
    const lat = loc.lat ?? loc.latitude;
    const lng = loc.lng ?? loc.longitude;
    if (lat !== undefined && lng !== undefined) {
      const la = Number(lat);
      const lo = Number(lng);
      if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
        throw new AppError('Invalid lat/lng', 400, 'VALIDATION_ERROR');
      }
      user.location = { type: 'Point', coordinates: [lo, la] };
    }
  }

  await user.save();
  return ok(res, { user: await User.findById(id).select(safeUserProjection()) });
}));

/**
 * 4) DELETE /api/users/:id (self/admin) soft delete
 */
router.delete('/:id', requireAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(String(id))) throw new AppError('Invalid user id', 400, 'VALIDATION_ERROR');
  if (!isSelfOrAdmin(req, id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');
  const user = await User.findById(id);
  if (!user || !user.isActive) throw new AppError('User not found', 404, 'NOT_FOUND');
  user.isActive = false;
  await user.save();
  return ok(res, { message: 'Account deactivated' });
}));

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[backend/routes/users error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
});

module.exports = { router };

