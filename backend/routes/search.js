/**
 * Search & Filtering Engine
 * Mount: /api/v1/search
 *
 * Index recommendations (create once in your models/DB):
 * - Products: text index on { name: "text", description: "text", tags: "text" }, indexes on price.amount, quality.grade, rating.average, location.city/state, farmerId, status, createdAt
 * - AdvisoryQuestion: text index on { title, description, tags }, indexes on category, status, createdAt, views, upvotes
 * - Users (experts/farmers): text index on { 'profile.firstName', 'profile.lastName', 'expertProfile.specialization' }, indexes on role, profile.verified, profile.address.city/state, rating, createdAt
 * - Articles (if used): text index on { title, content, tags }, indexes on status, publishedAt
 *
 * Sorting options:
 * - newest, price-asc, price-desc, rating, trending (views+favorites/answers/upvotes), relevance (textScore)
 *
 * Facets returned for products:
 * - price ranges, grades, availability, verification, rating buckets
 */

const express = require('express');
const mongoose = require('mongoose');
const { getUserModel } = require('../models/User');
const { getAdvisoryQuestionModel } = require('../models/AdvisoryQuestion');

const router = express.Router();

// Lazy model getters (fallback minimal schemas if not registered)
function getModelOrDefine(name, factory) {
  try {
    return mongoose.model(name);
  } catch {
    return mongoose.model(name, factory());
  }
}

const Product = getModelOrDefine('Product', () => new mongoose.Schema({}));
const Article = getModelOrDefine('Article', () => {
  const schema = new mongoose.Schema(
    {
      title: String,
      content: String,
      tags: [String],
      status: { type: String, default: 'published' },
      publishedAt: Date,
    },
    { timestamps: true }
  );
  schema.index({ title: 'text', content: 'text', tags: 'text' });
  return schema;
});
const AdvisoryQuestion = getAdvisoryQuestionModel();
const User = getUserModel();

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ok = (res, data, meta) => res.json({ success: true, ...(meta ? { meta } : {}), data });
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id));
const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parsePagination(req, maxLimit = 50, defaultLimit = 20) {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(maxLimit, Math.max(1, Number(req.query.limit || defaultLimit)));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

/**
 * Products search with facets
 * GET /api/v1/search/products
 * Query:
 *  q, crop (category), grade, minPrice, maxPrice, verified, city, state, ratingMin, availability (in|pre), sort
 */
router.get(
  '/products',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req, 100, 20);

    const match = { status: 'active' };
    if (req.query.crop) match.category = String(req.query.crop);
    if (req.query.grade) match['quality.grade'] = String(req.query.grade);
    if (req.query.verified !== undefined) match['farmerProfile.verified'] = String(req.query.verified).toLowerCase() === 'true';
    if (req.query.city) match['location.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
    if (req.query.state) match['location.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');
    if (req.query.ratingMin) match['rating.average'] = { $gte: Number(req.query.ratingMin) };
    if (req.query.availability === 'in') match['quantity.available'] = { $gt: 0 };
    if (req.query.availability === 'pre') match.status = 'draft';

    if (req.query.minPrice || req.query.maxPrice) {
      match['price.amount'] = {};
      if (req.query.minPrice) match['price.amount'].$gte = Number(req.query.minPrice);
      if (req.query.maxPrice) match['price.amount'].$lte = Number(req.query.maxPrice);
    }

    let sortBy = { createdAt: -1 };
    const sort = String(req.query.sort || 'newest');
    const sortMap = {
      newest: { createdAt: -1 },
      'price-asc': { 'price.amount': 1 },
      'price-desc': { 'price.amount': -1 },
      rating: { 'rating.average': -1, 'rating.count': -1 },
      trending: { views: -1, favorites: -1 },
      relevance: { score: { $meta: 'textScore' } },
    };
    if (sortMap[sort]) sortBy = sortMap[sort];

    const textStage = req.query.q ? [{ $match: { $text: { $search: String(req.query.q) } } }, { $addFields: { score: { $meta: 'textScore' } } }] : [];

    const pipeline = [
      ...textStage,
      { $match: match },
      {
        $facet: {
          items: [
            { $sort: sortBy },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                name: 1,
                category: 1,
                images: 1,
                price: 1,
                quantity: 1,
                quality: 1,
                location: 1,
                rating: 1,
                status: 1,
                views: 1,
                favorites: 1,
                score: 1,
              },
            },
          ],
          total: [{ $count: 'count' }],
          facets: [
            {
              $group: {
                _id: null,
                grades: { $addToSet: '$quality.grade' },
                availability: {
                  $push: {
                    available: '$quantity.available',
                    total: '$quantity.total',
                  },
                },
                priceMin: { $min: '$price.amount' },
                priceMax: { $max: '$price.amount' },
                ratings: { $addToSet: '$rating.average' },
              },
            },
          ],
          priceBuckets: [
            {
              $bucket: {
                groupBy: '$price.amount',
                boundaries: [0, 50, 100, 200, 500, 1000, 5000, 10000],
                default: '10000+',
                output: { count: { $sum: 1 } },
              },
            },
          ],
          gradeBuckets: [
            { $group: { _id: '$quality.grade', count: { $sum: 1 } } },
          ],
        },
      },
      {
        $project: {
          items: 1,
          total: { $arrayElemAt: ['$total.count', 0] },
          facets: { $arrayElemAt: ['$facets', 0] },
          priceBuckets: 1,
          gradeBuckets: 1,
        },
      },
    ];

    const [result] = await Product.aggregate(pipeline);
    const total = result?.total || 0;
    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { products: result?.items || [], facets: result?.facets || {}, priceBuckets: result?.priceBuckets || [], gradeBuckets: result?.gradeBuckets || [] }, { page, limit, total, pages });
  })
);

/**
 * Questions search
 * GET /api/v1/search/questions
 */
router.get(
  '/questions',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req, 50, 20);
    const match = {};
    if (req.query.category) match.category = String(req.query.category);
    if (req.query.crop) match.crop = new RegExp(`^${escapeRegExp(String(req.query.crop).trim())}$`, 'i');
    if (req.query.state) match['location.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');
    if (req.query.city) match['location.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
    if (req.query.status) match.status = String(req.query.status);

    const textStage = req.query.q ? [{ $match: { $text: { $search: String(req.query.q) } } }, { $addFields: { score: { $meta: 'textScore' } } }] : [];

    const sort = String(req.query.sort || 'trending');
    const sortMap = {
      newest: { createdAt: -1 },
      trending: { views: -1, upvotes: -1, answersCount: -1 },
      relevance: { score: { $meta: 'textScore' } },
    };
    const sortBy = sortMap[sort] || sortMap.trending;

    const [total, questions] = await Promise.all([
      AdvisoryQuestion.countDocuments({ ...(textStage.length ? {} : match), ...(textStage.length ? {} : match) }),
      AdvisoryQuestion.aggregate([
        ...textStage,
        { $match: match },
        { $sort: sortBy },
        { $skip: skip },
        { $limit: limit },
      ]),
    ]);

    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { questions }, { page, limit, total, pages });
  })
);

/**
 * Articles search
 * GET /api/v1/search/articles
 */
router.get(
  '/articles',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req, 50, 20);
    const match = { status: 'published' };
    if (req.query.tag) match.tags = String(req.query.tag).toLowerCase();
    const textStage = req.query.q ? [{ $match: { $text: { $search: String(req.query.q) } } }, { $addFields: { score: { $meta: 'textScore' } } }] : [];
    const sort = String(req.query.sort || 'newest');
    const sortMap = {
      newest: { publishedAt: -1 },
      relevance: { score: { $meta: 'textScore' } },
    };
    const sortBy = sortMap[sort] || sortMap.newest;

    const [total, articles] = await Promise.all([
      Article.countDocuments(match),
      Article.aggregate([...textStage, { $match: match }, { $sort: sortBy }, { $skip: skip }, { $limit: limit }]),
    ]);
    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { articles }, { page, limit, total, pages });
  })
);

/**
 * Experts search
 * GET /api/v1/search/experts
 */
router.get(
  '/experts',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req, 50, 20);
    const match = { role: 'expert', isActive: true };
    if (req.query.specialization) match['expertProfile.specialization'] = String(req.query.specialization);
    if (req.query.city) match['profile.address.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
    if (req.query.state) match['profile.address.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');
    if (req.query.verified !== undefined) match['profile.verified'] = String(req.query.verified).toLowerCase() === 'true';
    if (req.query.ratingMin) match['expertProfile.rating'] = { $gte: Number(req.query.ratingMin) };

    const textStage = req.query.q
      ? [
          {
            $match: {
              $text: {
                $search: String(req.query.q),
              },
            },
          },
          { $addFields: { score: { $meta: 'textScore' } } },
        ]
      : [];

    const sort = String(req.query.sort || 'relevance');
    const sortMap = {
      relevance: { score: { $meta: 'textScore' } },
      newest: { createdAt: -1 },
      rating: { 'expertProfile.rating': -1 },
    };
    const sortBy = sortMap[sort] || sortMap.relevance;

    const [total, experts] = await Promise.all([
      User.countDocuments({ ...match }),
      User.aggregate([...textStage, { $match: match }, { $sort: sortBy }, { $skip: skip }, { $limit: limit }]),
    ]);

    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { experts }, { page, limit, total, pages });
  })
);

/**
 * Combined search (products + questions) optional
 * GET /api/v1/search/all?q=
 */
router.get(
  '/all',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return ok(res, { products: [], questions: [] });

    const products = await Product.find({ $text: { $search: q } }, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } })
      .limit(5);
    const questions = await AdvisoryQuestion.find({ $text: { $search: q } }, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } })
      .limit(5);

    return ok(res, { products, questions });
  })
);

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[search error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
});

module.exports = { router };

