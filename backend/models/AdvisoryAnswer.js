const mongoose = require('mongoose');

function getAdvisoryAnswerModel() {
  try {
    return mongoose.model('AdvisoryAnswer');
  } catch {
    const schema = new mongoose.Schema(
      {
        questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AdvisoryQuestion', required: true, index: true },
        expertId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        content: { type: String, required: true, maxlength: 6000 },
        resources: [
          {
            type: { type: String, enum: ['article', 'video', 'document', 'website'], required: true },
            title: { type: String, required: true },
            url: { type: String, required: true },
          },
        ],
        attachments: [{ type: String }],
        helpful: { type: Number, default: 0, min: 0 },
        helpfulBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        isAccepted: { type: Boolean, default: false, index: true },
        rating: {
          score: { type: Number, min: 1, max: 5 },
          ratedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        },
      },
      { timestamps: true }
    );

    schema.index({ questionId: 1, createdAt: -1 });
    schema.index({ expertId: 1, createdAt: -1 });
    schema.index({ helpful: -1 });

    return mongoose.model('AdvisoryAnswer', schema);
  }
}

module.exports = { getAdvisoryAnswerModel };

