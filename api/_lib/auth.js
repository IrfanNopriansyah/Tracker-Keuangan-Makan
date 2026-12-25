'use strict';

const crypto = require('crypto');
const db = require('./db');

const COOKIE_NAME = 'makan_tracker_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 hari
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 15;

function getAppPassword() {
  return process.env.APP_PASSWORD || '';
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  // Fallback deterministik berbasis APP_PASSWORD jika SESSION_SECRET belum diisi
  return crypto
    .createHash('sha256')
    .update('makan-tracker-secret:' + getAppPassword())
    .digest('hex');
}

function safeEqualString(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Kompatibilitas Node 12 yang belum mendukung 'base64url' secara native
function toBase64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4 !== 0) s += '=';
  return Buffer.from(s, 'base64');
}

function createSessionToken() {
  const nowSec = Math.floor(Date.now() / 1000);
  const payloadObj = {
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
    v: 1
  };
  const payload = toBase64Url(Buffer.from(JSON.stringify(payloadObj), 'utf8'));
  const signature = toBase64Url(
    crypto.createHmac('sha256', getSessionSecret()).update(payload).digest()
  );
  return payload + '.' + signature;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !getAppPassword()) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const payload = parts[0];
  const sig = parts[1];

  const expectedSig = toBase64Url(
    crypto.createHmac('sha256', getSessionSecret()).update(payload).digest()
  );

  if (!safeEqualString(sig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(fromBase64Url(payload).toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < nowSec) {
      return false;
    }
    return true;
  } catch (err) {
    return false;
  }
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const items = cookieHeader.split(';');
  for (let i = 0; i < items.length; i++) {
    const idx = items[i].indexOf('=');
    if (idx === -1) continue;
    const key = items[i].slice(0, idx).trim();
    const val = items[i].slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function isAuthenticated(req) {
  const cookies = parseCookies(req.headers && req.headers.cookie);
  return verifySessionToken(cookies[COOKIE_NAME]);
}

function isSecureRequest(req) {
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    return true;
  }
  const proto = req.headers && req.headers['x-forwarded-proto'];
  return proto === 'https';
}

function setSessionCookie(res, req, token) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res, req) {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requireAuth(req, res) {
  if (!isAuthenticated(req)) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: 'Silakan login terlebih dahulu untuk mengubah data.'
      })
    );
    return false;
  }
  return true;
}

function verifyPassword(inputPassword) {
  const appPassword = getAppPassword();
  if (!appPassword) {
    throw new Error('Environment variable APP_PASSWORD belum diset di server.');
  }
  return safeEqualString(String(inputPassword || ''), appPassword);
}

/**
 * Cek apakah IP sedang terkunci karena terlalu banyak salah password.
 */
async function checkRateLimit(ip) {
  const result = await db.query(
    'SELECT attempts, locked_until FROM login_attempts WHERE ip = $1',
    [ip]
  );
  if (result.rows.length === 0) {
    return { allowed: true, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }
  const row = result.rows[0];
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    const retrySeconds = Math.ceil((new Date(row.locked_until).getTime() - Date.now()) / 1000);
    return {
      allowed: false,
      retrySeconds: retrySeconds,
      remainingAttempts: 0
    };
  }
  // Jika sudah lewat masa kunci, reset hitungannya secara logis
  if (row.locked_until && new Date(row.locked_until).getTime() <= Date.now()) {
    return { allowed: true, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }
  return {
    allowed: true,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - Number(row.attempts || 0))
  };
}

async function recordFailedAttempt(ip) {
  const result = await db.query(
    'SELECT attempts, locked_until FROM login_attempts WHERE ip = $1',
    [ip]
  );

  let nextAttempts = 1;
  if (result.rows.length > 0) {
    const row = result.rows[0];
    const lockExpired = row.locked_until && new Date(row.locked_until).getTime() <= Date.now();
    nextAttempts = lockExpired ? 1 : Number(row.attempts || 0) + 1;
  }

  let lockedUntil = null;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    lockedUntil = new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000);
  }

  await db.query(
    `INSERT INTO login_attempts (ip, attempts, locked_until, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (ip)
     DO UPDATE SET attempts = $2, locked_until = $3, updated_at = NOW()`,
    [ip, nextAttempts, lockedUntil]
  );

  return {
    attempts: nextAttempts,
    lockedUntil: lockedUntil,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - nextAttempts)
  };
}

async function clearFailedAttempts(ip) {
  await db.query('DELETE FROM login_attempts WHERE ip = $1', [ip]);
}

module.exports = {
  COOKIE_NAME,
  MAX_FAILED_ATTEMPTS,
  LOCK_DURATION_MINUTES,
  createSessionToken,
  verifySessionToken,
  isAuthenticated,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  verifyPassword,
  checkRateLimit,
  recordFailedAttempt,
  clearFailedAttempts
};
