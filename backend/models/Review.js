const mongoose = require('mongoose');

function getReviewModel() {
  try {
    return mongoose.model('Review');
  } catch {
    const reviewSchema = new mongoose.Schema(
      {
        orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, index: true },
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
        farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        consumerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        rating: { type: Number, required: true, min: 1, max: 5, index: true },
        title: { type: String, trim: true, maxlength: 100 },
        comment: { type: String, maxlength: 1000 },
        images: [{ type: String }],
        helpful: { type: Number, default: 0, min: 0 },
        verifiedPurchase: { type: Boolean, default: false, index: true },
        status: { type: String, enum: ['pending', 'approved', 'rejected', 'flagged'], default: 'approved', index: true },
        moderationNote: { type: String, default: null },
      },
      { timestamps: true }
    );

    reviewSchema.index({ productId: 1, createdAt: -1 });
    reviewSchema.index({ farmerId: 1, createdAt: -1 });
    reviewSchema.index({ consumerId: 1, createdAt: -1 });
    // Prevent duplicate review per consumer+product
    reviewSchema.index({ consumerId: 1, productId: 1 }, { unique: true });

    return mongoose.model('Review', reviewSchema);
  }
}

module.exports = { getReviewModel };

