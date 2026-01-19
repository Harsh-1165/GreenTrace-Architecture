const mongoose = require('mongoose');

function getMandiPriceModel() {
  try {
    return mongoose.model('MandiPrice');
  } catch {
    const schema = new mongoose.Schema(
      {
        mandiId: { type: mongoose.Schema.Types.ObjectId, ref: 'Mandi', required: true, index: true },
        crop: { type: String, required: true, trim: true, index: true },
        variety: { type: String, trim: true },
        arrivalQty: { type: Number, default: 0, min: 0 }, // tonnes or quintals
        minPrice: { type: Number, required: true, min: 0 },
        maxPrice: { type: Number, required: true, min: 0 },
        modalPrice: { type: Number, required: true, min: 0 },
        unit: { type: String, enum: ['quintal', 'kg', 'ton'], default: 'quintal' },
        currency: { type: String, enum: ['INR', 'USD'], default: 'INR' },
        trend: { type: String, enum: ['up', 'down', 'stable'], default: 'stable', index: true },
        changePct: { type: Number, default: 0 },
        source: { type: String, default: 'manual' },
        recordedAt: { type: Date, required: true, index: true, default: Date.now },
      },
      { timestamps: true }
    );

    schema.index({ crop: 1, recordedAt: -1 });
    schema.index({ mandiId: 1, recordedAt: -1 });
    schema.index({ crop: 1, mandiId: 1, recordedAt: -1 });

    return mongoose.model('MandiPrice', schema);
  }
}

module.exports = { getMandiPriceModel };

