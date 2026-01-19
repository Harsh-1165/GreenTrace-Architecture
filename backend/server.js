const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Prefer backend/.env. If your environment blocks dotfiles, fall back to backend/env.example.
const envPath = path.join(__dirname, '.env');
const fallbackPath = path.join(__dirname, 'env.example');
dotenv.config({ path: fs.existsSync(envPath) ? envPath : fallbackPath });

const app = require('./app');
const { connectDB } = require('./config/db');

const PORT = Number(process.env.PORT || 5000);

async function start() {
  await connectDB();
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`[server] listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[server] failed to start', err);
  process.exit(1);
});

