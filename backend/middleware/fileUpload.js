const fs = require('fs');
const path = require('path');
const multer = require('multer');
const sharp = require('sharp');
const mime = require('mime-types');
const { AppError } = require('./validators');

// Optional S3 support (only used if STORAGE_PROVIDER=s3 and creds provided)
let S3Client;
let s3;
try {
  // eslint-disable-next-line global-require
  ({ S3Client } = require('@aws-sdk/client-s3'));
} catch {
  S3Client = null;
}

const STORAGE_PROVIDER = (process.env.STORAGE_PROVIDER || 'local').toLowerCase(); // local | s3
const LOCAL_UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const LOCAL_BASE_URL = process.env.LOCAL_UPLOAD_BASE_URL || 'http://localhost:6000/uploads';

// Limits
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB per file
const MAX_TOTAL_SIZE = 50 * 1024 * 1024; // 50MB per request

// Allowed mime types
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'application/pdf'];

// Ensure upload root for local storage
if (STORAGE_PROVIDER === 'local' && !fs.existsSync(LOCAL_UPLOAD_ROOT)) {
  fs.mkdirSync(LOCAL_UPLOAD_ROOT, { recursive: true });
}

// Init S3 client if requested
if (STORAGE_PROVIDER === 's3') {
  if (!S3Client) {
    throw new Error('AWS SDK not installed. Install @aws-sdk/client-s3 or set STORAGE_PROVIDER=local');
  }
  const { AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET } = process.env;
  if (!AWS_REGION || !AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_S3_BUCKET) {
    throw new Error('Missing AWS config for S3 (AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET)');
  }
  s3 = new S3Client({ region: AWS_REGION, credentials: { accessKeyId: AWS_ACCESS_KEY_ID, secretAccessKey: AWS_SECRET_ACCESS_KEY } });
}

// Multer config (memory storage to allow Sharp and validation)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new AppError('Invalid file type. Allowed: jpg, png, pdf', 400, 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
});

/**
 * Middleware to enforce total size across all files in a request.
 */
function enforceTotalSize(req, _res, next) {
  const files = req.files || (req.file ? [req.file] : []);
  const total = files.reduce((sum, f) => sum + (f.size || 0), 0);
  if (total > MAX_TOTAL_SIZE) {
    return next(new AppError('Total upload size exceeds 50MB', 400, 'PAYLOAD_TOO_LARGE'));
  }
  return next();
}

/**
 * Process image buffer with Sharp (resize and compress).
 * - For avatars and article cover: 512x512 crop to square.
 * - For product images: max width 1280, auto height.
 */
async function processImage(buffer, { square = false }) {
  let pipeline = sharp(buffer).rotate();
  if (square) {
    pipeline = pipeline.resize(512, 512, { fit: 'cover' });
  } else {
    pipeline = pipeline.resize({ width: 1280, withoutEnlargement: true });
  }
  return pipeline.jpeg({ quality: 80 }).toBuffer();
}

/**
 * Save file to local filesystem.
 */
async function saveLocal(buffer, key) {
  const dest = path.join(LOCAL_UPLOAD_ROOT, key);
  await fs.promises.mkdir(path.dirname(dest), { recursive: true });
  await fs.promises.writeFile(dest, buffer);
  return {
    url: `${LOCAL_BASE_URL}/${key.replace(/\\/g, '/')}`,
    key,
  };
}

/**
 * Save file to S3.
 */
async function saveS3(buffer, key, contentType) {
  const bucket = process.env.AWS_S3_BUCKET;
  const params = {
    Bucket: bucket,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    ACL: 'public-read', // adjust as needed
  };
  const { PutObjectCommand } = require('@aws-sdk/client-s3'); // lazy load command
  await s3.send(new PutObjectCommand(params));
  const base = process.env.AWS_S3_BASE_URL || `https://${bucket}.s3.amazonaws.com`;
  return { url: `${base}/${key}`, key };
}

/**
 * Delete file from storage.
 */
async function deleteStored(key) {
  if (STORAGE_PROVIDER === 'local') {
    const filePath = path.join(LOCAL_UPLOAD_ROOT, key);
    if (fs.existsSync(filePath)) await fs.promises.unlink(filePath).catch(() => {});
    return;
  }
  if (STORAGE_PROVIDER === 's3') {
    const bucket = process.env.AWS_S3_BUCKET;
    const { DeleteObjectCommand } = require('@aws-sdk/client-s3'); // lazy load
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch(() => {});
  }
}

/**
 * Generic handler to store a single file (image or pdf), optimize if image.
 */
async function handleFile(file, opts = {}) {
  const ext = mime.extension(file.mimetype);
  const key = `${opts.folder || 'misc'}/${Date.now()}-${Math.random().toString(16).slice(2)}.${ext}`;

  let buffer = file.buffer;
  const isImage = file.mimetype.startsWith('image/');
  if (isImage) {
    buffer = await processImage(file.buffer, { square: opts.square });
  }

  if (STORAGE_PROVIDER === 's3') {
    return saveS3(buffer, key, isImage ? 'image/jpeg' : file.mimetype);
  }
  return saveLocal(buffer, key);
}

module.exports = {
  upload,
  enforceTotalSize,
  handleFile,
  deleteStored,
  MAX_FILE_SIZE,
  MAX_TOTAL_SIZE,
  ALLOWED_MIME,
  STORAGE_PROVIDER,
};

