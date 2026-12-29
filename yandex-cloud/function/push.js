'use strict';

let webpush = null;
try {
  webpush = require('web-push');
} catch {
  webpush = null;
}

function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || process.env.SMTP_FROM || 'mailto:admin@example.com').trim();
  const formattedSubject = subject.startsWith('mailto:') || subject.startsWith('https:')
    ? subject
    : `mailto:${subject}`;
  return { publicKey, privateKey, subject: formattedSubject };
}

function isPushConfigured() {
  if (!webpush) return false;
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

function getVapidPublicKey() {
  const { publicKey } = getVapidConfig();
  return isPushConfigured() ? publicKey : '';
}

function ensureVapid() {
  if (!isPushConfigured()) return false;
  const { publicKey, privateKey, subject } = getVapidConfig();
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

function normalizeSubscription(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const endpoint = String(raw.endpoint || '').trim();
  const keys = raw.keys || {};
  const p256dh = String(keys.p256dh || '').trim();
  const auth = String(keys.auth || '').trim();
  if (!endpoint.startsWith('https://') || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

async function sendWebPush(subscription, payload) {
  if (!ensureVapid()) {
    throw new Error('Web Push (VAPID) не настроен на сервере.');
  }
  const sub = normalizeSubscription(subscription);
  if (!sub) {
    throw new Error('Некорректная подписка push.');
  }
  const body = JSON.stringify({
    title: String(payload.title || 'Портал 1091'),
    body: String(payload.body || ''),
    url: String(payload.url || './#/dashboard'),
    tag: String(payload.tag || 'group1091'),
  });
  return webpush.sendNotification(sub, body, { TTL: 86400 });
}

module.exports = {
  isPushConfigured,
  getVapidPublicKey,
  normalizeSubscription,
  sendWebPush,
};
