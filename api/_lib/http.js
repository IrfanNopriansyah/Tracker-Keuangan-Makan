'use strict';

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise(function (resolve, reject) {
    if (req.body && typeof req.body === 'object') {
      resolve(req.body);
      return;
    }
    if (typeof req.body === 'string') {
      try {
        resolve(req.body ? JSON.parse(req.body) : {});
      } catch (err) {
        reject(new Error('Body JSON tidak valid.'));
      }
      return;
    }

    let raw = '';
    req.on('data', function (chunk) {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Ukuran request terlalu besar.'));
      }
    });
    req.on('end', function () {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Body JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const fwd = req.headers && req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 100);
  }
  const realIp = req.headers && req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 100);
  }
  return (req.socket && req.socket.remoteAddress ? String(req.socket.remoteAddress) : 'unknown').slice(0, 100);
}

function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '));
  sendJson(res, 405, { error: 'Metode HTTP tidak diizinkan.' });
}

function handleServerError(res, err) {
  console.error('[API Error]', err && err.message ? err.message : err);
  sendJson(res, 500, {
    error: 'Terjadi kesalahan pada server. Silakan coba lagi.'
  });
}

module.exports = {
  sendJson,
  readJsonBody,
  getClientIp,
  methodNotAllowed,
  handleServerError
};
