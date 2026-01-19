const mongoose = require('mongoose');

/**
 * Shared User model getter.
 *
 * Your `auth.js` already defines a rich User schema. We reuse that model if it exists.
 * If not yet registered, we define a minimal compatible schema here (for routes that
 * need basic user fields + geo location).
 */
function getUserModel() {
  try {
    return mongoose.model('User');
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
        // GeoJSON Point
        location: {
          type: { type: String, enum: ['Point'], default: 'Point' },
          coordinates: { type: [Number], default: undefined }, // [lng, lat]
        },
        expertProfile: {
          specialization: [{ type: String }],
          rating: { type: Number, default: 0 },
        },
        isActive: { type: Boolean, default: true, index: true },
      },
      { timestamps: true }
    );

    userSchema.index({ location: '2dsphere' });
    return mongoose.model('User', userSchema);
  }
}

module.exports = { getUserModel };

