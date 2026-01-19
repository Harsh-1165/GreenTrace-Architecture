const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required');

  // Recommended options are default in Mongoose 8, but we keep this explicit.
  await mongoose.connect(uri, {
    autoIndex: process.env.NODE_ENV !== 'production',
  });

  // eslint-disable-next-line no-console
  console.log('[db] MongoDB connected');
}

module.exports = { connectDB };

