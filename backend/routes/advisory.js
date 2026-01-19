/**
 * GreenTrace - Crop Advisory API
 * --------------------------------
 * Mount at: /api/v1/advisory
 *
 * Endpoints:
 * 1) POST   /questions                  - Create question (farmer/consumer)
 * 2) GET    /questions                  - List questions (filters/search/pagination)
 * 3) GET    /questions/:id              - Question details (+ view count)
 * 4) PUT    /questions/:id              - Update question (owner or admin)
 * 5) DELETE /questions/:id              - Delete question (owner or admin)
 * 6) POST   /questions/:id/answers      - Create answer (expert only)
 * 7) GET    /questions/:id/answers      - List answers
 * 8) PUT    /answers/:id                - Update answer (expert owner or admin)
 * 9) DELETE /answers/:id                - Delete answer (expert owner or admin)
 * 10) POST  /answers/:id/helpful        - Mark answer helpful (auth)
 * 11) GET   /experts                    - Find experts by specialization/location
 * 12) GET   /categories                 - List categories
 *
 * Features:
 * - Role-based permissions
 * - Question categorization
 * - Search/filter by location/status/category
 * - Trending (views + upvotes)
 * - Notifications when an answer is posted
 */

const express = require('express');
const mongoose = require('mongoose');
const validator = require('validator');
const { requireAuth, requireRole, AppError } = require('../../auth');
const { getUserModel } = require('../models/User');
const { getNotificationModel } = require('../models/Notification');
const { getAdvisoryQuestionModel } = require('../models/AdvisoryQuestion');
const { getAdvisoryAnswerModel } = require('../models/AdvisoryAnswer');

const router = express.Router();

const User = getUserModel();
const Notification = getNotificationModel();
const AdvisoryQuestion = getAdvisoryQuestionModel();
const AdvisoryAnswer = getAdvisoryAnswerModel();

/**
 * Utils
 */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ok = (res, data, meta) => res.json({ success: true, ...(meta ? { meta } : {}), data });
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id));
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

async function notify(userId, payload) {
  if (!userId) return;
  await Notification.create({ userId, ...payload }).catch(() => {});
}

/**
 * (1) POST /questions - create question
 */
router.post(
  '/questions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { title, description, category, crop, tags, priority, city, state, lat, lng } = req.body || {};
    if (!title || !String(title).trim()) throw new AppError('title is required', 400, 'VALIDATION_ERROR');
    if (!description || String(description).length < 10) throw new AppError('description must be at least 10 characters', 400, 'VALIDATION_ERROR');
    if (!category) throw new AppError('category is required', 400, 'VALIDATION_ERROR');

    const tagList =
      typeof tags === 'string'
        ? tags
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
        : [];

    let coordinates;
    if (lat !== undefined && lng !== undefined) {
      const la = Number(lat);
      const lo = Number(lng);
      if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
        throw new AppError('Invalid lat/lng', 400, 'VALIDATION_ERROR');
      }
      coordinates = [lo, la];
    }

    const q = await AdvisoryQuestion.create({
      askedBy: req.user.id,
      role: req.user.role,
      title: String(title).trim(),
      description: String(description),
      category,
      crop: crop ? String(crop).trim() : undefined,
      tags: tagList,
      priority: priority || 'medium',
      location: {
        city: city ? String(city).trim() : undefined,
        state: state ? String(state).trim() : undefined,
        coordinates: coordinates ? { type: 'Point', coordinates } : undefined,
      },
      status: 'pending',
    });

    return res.status(201).json({ success: true, data: { question: q } });
  })
);

/**
 * (2) GET /questions - list with filters/search
 * Filters: category, status, crop, city, state, assignedExpert, role
 * Search: q (text)
 * Sort: newest (default), trending (views+upvotes), priority
 */
router.get(
  '/questions',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req);
    const filter = {};

    if (req.query.category) filter.category = String(req.query.category);
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.crop) filter.crop = new RegExp(`^${escapeRegExp(String(req.query.crop).trim())}$`, 'i');
    if (req.query.city) filter['location.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
    if (req.query.state) filter['location.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');
    if (req.query.assignedExpert && isValidObjectId(req.query.assignedExpert)) filter.assignedExpert = req.query.assignedExpert;
    if (req.query.role) filter.role = String(req.query.role);

    let query = AdvisoryQuestion.find(filter);
    if (req.query.q) query = AdvisoryQuestion.find({ ...filter, $text: { $search: String(req.query.q) } });

    const sort = String(req.query.sort || 'newest');
    const sortMap = {
      newest: { createdAt: -1 },
      trending: { views: -1, upvotes: -1, answersCount: -1 },
      priority: { priority: -1, createdAt: -1 },
    };
    const sortBy = sortMap[sort] || sortMap.newest;

    const [total, questions] = await Promise.all([
      AdvisoryQuestion.countDocuments(req.query.q ? { ...filter, $text: { $search: String(req.query.q) } } : filter),
      query
        .sort(sortBy)
        .skip(skip)
        .limit(limit)
        .select('-__v')
        .populate('askedBy', 'profile.firstName profile.lastName profile.avatar role')
        .populate('assignedExpert', 'profile.firstName profile.lastName profile.avatar role'),
    ]);

    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { questions }, { page, limit, total, pages });
  })
);

/**
 * (3) GET /questions/:id - details + increment views
 */
router.get(
  '/questions/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid question id', 400, 'VALIDATION_ERROR');
    const q = await AdvisoryQuestion.findByIdAndUpdate(id, { $inc: { views: 1 } }, { new: true })
      .populate('askedBy', 'profile.firstName profile.lastName profile.avatar role')
      .populate('assignedExpert', 'profile.firstName profile.lastName profile.avatar role');
    if (!q) throw new AppError('Question not found', 404, 'NOT_FOUND');
    return ok(res, { question: q });
  })
);

/**
 * (4) PUT /questions/:id - owner or admin
 */
router.put(
  '/questions/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid question id', 400, 'VALIDATION_ERROR');

    const q = await AdvisoryQuestion.findById(id);
    if (!q) throw new AppError('Question not found', 404, 'NOT_FOUND');
    const isOwner = String(q.askedBy) === String(req.user.id);
    if (!isOwner && req.user.role !== 'admin') throw new AppError('Forbidden', 403, 'FORBIDDEN');

    const body = req.body || {};
    const fields = ['title', 'description', 'category', 'crop', 'status', 'priority', 'assignedExpert'];
    for (const f of fields) {
      if (body[f] !== undefined) q[f] = body[f];
    }
    if (body.tags !== undefined) {
      q.tags = String(body.tags)
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    }
    if (body.city !== undefined) q.location.city = body.city ? String(body.city).trim() : undefined;
    if (body.state !== undefined) q.location.state = body.state ? String(body.state).trim() : undefined;
    if (body.lat !== undefined && body.lng !== undefined) {
      const la = Number(body.lat);
      const lo = Number(body.lng);
      if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
        throw new AppError('Invalid lat/lng', 400, 'VALIDATION_ERROR');
      }
      q.location.coordinates = { type: 'Point', coordinates: [lo, la] };
    }

    await q.save();
    return ok(res, { question: q });
  })
);

/**
 * (5) DELETE /questions/:id - owner or admin
 */
router.delete(
  '/questions/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid question id', 400, 'VALIDATION_ERROR');
    const q = await AdvisoryQuestion.findById(id);
    if (!q) throw new AppError('Question not found', 404, 'NOT_FOUND');
    const isOwner = String(q.askedBy) === String(req.user.id);
    if (!isOwner && req.user.role !== 'admin') throw new AppError('Forbidden', 403, 'FORBIDDEN');

    await q.deleteOne();
    await AdvisoryAnswer.deleteMany({ questionId: id });
    return ok(res, { message: 'Question deleted' });
  })
);

/**
 * (6) POST /questions/:id/answers - expert only
 */
router.post(
  '/questions/:id/answers',
  requireAuth,
  requireRole('expert', 'admin'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid question id', 400, 'VALIDATION_ERROR');
    const { content, resources } = req.body || {};
    if (!content || String(content).length < 5) throw new AppError('content is required', 400, 'VALIDATION_ERROR');

    const question = await AdvisoryQuestion.findById(id);
    if (!question) throw new AppError('Question not found', 404, 'NOT_FOUND');

    const answer = await AdvisoryAnswer.create({
      questionId: id,
      expertId: req.user.id,
      content: String(content),
      resources: Array.isArray(resources) ? resources : [],
    });

    question.answersCount += 1;
    question.status = 'answered';
    await question.save();

    await notify(question.askedBy, {
      type: 'answer',
      title: 'New answer received',
      message: `Your question "${question.title}" has a new answer.`,
      link: `/advisory/questions/${question._id}`,
    });

    return res.status(201).json({ success: true, data: { answer } });
  })
);

/**
 * (7) GET /questions/:id/answers
 */
router.get(
  '/questions/:id/answers',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid question id', 400, 'VALIDATION_ERROR');
    const { page, limit, skip } = parsePagination(req);

    const [total, answers] = await Promise.all([
      AdvisoryAnswer.countDocuments({ questionId: id }),
      AdvisoryAnswer.find({ questionId: id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('expertId', 'profile.firstName profile.lastName profile.avatar role'),
    ]);
    const pages = Math.ceil(total / limit) || 1;
    return ok(res, { answers }, { page, limit, total, pages });
  })
);

/**
 * (8) PUT /answers/:id - expert owner or admin
 */
router.put(
  '/answers/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid answer id', 400, 'VALIDATION_ERROR');
    const ans = await AdvisoryAnswer.findById(id);
    if (!ans) throw new AppError('Answer not found', 404, 'NOT_FOUND');
    const isOwner = String(ans.expertId) === String(req.user.id);
    if (!isOwner && req.user.role !== 'admin') throw new AppError('Forbidden', 403, 'FORBIDDEN');

    const { content, resources, isAccepted, rating } = req.body || {};
    if (content !== undefined) {
      if (!String(content).trim()) throw new AppError('content cannot be empty', 400, 'VALIDATION_ERROR');
      ans.content = String(content);
    }
    if (resources !== undefined && !Array.isArray(resources)) throw new AppError('resources must be array', 400, 'VALIDATION_ERROR');
    if (resources !== undefined) ans.resources = resources;
    if (isAccepted !== undefined) ans.isAccepted = Boolean(isAccepted);
    if (rating && rating.score !== undefined) {
      const s = Number(rating.score);
      if (!Number.isFinite(s) || s < 1 || s > 5) throw new AppError('rating.score must be 1-5', 400, 'VALIDATION_ERROR');
      ans.rating = { score: s, ratedBy: req.user.id };
    }

    await ans.save();
    return ok(res, { answer: ans });
  })
);

/**
 * (9) DELETE /answers/:id - expert owner or admin
 */
router.delete(
  '/answers/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid answer id', 400, 'VALIDATION_ERROR');
    const ans = await AdvisoryAnswer.findById(id);
    if (!ans) throw new AppError('Answer not found', 404, 'NOT_FOUND');
    const isOwner = String(ans.expertId) === String(req.user.id);
    if (!isOwner && req.user.role !== 'admin') throw new AppError('Forbidden', 403, 'FORBIDDEN');

    await ans.deleteOne();
    await AdvisoryQuestion.findByIdAndUpdate(ans.questionId, { $inc: { answersCount: -1 } });
    return ok(res, { message: 'Answer deleted' });
  })
);

/**
 * (10) POST /answers/:id/helpful - mark helpful
 */
router.post(
  '/answers/:id/helpful',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw new AppError('Invalid answer id', 400, 'VALIDATION_ERROR');
    const ans = await AdvisoryAnswer.findById(id);
    if (!ans) throw new AppError('Answer not found', 404, 'NOT_FOUND');

    const already = ans.helpfulBy.some((u) => String(u) === String(req.user.id));
    if (!already) {
      ans.helpfulBy.push(req.user.id);
      ans.helpful += 1;
      await ans.save();
    }
    return ok(res, { answer: ans });
  })
);

/**
 * (11) GET /experts - find experts by specialization/location
 * Query: specialization, city, state
 */
router.get(
  '/experts',
  asyncHandler(async (req, res) => {
    const filter = { role: 'expert', isActive: true };
    if (req.query.specialization) filter['expertProfile.specialization'] = String(req.query.specialization);
    if (req.query.city) filter['profile.address.city'] = new RegExp(`^${escapeRegExp(String(req.query.city).trim())}$`, 'i');
    if (req.query.state) filter['profile.address.state'] = new RegExp(`^${escapeRegExp(String(req.query.state).trim())}$`, 'i');
    const experts = await User.find(filter).select('profile firstName lastName expertProfile rating');
    return ok(res, { experts });
  })
);

/**
 * (12) GET /categories
 */
router.get('/categories', (_req, res) => {
  const categories = [
    'crop-management',
    'pest-control',
    'disease-management',
    'soil-health',
    'irrigation',
    'harvesting',
    'post-harvest',
    'fertilizer',
    'organic-farming',
    'market-linkage',
    'other',
  ];
  return ok(res, { categories });
});

/**
 * Router-level error handler
 */
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[advisory error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
});

module.exports = { router };

