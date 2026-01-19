const mongoose = require('mongoose');

function getPriceAlertModel() {
  try {
    return mongoose.model('PriceAlert');
  } catch {
    const schema = new mongoose.Schema(
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        crop: { type: String, required: true, trim: true, index: true },
        mandiId: { type: mongoose.Schema.Types.ObjectId, ref: 'Mandi', required: true, index: true },
        threshold: { type: Number, required: true, min: 0 },
        direction: { type: String, enum: ['above', 'below'], default: 'below' },
        unit: { type: String, enum: ['quintal', 'kg', 'ton'], default: 'quintal' },
        currency: { type: String, enum: ['INR', 'USD'], default: 'INR' },
        channel: { type: String, enum: ['email', 'sms', 'both'], default: 'email' },
        active: { type: Boolean, default: true, index: true },
        lastNotifiedAt: { type: Date, default: null },
      },
      { timestamps: true }
    );

    schema.index({ userId: 1, mandiId: 1, crop: 1 }, { unique: true });
    return mongoose.model('PriceAlert', schema);
  }
}

module.exports = { getPriceAlertModel };

