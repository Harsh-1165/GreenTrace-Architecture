const mongoose = require('mongoose');
const validator = require('validator');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id));

function requireString(value, fieldName, { min = 1, max } = {}) {
  if (value === undefined || value === null) throw new AppError(`${fieldName} is required`, 400, 'VALIDATION_ERROR');
  const s = String(value).trim();
  if (s.length < min) throw new AppError(`${fieldName} must be at least ${min} characters`, 400, 'VALIDATION_ERROR');
  if (max !== undefined && s.length > max) throw new AppError(`${fieldName} cannot exceed ${max} characters`, 400, 'VALIDATION_ERROR');
  return s;
}

function requireNumber(value, fieldName, { min, max } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new AppError(`${fieldName} must be a number`, 400, 'VALIDATION_ERROR');
  if (min !== undefined && n < min) throw new AppError(`${fieldName} must be >= ${min}`, 400, 'VALIDATION_ERROR');
  if (max !== undefined && n > max) throw new AppError(`${fieldName} must be <= ${max}`, 400, 'VALIDATION_ERROR');
  return n;
}

function requireEmail(value, fieldName = 'email') {
  const s = requireString(value, fieldName, { min: 3, max: 254 }).toLowerCase();
  if (!validator.isEmail(s)) throw new AppError(`Valid ${fieldName} is required`, 400, 'VALIDATION_ERROR');
  return s;
}

function requireLatLng(lat, lng) {
  const la = Number(lat);
  const lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
    throw new AppError('Invalid lat/lng', 400, 'VALIDATION_ERROR');
  }
  return { lat: la, lng: lo };
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  AppError,
  asyncHandler,
  isValidObjectId,
  requireString,
  requireNumber,
  requireEmail,
  requireLatLng,
  escapeRegExp,
};

