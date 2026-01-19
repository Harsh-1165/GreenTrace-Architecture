const mongoose = require('mongoose');

function getAdvisoryQuestionModel() {
  try {
    return mongoose.model('AdvisoryQuestion');
  } catch {
    const schema = new mongoose.Schema(
      {
        questionNumber: { type: String, unique: true, index: true },
        askedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        role: { type: String, enum: ['farmer', 'consumer', 'expert', 'admin'], required: true },
        title: { type: String, required: true, maxlength: 200, trim: true },
        description: { type: String, required: true, maxlength: 4000 },
        category: {
          type: String,
          enum: [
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
          ],
          required: true,
          index: true,
        },
        crop: { type: String, trim: true, index: true },
        tags: [{ type: String, lowercase: true, trim: true }],
        location: {
          city: { type: String, trim: true, index: true },
          state: { type: String, trim: true, index: true },
          coordinates: {
            type: { type: String, enum: ['Point'], default: 'Point' },
            coordinates: { type: [Number], default: undefined }, // [lng, lat]
          },
        },
        status: { type: String, enum: ['pending', 'answered', 'closed', 'archived'], default: 'pending', index: true },
        priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium', index: true },
        assignedExpert: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
        answersCount: { type: Number, default: 0, min: 0 },
        views: { type: Number, default: 0, min: 0 },
        upvotes: { type: Number, default: 0, min: 0 },
        attachments: [{ type: String }],
      },
      { timestamps: true }
    );

    schema.index({ questionNumber: 1 }, { unique: true });
    schema.index({ category: 1, status: 1, createdAt: -1 });
    schema.index({ crop: 1, status: 1 });
    schema.index({ tags: 1 });
    schema.index({ 'location.coordinates': '2dsphere' });
    schema.index({ createdAt: -1 });
    schema.index({ views: -1 });
    schema.index({ upvotes: -1 });
    schema.index({ title: 'text', description: 'text', tags: 'text' });

    schema.pre('validate', async function genNumber(next) {
      if (this.questionNumber) return next();
      const count = await mongoose.model('AdvisoryQuestion').countDocuments();
      this.questionNumber = `Q-${new Date().getFullYear()}-${String(count + 1).padStart(6, '0')}`;
      next();
    });

    return mongoose.model('AdvisoryQuestion', schema);
  }
}

module.exports = { getAdvisoryQuestionModel };

