/**
 * Mandi Prices & Market Intelligence API
 * Mount: /api/v1/mandi
 */

const express = require('express');
const mongoose = require('mongoose');
const { requireAuth, AppError } = require('../../auth');
const { getMandiPriceModel } = require('../models/MandiPrice');
const { getMandiModel } = require('../models/Mandi');
const { getPriceAlertModel } = require('../models/PriceAlert');
const { getNotificationModel } = require('../models/Notification');
const { getUserModel } = require('../models/User');

const router = express.Router();
const MandiPrice = getMandiPriceModel();
const Mandi = getMandiModel();
const PriceAlert = getPriceAlertModel();
const Notification = getNotificationModel();
const User = getUserModel();

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ok = (res, data, meta) => res.json({ success: true, ...(meta ? { meta } : {}), data });
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id));
const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Simple in-memory cache for mock predictions/trends (TTL 5 minutes)
const cache = new Map();
const cacheTTL = 5 * 60 * 1000;
function getCached(key) {
  const v = cache.get(key);
  if (!v) return null;
  if (Date.now() > v.expire) {
    cache.delete(key);
    return null;
  }
  return v.value;
}
function setCached(key, value) {
  cache.set(key, { value, expire: Date.now() + cacheTTL });
}

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

/**
 * 1) GET /prices - current prices with filters
 */
router.get('/prices', asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req);
  const filter = {};
  if (req.query.crop) filter.crop = new RegExp(`^${escapeRegExp(String(req.query.crop).trim())}$`, 'i');
  if (req.query.mandiId && isValidObjectId(req.query.mandiId)) filter.mandiId = req.query.mandiId;
  if (req.query.city) filter['mandi.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
  if (req.query.state) filter['mandi.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');

  // Last N hours/day filtering
  if (req.query.sinceHours) {
    const h = Number(req.query.sinceHours);
    if (Number.isFinite(h) && h > 0) filter.recordedAt = { $gte: new Date(Date.now() - h * 3600 * 1000) };
  }

  const [total, prices] = await Promise.all([
    MandiPrice.countDocuments(filter),
    MandiPrice.find(filter)
      .sort({ recordedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('mandiId', 'name city state coordinates'),
  ]);

  const pages = Math.ceil(total / limit) || 1;
  return ok(res, { prices }, { page, limit, total, pages });
}));

/**
 * 2) GET /prices/:id
 */
router.get('/prices/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid price id', 400, 'VALIDATION_ERROR');
  const price = await MandiPrice.findById(id).populate('mandiId', 'name city state coordinates');
  if (!price) throw new AppError('Price not found', 404, 'NOT_FOUND');
  return ok(res, { price });
}));

/**
 * 3) GET /trends?crop=&mandiId=&range=24h|7d|30d|1y
 */
router.get('/trends', asyncHandler(async (req, res) => {
  const range = String(req.query.range || '7d');
  const ranges = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30, '1y': 24 * 365 };
  const hours = ranges[range] || ranges['7d'];
  const since = new Date(Date.now() - hours * 3600 * 1000);

  const filter = { recordedAt: { $gte: since } };
  if (req.query.crop) filter.crop = new RegExp(`^${escapeRegExp(String(req.query.crop).trim())}$`, 'i');
  if (req.query.mandiId && isValidObjectId(req.query.mandiId)) filter.mandiId = req.query.mandiId;

  const data = await MandiPrice.aggregate([
    { $match: filter },
    {
      $group: {
        _id: {
          crop: '$crop',
          mandiId: '$mandiId',
          day: { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } },
        },
        min: { $avg: '$minPrice' },
        max: { $avg: '$maxPrice' },
        modal: { $avg: '$modalPrice' },
        avg: { $avg: '$modalPrice' },
      },
    },
    { $sort: { '_id.day': 1 } },
  ]);

  return ok(res, { trends: data, range });
}));

/**
 * 4) GET /markets - list mandis
 */
router.get('/markets', asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.city) filter.city = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
  if (req.query.state) filter.state = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');
  const markets = await Mandi.find(filter).select('name city state code coordinates');
  return ok(res, { markets });
}));

/**
 * 5) GET /markets/:id
 */
router.get('/markets/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid market id', 400, 'VALIDATION_ERROR');
  const market = await Mandi.findById(id).select('name city state code coordinates categories');
  if (!market) throw new AppError('Market not found', 404, 'NOT_FOUND');
  return ok(res, { market });
}));

/**
 * 6) GET /predictions - mock AI predictions (cached 5m)
 */
router.get('/predictions', asyncHandler(async (req, res) => {
  const cacheKey = `predictions:${req.query.crop || 'all'}`;
  const cached = getCached(cacheKey);
  if (cached) return ok(res, { predictions: cached, cached: true });

  // Mock predictions
  const predictions = [
    { crop: req.query.crop || 'Tomato', horizon: '7d', expectedModal: 1425, changePct: 3.2, confidence: 0.62 },
    { crop: req.query.crop || 'Tomato', horizon: '30d', expectedModal: 1500, changePct: 8.1, confidence: 0.55 },
  ];
  setCached(cacheKey, predictions);
  return ok(res, { predictions, cached: false });
}));

/**
 * 7) POST /alerts - create price alert (auth)
 */
router.post('/alerts', requireAuth, asyncHandler(async (req, res) => {
  const { crop, mandiId, threshold, direction, unit, currency, channel } = req.body || {};
  if (!crop) throw new AppError('crop is required', 400, 'VALIDATION_ERROR');
  if (!mandiId || !isValidObjectId(mandiId)) throw new AppError('mandiId is required', 400, 'VALIDATION_ERROR');
  const thr = Number(threshold);
  if (!Number.isFinite(thr) || thr <= 0) throw new AppError('threshold must be > 0', 400, 'VALIDATION_ERROR');

  const alert = await PriceAlert.create({
    userId: req.user.id,
    crop: String(crop).trim(),
    mandiId,
    threshold: thr,
    direction: direction || 'below',
    unit: unit || 'quintal',
    currency: currency || 'INR',
    channel: channel || 'email',
  }).catch((err) => {
    if (err && err.code === 11000) throw new AppError('Alert already exists for this crop/mandi', 409, 'DUPLICATE_ALERT');
    throw err;
  });

  return res.status(201).json({ success: true, data: { alert } });
}));

/**
 * 8) GET /alerts - get alerts for current user
 */
router.get('/alerts', requireAuth, asyncHandler(async (req, res) => {
  const alerts = await PriceAlert.find({ userId: req.user.id }).populate('mandiId', 'name city state');
  return ok(res, { alerts });
}));

/**
 * 9) DELETE /alerts/:id
 */
router.delete('/alerts/:id', requireAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid alert id', 400, 'VALIDATION_ERROR');
  const alert = await PriceAlert.findOne({ _id: id, userId: req.user.id });
  if (!alert) throw new AppError('Alert not found', 404, 'NOT_FOUND');
  await alert.deleteOne();
  return ok(res, { message: 'Alert deleted' });
}));

/**
 * 10) GET /compare?crop=&mandiIds=a,b
 */
router.get('/compare', asyncHandler(async (req, res) => {
  const { crop, mandiIds } = req.query;
  if (!crop) throw new AppError('crop is required', 400, 'VALIDATION_ERROR');
  const ids = (mandiIds || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => isValidObjectId(s));
  if (ids.length === 0) throw new AppError('mandiIds required', 400, 'VALIDATION_ERROR');

  const prices = await MandiPrice.find({ crop: new RegExp(`^${escapeRegExp(String(crop).trim())}$`, 'i'), mandiId: { $in: ids } })
    .sort({ recordedAt: -1 })
    .limit(ids.length * 5)
    .populate('mandiId', 'name city state');

  return ok(res, { prices });
}));

/**
 * Helper: check alerts and (mock) notify
 * In production, run via cron/queue. Here we just expose an endpoint for demo.
 */
router.post('/alerts/check', asyncHandler(async (_req, res) => {
  const alerts = await PriceAlert.find({ active: true }).populate('mandiId', 'name city state');
  for (const alert of alerts) {
    const latest = await MandiPrice.findOne({ mandiId: alert.mandiId, crop: alert.crop }).sort({ recordedAt: -1 });
    if (!latest) continue;
    const price = latest.modalPrice;
    const hit = alert.direction === 'below' ? price <= alert.threshold : price >= alert.threshold;
    if (hit) {
      await Notification.create({
        userId: alert.userId,
        type: 'price-alert',
        title: `Price alert for ${alert.crop}`,
        message: `${alert.mandiId.name}: ${price} ${alert.unit} hit your ${alert.direction} ${alert.threshold}`,
        link: `/mandi/prices/${latest._id}`,
      }).catch(() => {});
      alert.lastNotifiedAt = new Date();
      await alert.save();
    }
  }
  return ok(res, { processed: alerts.length });
}));

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[mandi error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
});

module.exports = { router };

