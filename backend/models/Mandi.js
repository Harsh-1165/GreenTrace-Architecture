const mongoose = require('mongoose');

function getMandiModel() {
  try {
    return mongoose.model('Mandi');
  } catch {
    const schema = new mongoose.Schema(
      {
        name: { type: String, required: true, trim: true, index: true },
        city: { type: String, required: true, trim: true, index: true },
        state: { type: String, required: true, trim: true, index: true },
        code: { type: String, trim: true, index: true },
        coordinates: {
          type: { type: String, enum: ['Point'], default: 'Point' },
          coordinates: { type: [Number], default: undefined }, // [lng, lat]
        },
        contact: {
          phone: { type: String, trim: true },
          email: { type: String, trim: true },
        },
        categories: [{ type: String, trim: true, lowercase: true }],
      },
      { timestamps: true }
    );
    schema.index({ coordinates: '2dsphere' });
    schema.index({ city: 1, state: 1 });
    return mongoose.model('Mandi', schema);
  }
}

module.exports = { getMandiModel };

