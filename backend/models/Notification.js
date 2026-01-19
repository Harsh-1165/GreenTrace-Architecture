const mongoose = require('mongoose');

function getNotificationModel() {
  try {
    return mongoose.model('Notification');
  } catch {
    const notificationSchema = new mongoose.Schema(
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        type: {
          type: String,
          enum: ['order', 'question', 'answer', 'message', 'price-alert', 'review', 'article', 'system', 'payment', 'consultation'],
          required: true,
          index: true,
        },
        title: { type: String, required: true, maxlength: 200 },
        message: { type: String, required: true, maxlength: 500 },
        link: { type: String, default: null },
        metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
        read: { type: Boolean, default: false, index: true },
        readAt: { type: Date, default: null },
        priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium', index: true },
        expiresAt: { type: Date, default: null },
      },
      { timestamps: true }
    );

    notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
    notificationSchema.index({ userId: 1, type: 1, createdAt: -1 });
    notificationSchema.index({ type: 1, createdAt: -1 });
    notificationSchema.index({ priority: 1, createdAt: -1 });
    notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

    notificationSchema.pre('save', function setReadAt(next) {
      if (this.isModified('read') && this.read && !this.readAt) this.readAt = new Date();
      if (this.isModified('read') && !this.read) this.readAt = null;
      next();
    });

    return mongoose.model('Notification', notificationSchema);
  }
}

module.exports = { getNotificationModel };

