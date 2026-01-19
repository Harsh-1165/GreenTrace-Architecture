/**
 * File Upload & Media Handling
 * Mount: /api/v1/uploads
 *
 * Endpoints:
 * - POST /product-images  (auth: farmer/admin)   -> multiple images
 * - POST /avatar          (auth)                 -> single image
 * - POST /document        (auth)                 -> single pdf/image (for verification)
 * - POST /article-cover   (auth: expert/admin)   -> single image (square crop)
 * - DELETE /              (auth)                 -> { key } delete from storage
 */

const express = require('express');
const { requireAuth, requireRole, AppError } = require('../../auth');
const { upload, enforceTotalSize, handleFile, deleteStored } = require('../middleware/fileUpload');

const router = express.Router();

// Helpers
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ok = (res, data) => res.json({ success: true, data });

/**
 * Product images (multiple)
 */
router.post(
  '/product-images',
  requireAuth,
  requireRole('farmer', 'admin'),
  upload.array('files', 6),
  enforceTotalSize,
  asyncHandler(async (req, res) => {
    if (!req.files || req.files.length === 0) throw new AppError('No files uploaded', 400, 'NO_FILES');
    const uploads = [];
    for (const file of req.files) {
      // eslint-disable-next-line no-await-in-loop
      const stored = await handleFile(file, { folder: 'products', square: false });
      uploads.push(stored);
    }
    return ok(res, { uploads });
  })
);

/**
 * User avatar (single, square)
 */
router.post(
  '/avatar',
  requireAuth,
  upload.single('file'),
  enforceTotalSize,
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('No file uploaded', 400, 'NO_FILE');
    const stored = await handleFile(req.file, { folder: 'avatars', square: true });
    return ok(res, { upload: stored });
  })
);

/**
 * Document upload (pdf or image) for verification
 */
router.post(
  '/document',
  requireAuth,
  upload.single('file'),
  enforceTotalSize,
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('No file uploaded', 400, 'NO_FILE');
    const stored = await handleFile(req.file, { folder: 'documents', square: false });
    return ok(res, { upload: stored });
  })
);

/**
 * Article cover (single, square)
 */
router.post(
  '/article-cover',
  requireAuth,
  requireRole('expert', 'admin'),
  upload.single('file'),
  enforceTotalSize,
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('No file uploaded', 400, 'NO_FILE');
    const stored = await handleFile(req.file, { folder: 'articles', square: true });
    return ok(res, { upload: stored });
  })
);

/**
 * DELETE / (body: { key })
 */
router.delete(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { key } = req.body || {};
    if (!key) throw new AppError('key is required', 400, 'VALIDATION_ERROR');
    await deleteStored(key);
    return ok(res, { deleted: key });
  })
);

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[uploads error]', { path: req.originalUrl, method: req.method, code: err?.code, message: err?.message });
  const statusCode = err?.statusCode || 500;
  const code = err?.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong' : (err?.message || 'Error');
  return res.status(statusCode).json({ success: false, code, message });
});

module.exports = { router };

