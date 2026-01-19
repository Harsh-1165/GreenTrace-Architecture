/**
 * Email & Notification Service
 * -----------------------------
 * - Nodemailer transport (Gmail / SendGrid / SES SMTP)
 * - Templated emails for common notification types
 * - Lightweight in-memory queue with retry + backoff
 * - Notification DB writes (uses backend/models/Notification.js)
 * - SMS (Twilio) optional integration
 * - Push (Firebase) optional integration
 *
 * Usage:
 *   const emailSvc = require('./services/emailService');
 *   await emailSvc.enqueueEmail({ to, subject, template: 'orderConfirmation', data: {...} });
 *
 * Environment:
 *   EMAIL_FROM="GreenTrace <no-reply@greentrace.com>"
 *   SMTP_HOST=...
 *   SMTP_PORT=587
 *   SMTP_USER=...
 *   SMTP_PASS=...
 *   # Optional service shortcuts:
 *   # EMAIL_SERVICE=gmail|sendgrid|ses   (sets host/port/secure defaults)
 *
 *   # SMS (optional)
 *   TWILIO_ACCOUNT_SID=...
 *   TWILIO_AUTH_TOKEN=...
 *   TWILIO_FROM=+1...
 *
 *   # Push (optional, firebase-admin)
 *   FIREBASE_CREDENTIALS_JSON=/path/to/firebase-service-account.json
 */

const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { getNotificationModel } = require('../models/Notification');

const Notification = getNotificationModel();

// Optional Twilio / Firebase (lazy)
let twilioClient;
let firebaseApp;

/**
 * Transport builder
 */
function createTransport() {
  const service = (process.env.EMAIL_SERVICE || '').toLowerCase(); // gmail|sendgrid|ses
  let host = process.env.SMTP_HOST;
  let port = Number(process.env.SMTP_PORT || 587);
  let secure = port === 465;

  if (!host && service === 'gmail') {
    host = 'smtp.gmail.com';
    port = 465;
    secure = true;
  }
  if (!host && service === 'sendgrid') {
    host = 'smtp.sendgrid.net';
    port = 587;
    secure = false;
  }
  if (!host && service === 'ses') {
    host = 'email-smtp.us-east-1.amazonaws.com';
    port = 587;
    secure = false;
  }

  if (!host) throw new Error('SMTP_HOST is required (or set EMAIL_SERVICE=gmail|sendgrid|ses)');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) throw new Error('SMTP_USER and SMTP_PASS are required');

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

const transporter = createTransport();
const EMAIL_FROM = process.env.EMAIL_FROM || 'GreenTrace <no-reply@greentrace.com>';

/**
 * Templates: return { subject, html, text }
 */
function templates(type, data = {}) {
  const baseStyles = `
    <style>
      body { font-family: Arial, sans-serif; background:#f7f9fb; padding:24px; color:#0f172a; }
      .card { max-width:640px; margin:auto; background:white; border-radius:12px; padding:24px; border:1px solid #e2e8f0; }
      .btn { display:inline-block; padding:10px 16px; background:#16a34a; color:white; text-decoration:none; border-radius:8px; font-weight:600; }
      .muted { color:#475569; font-size:13px; }
      h1 { font-size:22px; margin:0 0 12px 0; color:#0f172a; }
      p { margin:0 0 12px 0; line-height:1.5; }
    </style>
  `;
  const footer = `<p class="muted">If you did not request this, you can ignore this email.</p>`;

  const link = data.link || '#';
  const button = data.ctaLabel ? `<a class="btn" href="${link}">${data.ctaLabel}</a>` : '';

  const bodies = {
    accountSignup: {
      subject: 'Welcome to GreenTrace',
      body: `<h1>Welcome, ${data.name || 'there'}!</h1><p>Thanks for joining GreenTrace.</p>${button}${footer}`,
    },
    emailVerification: {
      subject: 'Verify your email',
      body: `<h1>Verify your email</h1><p>Please confirm your email to activate your account.</p>${button}${footer}`,
    },
    passwordReset: {
      subject: 'Reset your password',
      body: `<h1>Password reset</h1><p>Click below to reset your password.</p>${button}${footer}`,
    },
    orderConfirmation: {
      subject: `Order ${data.orderNumber || ''} confirmed`,
      body: `<h1>Order confirmed</h1><p>Your order ${data.orderNumber || ''} has been received.</p>${button}${footer}`,
    },
    orderStatus: {
      subject: `Order ${data.orderNumber || ''} status update`,
      body: `<h1>Status update</h1><p>Your order is now: <strong>${data.status || ''}</strong>.</p>${button}${footer}`,
    },
    answerProvided: {
      subject: 'Your question has a new answer',
      body: `<h1>New answer received</h1><p>Question: ${data.questionTitle || ''}</p>${button}${footer}`,
    },
    productReview: {
      subject: 'New product review',
      body: `<h1>New review</h1><p>Product: ${data.productName || ''}</p><p>Rating: ${data.rating || ''}</p>${button}${footer}`,
    },
    priceAlert: {
      subject: 'Price alert triggered',
      body: `<h1>Price alert</h1><p>${data.crop || ''} at ${data.mandi || ''}: ${data.price || ''}</p>${button}${footer}`,
    },
    newProduct: {
      subject: 'New product from farmer you follow',
      body: `<h1>New product</h1><p>${data.productName || ''} by ${data.farmerName || ''}</p>${button}${footer}`,
    },
    expertActivity: {
      subject: 'New expert activity',
      body: `<h1>Expert update</h1><p>${data.activity || ''}</p>${button}${footer}`,
    },
  };

  const t = bodies[type] || { subject: 'Notification', body: '<p>Notification</p>' };
  return {
    subject: t.subject,
    html: `${baseStyles}<div class="card">${t.body}</div>`,
    text: `${t.subject}\n${data.link || ''}`,
  };
}

/**
 * Lightweight in-memory queue with retry/backoff.
 */
const queue = [];
let processing = false;

async function processQueue() {
  if (processing) return;
  processing = true;
  while (queue.length) {
    const job = queue.shift();
    const { to, subject, html, text, attempts } = job;
    try {
      // send
      await transporter.sendMail({ from: EMAIL_FROM, to, subject, html, text });
      job.resolve();
    } catch (err) {
      job.attempts += 1;
      if (job.attempts <= job.maxAttempts) {
        const backoff = job.baseBackoff * job.attempts;
        setTimeout(() => queue.push(job), backoff);
      } else {
        job.reject(err);
      }
    }
  }
  processing = false;
}

function enqueueEmail({ to, subject, html, text, maxAttempts = 3, baseBackoff = 1000 }) {
  return new Promise((resolve, reject) => {
    queue.push({ to, subject, html, text, attempts: 0, maxAttempts, baseBackoff, resolve, reject });
    processQueue();
  });
}

/**
 * Public API: send templated email
 */
async function sendTemplatedEmail({ to, template, data }) {
  const t = templates(template, data);
  return enqueueEmail({ to, subject: t.subject, html: t.html, text: t.text });
}

/**
 * Notification creation helper
 */
async function createNotification({ userId, type, title, message, link }) {
  if (!userId) return;
  await Notification.create({ userId, type, title, message, link }).catch(() => {});
}

/**
 * SMS (Twilio) optional
 */
function getTwilio() {
  if (twilioClient) return twilioClient;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) throw new Error('Twilio not configured');
  // eslint-disable-next-line global-require
  twilioClient = require('twilio')(sid, token);
  return twilioClient;
}
async function sendSms({ to, body }) {
  const from = process.env.TWILIO_FROM;
  if (!from) throw new Error('TWILIO_FROM is required');
  const client = getTwilio();
  return client.messages.create({ from, to, body });
}

/**
 * Push (Firebase) optional
 */
function getFirebaseApp() {
  if (firebaseApp) return firebaseApp;
  const credPath = process.env.FIREBASE_CREDENTIALS_JSON;
  if (!credPath || !fs.existsSync(credPath)) throw new Error('Firebase credentials not configured');
  // eslint-disable-next-line global-require
  const admin = require('firebase-admin');
  firebaseApp = admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(fs.readFileSync(credPath, 'utf8'))),
  });
  return firebaseApp;
}
async function sendPush({ tokens, title, body }) {
  const admin = getFirebaseApp();
  if (!Array.isArray(tokens) || tokens.length === 0) return;
  await admin.messaging().sendEachForMulticast({
    tokens,
    notification: { title, body },
  });
}

/**
 * Schedule email (simple delay-based)
 */
function scheduleEmail(opts, delayMs) {
  setTimeout(() => {
    sendTemplatedEmail(opts).catch(() => {});
  }, delayMs);
}

module.exports = {
  sendTemplatedEmail,
  enqueueEmail,
  createNotification,
  sendSms,
  sendPush,
  scheduleEmail,
};

