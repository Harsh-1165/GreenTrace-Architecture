/**
 * GreenTrace - Marketplace API (Products + Reviews + Cart + Orders)
 * ---------------------------------------------------------------
 * Mount at: /api/v1/products   (recommended)
 *
 * Endpoints covered from Prompt 5:
 * 1)  POST   /api/products                 -> POST   /api/v1/products                 (create product) [farmer]
 * 2)  GET    /api/products                 -> GET    /api/v1/products                 (list products)
 * 3)  GET    /api/products/:id             -> GET    /api/v1/products/:id             (product details)
 * 4)  PUT    /api/products/:id             -> PUT    /api/v1/products/:id             (update product) [farmer owner]
 * 5)  DELETE /api/products/:id             -> DELETE /api/v1/products/:id             (delete product) [farmer owner]
 * 6)  POST   /api/products/:id/reviews     -> POST   /api/v1/products/:id/reviews     (add review) [consumer]
 * 7)  GET    /api/products/:id/reviews     -> GET    /api/v1/products/:id/reviews     (get reviews)
 * 8)  POST   /api/cart                     -> POST   /api/v1/products/cart            (add to cart) [auth]
 * 9)  GET    /api/cart                     -> GET    /api/v1/products/cart            (get cart) [auth]
 * 10) POST   /api/orders                   -> POST   /api/v1/products/orders          (create order) [consumer]
 * 11) GET    /api/orders                   -> GET    /api/v1/products/orders          (get user orders) [auth]
 * 12) PUT    /api/orders/:id/status        -> PUT    /api/v1/products/orders/:id/status (update status) [farmer owner/admin]
 *
 * Notes:
 * - This router keeps Cart/Orders under this module for simplicity. In a mature codebase split into /routes/cart.js and /routes/orders.js.
 * - Uses MongoDB transactions when available (Atlas/replica set) for stock decrement during order creation.
 *
 * Dependencies:
 *   npm i multer cloudinary validator mongoose
 */

const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const validator = require('validator');

const { requireAuth, requireRole, AppError } = require('../../auth');
const { getReviewModel } = require('../models/Review');

let cloudinary;
try {
  // eslint-disable-next-line global-require
  cloudinary = require('cloudinary').v2;
} catch {
  cloudinary = null;
}

const router = express.Router();

/**
 * -------------------------
 * Model helpers
 * -------------------------
 */

function getModelOrDefine(name, schemaFactory) {
  try {
    return mongoose.model(name);
  } catch {
    return mongoose.model(name, schemaFactory());
  }
}

const User = getModelOrDefine('User', () => new mongoose.Schema({}));

const Product = getModelOrDefine('Product', () => {
  const productSchema = new mongoose.Schema(
    {
      farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      name: { type: String, required: true, trim: true, maxlength: 100, index: true },
      description: { type: String, required: true, maxlength: 2000 },
      category: {
        type: String,
        enum: ['vegetables', 'fruits', 'grains', 'spices', 'herbs', 'flowers', 'other'],
        required: true,
        index: true,
      },
      subCategory: { type: String, trim: true },
      images: [{ url: { type: String, required: true }, publicId: { type: String, default: null } }],
      price: {
        amount: { type: Number, required: true, min: 0 },
        unit: { type: String, enum: ['kg', 'ton', 'quintal', 'piece', 'bunch', 'dozen'], required: true },
        currency: { type: String, enum: ['INR', 'USD'], default: 'INR' },
      },
      quantity: {
        available: { type: Number, required: true, min: 0 },
        total: { type: Number, required: true, min: 0 },
        unit: { type: String, enum: ['kg', 'ton', 'quintal', 'piece', 'bunch', 'dozen'], required: true },
      },
      quality: {
        grade: { type: String, enum: ['A', 'B', 'C'], default: 'B' },
        organic: { type: Boolean, default: false, index: true },
        certification: { type: String, trim: true },
      },
      location: {
        city: { type: String, required: true, trim: true, index: true },
        state: { type: String, required: true, trim: true, index: true },
        coordinates: { lat: Number, lng: Number },
      },
      harvestDate: { type: Date, default: null },
      expiryDate: { type: Date, default: null },
      status: { type: String, enum: ['active', 'sold-out', 'expired', 'draft', 'archived'], default: 'draft', index: true },
      views: { type: Number, default: 0, min: 0 },
      favorites: { type: Number, default: 0, min: 0 },
      rating: {
        average: { type: Number, default: 0, min: 0, max: 5 },
        count: { type: Number, default: 0, min: 0 },
      },
      tags: [{ type: String, trim: true, lowercase: true }],
    },
    { timestamps: true }
  );

  productSchema.index({ farmerId: 1, status: 1 });
  productSchema.index({ category: 1, status: 1 });
  productSchema.index({ 'location.city': 1, 'location.state': 1, status: 1 });
  productSchema.index({ 'quality.organic': 1, status: 1 });
  productSchema.index({ createdAt: -1 });
  productSchema.index({ 'rating.average': -1 });
  productSchema.index({ views: -1 });
  productSchema.index({ favorites: -1 });
  productSchema.index({ name: 'text', description: 'text', tags: 'text' });

  productSchema.pre('save', function productAutoStatus(next) {
    if (this.quantity.available === 0 && this.status === 'active') this.status = 'sold-out';
    if (this.expiryDate && new Date() > this.expiryDate && this.status !== 'expired') this.status = 'expired';
    next();
  });

  return productSchema;
});

const Review = getReviewModel();

const Cart = getModelOrDefine('Cart', () => {
  const cartSchema = new mongoose.Schema(
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
      items: [
        {
          productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
          quantity: { type: Number, required: true, min: 0.01 },
          unit: { type: String, required: true },
          priceSnapshot: { type: Number, required: true, min: 0 },
          nameSnapshot: { type: String, required: true },
          addedAt: { type: Date, default: Date.now },
        },
      ],
    },
    { timestamps: true }
  );
  cartSchema.index({ userId: 1 }, { unique: true });
  cartSchema.index({ 'items.productId': 1 });
  return cartSchema;
});

const Order = getModelOrDefine('Order', () => {
  const orderSchema = new mongoose.Schema(
    {
      orderNumber: { type: String, unique: true, required: true, index: true },
      consumerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      items: [
        {
          productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
          name: { type: String, required: true },
          quantity: { type: Number, required: true, min: 0.01 },
          unit: { type: String, required: true },
          price: { type: Number, required: true, min: 0 },
          subtotal: { type: Number, required: true, min: 0 },
        },
      ],
      pricing: {
        subtotal: { type: Number, required: true, min: 0 },
        shipping: { type: Number, default: 0, min: 0 },
        tax: { type: Number, default: 0, min: 0 },
        discount: { type: Number, default: 0, min: 0 },
        total: { type: Number, required: true, min: 0 },
      },
      shipping: {
        address: {
          street: { type: String, required: true },
          city: { type: String, required: true },
          state: { type: String, required: true },
          zipCode: { type: String, required: true },
          country: { type: String, default: 'India' },
        },
        method: { type: String, enum: ['standard', 'express', 'pickup'], default: 'standard' },
        trackingNumber: { type: String, default: null },
        estimatedDelivery: { type: Date, default: null },
      },
      payment: {
        method: { type: String, enum: ['online', 'cod', 'bank-transfer'], required: true },
        status: { type: String, enum: ['pending', 'processing', 'completed', 'failed', 'refunded'], default: 'pending', index: true },
      },
      status: {
        type: String,
        enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'],
        default: 'pending',
        index: true,
      },
      statusHistory: [
        {
          status: { type: String, required: true },
          changedAt: { type: Date, default: Date.now },
          changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          note: { type: String, default: null },
        },
      ],
    },
    { timestamps: true }
  );

  orderSchema.index({ consumerId: 1, createdAt: -1 });
  orderSchema.index({ farmerId: 1, createdAt: -1 });
  orderSchema.index({ status: 1, createdAt: -1 });

  orderSchema.pre('validate', async function genOrderNumber(next) {
    if (this.orderNumber) return next();
    const count = await mongoose.model('Order').countDocuments();
    this.orderNumber = `GT-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;
    next();
  });

  return orderSchema;
});

/**
 * -------------------------
 * Upload helpers
 * -------------------------
 */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB per image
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
      'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET in backend/.env',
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
        transformation: [{ fetch_format: 'auto', quality: 'auto' }],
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
 * Utilities
 * -------------------------
 */

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function ok(res, data, meta) {
  return res.json({ success: true, ...(meta ? { meta } : {}), data });
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(String(id));
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function assertFarmer(req) {
  const me = await User.findById(req.user.id).select('role isActive');
  if (!me || !me.isActive) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
  if (me.role !== 'farmer' && me.role !== 'admin') throw new AppError('Only farmers can perform this action', 403, 'FORBIDDEN');
  return me;
}

/**
 * -------------------------
 * (1) POST /api/v1/products
 * Create product (Farmer only)
 *
 * Content-Type: multipart/form-data
 * - images: multiple files (field name: images)
 * - other fields in body:
 *   name, description, category, subCategory?, priceAmount, priceUnit, quantityAvailable, quantityTotal, quantityUnit,
 *   organic?, grade?, certification?, city, state, tags? (comma-separated)
 */
router.post(
  '/',
  requireAuth,
  upload.array('images', 6),
  asyncHandler(async (req, res) => {
    await assertFarmer(req);

    const {
      name,
      description,
      category,
      subCategory,
      priceAmount,
      priceUnit,
      currency,
      quantityAvailable,
      quantityTotal,
      quantityUnit,
      organic,
      grade,
      certification,
      city,
      state,
      tags,
      status,
    } = req.body || {};

    if (!name || !String(name).trim()) throw new AppError('name is required', 400, 'VALIDATION_ERROR');
    if (!description || String(description).length < 10) throw new AppError('description must be at least 10 characters', 400, 'VALIDATION_ERROR');
    if (!category) throw new AppError('category is required', 400, 'VALIDATION_ERROR');
    if (!priceAmount || !Number.isFinite(Number(priceAmount)) || Number(priceAmount) < 0) throw new AppError('priceAmount must be >= 0', 400, 'VALIDATION_ERROR');
    if (!priceUnit) throw new AppError('priceUnit is required', 400, 'VALIDATION_ERROR');
    if (!quantityAvailable || !Number.isFinite(Number(quantityAvailable)) || Number(quantityAvailable) < 0) throw new AppError('quantityAvailable must be >= 0', 400, 'VALIDATION_ERROR');
    if (!quantityTotal || !Number.isFinite(Number(quantityTotal)) || Number(quantityTotal) < 0) throw new AppError('quantityTotal must be >= 0', 400, 'VALIDATION_ERROR');
    if (Number(quantityAvailable) > Number(quantityTotal)) throw new AppError('quantityAvailable cannot exceed quantityTotal', 400, 'VALIDATION_ERROR');
    if (!quantityUnit) throw new AppError('quantityUnit is required', 400, 'VALIDATION_ERROR');
    if (!city || !state) throw new AppError('city and state are required', 400, 'VALIDATION_ERROR');

    if (!req.files || req.files.length === 0) throw new AppError('At least one product image is required', 400, 'VALIDATION_ERROR');

    ensureCloudinaryConfigured();
    const uploaded = [];
    for (const f of req.files) {
      // eslint-disable-next-line no-await-in-loop
      const result = await uploadBufferToCloudinary(f.buffer, { folder: 'greentrace/products' });
      uploaded.push({ url: result.secure_url, publicId: result.public_id });
    }

    const tagList =
      typeof tags === 'string'
        ? tags
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
        : [];

    const product = await Product.create({
      farmerId: req.user.id,
      name: String(name).trim(),
      description: String(description),
      category,
      subCategory: subCategory ? String(subCategory).trim() : undefined,
      images: uploaded,
      price: { amount: Number(priceAmount), unit: priceUnit, currency: currency || 'INR' },
      quantity: { available: Number(quantityAvailable), total: Number(quantityTotal), unit: quantityUnit },
      quality: { organic: String(organic).toLowerCase() === 'true', grade: grade || undefined, certification: certification || undefined },
      location: { city: String(city).trim(), state: String(state).trim() },
      tags: tagList,
      status: status || 'draft',
    });

    return res.status(201).json({ success: true, data: { product } });
  })
);

/**
 * (2) GET /api/v1/products
 * List products with search/filters/sorting + pagination
 *
 * Query:
 * - page, limit
 * - category, city, state, farmerId
 * - organic=true|false
 * - minPrice, maxPrice
 * - status (default active)
 * - q (text search)
 * - sort: newest | price-asc | price-desc | rating | popular
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const filter = {};
    filter.status = req.query.status ? String(req.query.status) : 'active';
    if (req.query.category) filter.category = String(req.query.category);
    if (req.query.farmerId && isValidObjectId(req.query.farmerId)) filter.farmerId = String(req.query.farmerId);
    if (req.query.city) filter['location.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
    if (req.query.state) filter['location.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');
    if (req.query.organic !== undefined) filter['quality.organic'] = String(req.query.organic).toLowerCase() === 'true';

    const minPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : undefined;
    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
      filter['price.amount'] = {};
      if (Number.isFinite(minPrice)) filter['price.amount'].$gte = minPrice;
      if (Number.isFinite(maxPrice)) filter['price.amount'].$lte = maxPrice;
    }

    const q = req.query.q ? String(req.query.q).trim() : '';
    let query = Product.find(filter);
    if (q) query = Product.find({ ...filter, $text: { $search: q } });

    const sort = String(req.query.sort || 'newest');
    const sortMap = {
      newest: { createdAt: -1 },
      'price-asc': { 'price.amount': 1 },
      'price-desc': { 'price.amount': -1 },
      rating: { 'rating.average': -1, 'rating.count': -1 },
      popular: { views: -1, favorites: -1 },
    };
    const sortBy = sortMap[sort] || sortMap.newest;

    const [total, products] = await Promise.all([
      Product.countDocuments(q ? { ...filter, $text: { $search: q } } : filter),
      query
        .select('name category subCategory images price quantity quality location status rating views favorites tags createdAt farmerId')
        .sort(sortBy)
        .skip(skip)
        .limit(limit)
        .populate('farmerId', 'profile.firstName profile.lastName profile.avatar role'),
    ]);

    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { products }, { page, limit, total, pages });
  })
);

/**
 * (3) GET /api/v1/products/:id
 * Product details (also increments view count)
 */
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid product id', 400, 'VALIDATION_ERROR');

    const product = await Product.findByIdAndUpdate(id, { $inc: { views: 1 } }, { new: true })
      .populate('farmerId', 'profile.firstName profile.lastName profile.avatar role profile.verified')
      .select('-__v');
    if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
    return ok(res, { product });
  })
);

/**
 * (4) PUT /api/v1/products/:id
 * Update product (Farmer only; owner or admin)
 * Supports replacing images if new images uploaded.
 */
router.put(
  '/:id',
  requireAuth,
  upload.array('images', 6),
  asyncHandler(async (req, res) => {
    const me = await assertFarmer(req);
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid product id', 400, 'VALIDATION_ERROR');

    const product = await Product.findById(id);
    if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
    if (me.role !== 'admin' && String(product.farmerId) !== String(req.user.id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    const up = req.body || {};
    if (up.name !== undefined) {
      if (!String(up.name).trim()) throw new AppError('name cannot be empty', 400, 'VALIDATION_ERROR');
      product.name = String(up.name).trim();
    }
    if (up.description !== undefined) {
      if (String(up.description).length < 10) throw new AppError('description must be at least 10 characters', 400, 'VALIDATION_ERROR');
      product.description = String(up.description);
    }
    if (up.category !== undefined) product.category = String(up.category);
    if (up.subCategory !== undefined) product.subCategory = up.subCategory ? String(up.subCategory).trim() : undefined;

    if (up.priceAmount !== undefined) {
      const n = Number(up.priceAmount);
      if (!Number.isFinite(n) || n < 0) throw new AppError('priceAmount must be >= 0', 400, 'VALIDATION_ERROR');
      product.price.amount = n;
    }
    if (up.priceUnit !== undefined) product.price.unit = String(up.priceUnit);
    if (up.currency !== undefined) product.price.currency = String(up.currency);

    if (up.quantityAvailable !== undefined) {
      const n = Number(up.quantityAvailable);
      if (!Number.isFinite(n) || n < 0) throw new AppError('quantityAvailable must be >= 0', 400, 'VALIDATION_ERROR');
      product.quantity.available = n;
    }
    if (up.quantityTotal !== undefined) {
      const n = Number(up.quantityTotal);
      if (!Number.isFinite(n) || n < 0) throw new AppError('quantityTotal must be >= 0', 400, 'VALIDATION_ERROR');
      product.quantity.total = n;
    }
    if (product.quantity.available > product.quantity.total) throw new AppError('quantityAvailable cannot exceed quantityTotal', 400, 'VALIDATION_ERROR');
    if (up.quantityUnit !== undefined) product.quantity.unit = String(up.quantityUnit);

    if (up.organic !== undefined) product.quality.organic = String(up.organic).toLowerCase() === 'true';
    if (up.grade !== undefined) product.quality.grade = String(up.grade);
    if (up.certification !== undefined) product.quality.certification = up.certification ? String(up.certification) : undefined;

    if (up.city !== undefined) product.location.city = String(up.city).trim();
    if (up.state !== undefined) product.location.state = String(up.state).trim();

    if (up.tags !== undefined) {
      product.tags = String(up.tags)
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    }
    if (up.status !== undefined) product.status = String(up.status);

    // Replace images if provided
    if (req.files && req.files.length > 0) {
      ensureCloudinaryConfigured();
      const uploaded = [];
      for (const f of req.files) {
        // eslint-disable-next-line no-await-in-loop
        const result = await uploadBufferToCloudinary(f.buffer, { folder: 'greentrace/products' });
        uploaded.push({ url: result.secure_url, publicId: result.public_id });
      }
      product.images = uploaded;
    }

    await product.save();
    return ok(res, { product });
  })
);

/**
 * (5) DELETE /api/v1/products/:id
 * Farmer only; owner or admin. Soft delete via status=archived
 */
router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const me = await assertFarmer(req);
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid product id', 400, 'VALIDATION_ERROR');

    const product = await Product.findById(id);
    if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
    if (me.role !== 'admin' && String(product.farmerId) !== String(req.user.id)) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    product.status = 'archived';
    await product.save();
    return ok(res, { message: 'Product archived successfully' });
  })
);

/**
 * (7) GET /api/v1/products/:id/reviews
 */
router.get(
  '/:id/reviews',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid product id', 400, 'VALIDATION_ERROR');

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const [total, reviews] = await Promise.all([
      Review.countDocuments({ productId: id, status: 'approved' }),
      Review.find({ productId: id, status: 'approved' })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('rating title comment images helpful verifiedPurchase consumerId createdAt')
        .populate('consumerId', 'profile.firstName profile.lastName profile.avatar'),
    ]);

    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { reviews }, { page, limit, total, pages });
  })
);

/**
 * (6) POST /api/v1/products/:id/reviews
 * Consumer only. Body: { rating, title?, comment?, orderId? }
 * Security: prevents duplicate review per consumer+product (unique index).
 */
router.post(
  '/:id/reviews',
  requireAuth,
  requireRole('consumer', 'admin'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid product id', 400, 'VALIDATION_ERROR');

    const { rating, title, comment, orderId } = req.body || {};
    const r = Number(rating);
    if (!Number.isFinite(r) || r < 1 || r > 5) throw new AppError('rating must be between 1 and 5', 400, 'VALIDATION_ERROR');
    if (title && String(title).length > 100) throw new AppError('title too long', 400, 'VALIDATION_ERROR');
    if (comment && String(comment).length > 1000) throw new AppError('comment too long', 400, 'VALIDATION_ERROR');

    const product = await Product.findById(id).select('farmerId');
    if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');

    // Optional: verify purchase
    const enforceVerifiedPurchase = String(process.env.ENFORCE_REVIEW_PURCHASE || 'false').toLowerCase() === 'true';
    let verifiedPurchase = false;
    let orderObjectId = null;

    if (orderId) {
      if (!isValidObjectId(orderId)) throw new AppError('Invalid orderId', 400, 'VALIDATION_ERROR');
      orderObjectId = orderId;
      const order = await Order.findOne({ _id: orderId, consumerId: req.user.id });
      verifiedPurchase = Boolean(order);
    }
    if (enforceVerifiedPurchase && !verifiedPurchase) throw new AppError('You can only review products you purchased', 403, 'FORBIDDEN');

    const review = await Review.create({
      orderId: orderObjectId,
      productId: id,
      farmerId: product.farmerId,
      consumerId: req.user.id,
      rating: r,
      title: title ? String(title).trim() : undefined,
      comment: comment ? String(comment) : undefined,
      verifiedPurchase,
      status: 'approved',
    }).catch((err) => {
      // Handle duplicate key for consumer+product
      if (err && err.code === 11000) throw new AppError('You already reviewed this product', 409, 'DUPLICATE_REVIEW');
      throw err;
    });

    // Update product rating summary (approved only)
    const [agg] = await Review.aggregate([
      { $match: { productId: new mongoose.Types.ObjectId(id), status: 'approved' } },
      { $group: { _id: '$productId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);

    await Product.findByIdAndUpdate(id, {
      'rating.average': agg ? Math.round(agg.avg * 10) / 10 : 0,
      'rating.count': agg ? agg.count : 0,
    });

    return res.status(201).json({ success: true, data: { review } });
  })
);

/**
 * (8) POST /api/v1/products/cart
 * Body: { productId, quantity }
 */
router.post(
  '/cart',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { productId, quantity } = req.body || {};
    if (!productId || !isValidObjectId(productId)) throw new AppError('Valid productId is required', 400, 'VALIDATION_ERROR');
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) throw new AppError('quantity must be > 0', 400, 'VALIDATION_ERROR');

    const product = await Product.findById(productId).select('name price quantity status');
    if (!product || product.status !== 'active') throw new AppError('Product not available', 400, 'PRODUCT_NOT_AVAILABLE');
    if (qty > product.quantity.available) throw new AppError('Insufficient stock', 400, 'INSUFFICIENT_STOCK');

    const cart = await Cart.findOne({ userId: req.user.id });
    if (!cart) {
      const created = await Cart.create({
        userId: req.user.id,
        items: [
          {
            productId,
            quantity: qty,
            unit: product.quantity.unit,
            priceSnapshot: product.price.amount,
            nameSnapshot: product.name,
          },
        ],
      });
      return ok(res, { cart: created });
    }

    const idx = cart.items.findIndex((i) => String(i.productId) === String(productId));
    if (idx >= 0) {
      cart.items[idx].quantity = qty; // replace quantity
      cart.items[idx].priceSnapshot = product.price.amount;
      cart.items[idx].nameSnapshot = product.name;
      cart.items[idx].unit = product.quantity.unit;
      cart.items[idx].addedAt = new Date();
    } else {
      cart.items.push({
        productId,
        quantity: qty,
        unit: product.quantity.unit,
        priceSnapshot: product.price.amount,
        nameSnapshot: product.name,
      });
    }

    await cart.save();
    return ok(res, { cart });
  })
);

/**
 * (9) GET /api/v1/products/cart
 */
router.get(
  '/cart',
  requireAuth,
  asyncHandler(async (req, res) => {
    const cart = await Cart.findOne({ userId: req.user.id }).populate('items.productId', 'name images price quantity status farmerId');
    return ok(res, { cart: cart || { userId: req.user.id, items: [] } });
  })
);

/**
 * (10) POST /api/v1/products/orders
 * Create order from cart (recommended) or direct items.
 *
 * Body:
 *  - items: [{ productId, quantity }] (optional; if omitted, uses cart)
 *  - shippingAddress: { street, city, state, zipCode, country? }
 *  - shippingMethod: standard|express|pickup
 *  - paymentMethod: online|cod|bank-transfer
 *
 * Rules:
 * - For now, order supports items from a SINGLE farmer (simple marketplace flow).
 */
router.post(
  '/orders',
  requireAuth,
  requireRole('consumer', 'admin'),
  asyncHandler(async (req, res) => {
    const { items, shippingAddress, shippingMethod, paymentMethod } = req.body || {};

    if (!paymentMethod || !['online', 'cod', 'bank-transfer'].includes(String(paymentMethod))) {
      throw new AppError('paymentMethod is required: online|cod|bank-transfer', 400, 'VALIDATION_ERROR');
    }
    if (!shippingAddress || typeof shippingAddress !== 'object') throw new AppError('shippingAddress is required', 400, 'VALIDATION_ERROR');
    const addr = shippingAddress;
    for (const k of ['street', 'city', 'state', 'zipCode']) {
      if (!addr[k] || !String(addr[k]).trim()) throw new AppError(`shippingAddress.${k} is required`, 400, 'VALIDATION_ERROR');
    }

    // Determine order items
    let orderItemsInput = items;
    if (!Array.isArray(orderItemsInput) || orderItemsInput.length === 0) {
      const cart = await Cart.findOne({ userId: req.user.id });
      if (!cart || cart.items.length === 0) throw new AppError('Cart is empty', 400, 'CART_EMPTY');
      orderItemsInput = cart.items.map((i) => ({ productId: String(i.productId), quantity: i.quantity }));
    }

    // Load all products, validate stock and same farmer
    const productIds = orderItemsInput.map((i) => i.productId);
    if (productIds.some((pid) => !isValidObjectId(pid))) throw new AppError('Invalid productId in items', 400, 'VALIDATION_ERROR');

    const products = await Product.find({ _id: { $in: productIds }, status: 'active' }).select('name farmerId price quantity status');
    if (products.length !== productIds.length) throw new AppError('One or more products are unavailable', 400, 'PRODUCT_NOT_AVAILABLE');

    const farmerId = String(products[0].farmerId);
    if (products.some((p) => String(p.farmerId) !== farmerId)) {
      throw new AppError('All items must be from the same farmer (single-order constraint)', 400, 'MULTI_FARMER_NOT_SUPPORTED');
    }

    const normalizedItems = orderItemsInput.map((i) => {
      const qty = Number(i.quantity);
      if (!Number.isFinite(qty) || qty <= 0) throw new AppError('quantity must be > 0', 400, 'VALIDATION_ERROR');
      const p = products.find((x) => String(x._id) === String(i.productId));
      if (!p) throw new AppError('Product not found', 400, 'PRODUCT_NOT_AVAILABLE');
      if (qty > p.quantity.available) throw new AppError(`Insufficient stock for ${p.name}`, 400, 'INSUFFICIENT_STOCK');
      return {
        productId: p._id,
        name: p.name,
        quantity: qty,
        unit: p.quantity.unit,
        price: p.price.amount,
        subtotal: Math.round(p.price.amount * qty * 100) / 100,
      };
    });

    const subtotal = normalizedItems.reduce((s, i) => s + i.subtotal, 0);
    const shipping = 0; // add later
    const tax = 0; // add later
    const discount = 0;
    const total = Math.round((subtotal + shipping + tax - discount) * 100) / 100;

    // Transactional stock decrement
    const session = await mongoose.startSession().catch(() => null);
    let createdOrder;
    try {
      if (session) session.startTransaction();

      for (const item of normalizedItems) {
        // eslint-disable-next-line no-await-in-loop
        const updated = await Product.findOneAndUpdate(
          { _id: item.productId, 'quantity.available': { $gte: item.quantity } },
          { $inc: { 'quantity.available': -item.quantity } },
          { new: true, session: session || undefined }
        );
        if (!updated) throw new AppError('Insufficient stock during checkout. Please retry.', 409, 'INSUFFICIENT_STOCK');
      }

      createdOrder = await Order.create(
        [
          {
            consumerId: req.user.id,
            farmerId,
            items: normalizedItems,
            pricing: { subtotal, shipping, tax, discount, total },
            shipping: { address: { ...addr, country: addr.country || 'India' }, method: shippingMethod || 'standard' },
            payment: { method: paymentMethod, status: paymentMethod === 'cod' ? 'pending' : 'processing' },
            status: 'pending',
            statusHistory: [{ status: 'pending', changedBy: req.user.id }],
          },
        ],
        { session: session || undefined }
      );

      if (session) await session.commitTransaction();
    } catch (e) {
      if (session) await session.abortTransaction().catch(() => {});
      throw e;
    } finally {
      if (session) session.endSession();
    }

    // Clear cart after successful order (best effort)
    await Cart.findOneAndUpdate({ userId: req.user.id }, { $set: { items: [] } }).catch(() => {});

    return res.status(201).json({ success: true, data: { order: createdOrder[0] } });
  })
);

/**
 * (11) GET /api/v1/products/orders
 * Get orders for current user:
 * - consumer sees their orders
 * - farmer sees orders where they are the farmer
 * - admin sees all orders (paginated)
 */
router.get(
  '/orders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const me = await User.findById(req.user.id).select('role isActive');
    if (!me || !me.isActive) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');

    const filter = {};
    if (me.role === 'consumer') filter.consumerId = req.user.id;
    else if (me.role === 'farmer') filter.farmerId = req.user.id;
    // admin sees all

    const [total, orders] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('consumerId', 'profile.firstName profile.lastName profile.avatar')
        .populate('farmerId', 'profile.firstName profile.lastName profile.avatar'),
    ]);

    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { orders }, { page, limit, total, pages });
  })
);

/**
 * (12) PUT /api/v1/products/orders/:id/status
 * Farmer owner/admin can update order status.
 * Body: { status, trackingNumber?, note? }
 */
router.put(
  '/orders/:id/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid order id', 400, 'VALIDATION_ERROR');

    const { status, trackingNumber, note } = req.body || {};
    const allowed = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'];
    if (!status || !allowed.includes(String(status))) throw new AppError(`status must be one of: ${allowed.join(', ')}`, 400, 'VALIDATION_ERROR');

    const me = await User.findById(req.user.id).select('role isActive');
    if (!me || !me.isActive) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');

    const order = await Order.findById(id);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

    const isOwnerFarmer = String(order.farmerId) === String(req.user.id);
    if (me.role !== 'admin' && !isOwnerFarmer) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    order.status = String(status);
    if (trackingNumber !== undefined) {
      if (trackingNumber && !validator.isLength(String(trackingNumber), { min: 3, max: 64 })) {
        throw new AppError('trackingNumber length must be 3..64', 400, 'VALIDATION_ERROR');
      }
      order.shipping.trackingNumber = trackingNumber ? String(trackingNumber) : null;
    }
    order.statusHistory.push({ status: String(status), changedBy: req.user.id, note: note ? String(note) : null });
    await order.save();

    return ok(res, { order });
  })
);

/**
 * -------------------------
 * Router error handler
 * -------------------------
 */
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[products routes error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
});

module.exports = { router };

