const crypto = require('crypto');

function formatSuccess(data, meta) {
  return { success: true, ...(meta ? { meta } : {}), data };
}

function formatError(message, code = 'ERROR') {
  return { success: false, code, message };
}

function pagination(req, { maxLimit = 100, defaultLimit = 20 } = {}) {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(maxLimit, Math.max(1, Number(req.query.limit || defaultLimit)));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function formatDate(date) {
  return new Date(date).toISOString();
}

// Haversine distance (km)
function haversineDistance({ lat1, lng1, lat2, lng2 }) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function isEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').toLowerCase());
}

function validatePasswordStrength(pwd) {
  if (typeof pwd !== 'string') return false;
  const hasUpper = /[A-Z]/.test(pwd);
  const hasLower = /[a-z]/.test(pwd);
  const hasNumber = /[0-9]/.test(pwd);
  const hasSymbol = /[^A-Za-z0-9]/.test(pwd);
  return pwd.length >= 8 && hasUpper && hasLower && hasNumber && hasSymbol;
}

function randomString(bytes = 24) {
  return crypto.randomBytes(bytes).toString('hex');
}

module.exports = {
  formatSuccess,
  formatError,
  pagination,
  formatDate,
  haversineDistance,
  isEmail,
  validatePasswordStrength,
  randomString,
};

