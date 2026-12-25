'use strict';

const auth = require('../_lib/auth');
const http = require('../_lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return http.methodNotAllowed(res, ['POST']);
  }

  try {
    const ip = http.getClientIp(req);
    const limit = await auth.checkRateLimit(ip);
    if (!limit.allowed) {
      const minutes = Math.ceil(limit.retrySeconds / 60);
      return http.sendJson(res, 429, {
        error: `Terlalu banyak percobaan password salah. Coba lagi dalam ${minutes} menit.`,
        retry_seconds: limit.retrySeconds
      });
    }

    let body;
    try {
      body = await http.readJsonBody(req);
    } catch (err) {
      return http.sendJson(res, 400, { error: err.message });
    }

    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      return http.sendJson(res, 400, { error: 'Masukkan password terlebih dahulu.' });
    }

    let isValid = false;
    try {
      isValid = auth.verifyPassword(password);
    } catch (err) {
      return http.sendJson(res, 500, { error: err.message });
    }

    if (!isValid) {
      const result = await auth.recordFailedAttempt(ip);
      if (result.lockedUntil) {
        return http.sendJson(res, 429, {
          error: `Password salah ${auth.MAX_FAILED_ATTEMPTS} kali. Login dikunci sementara selama ${auth.LOCK_DURATION_MINUTES} menit.`,
          remaining_attempts: 0,
          retry_seconds: auth.LOCK_DURATION_MINUTES * 60
        });
      }
      return http.sendJson(res, 401, {
        error: `Password salah. Sisa percobaan: ${result.remainingAttempts}.`,
        remaining_attempts: result.remainingAttempts
      });
    }

    await auth.clearFailedAttempts(ip);
    const token = auth.createSessionToken();
    auth.setSessionCookie(res, req, token);

    return http.sendJson(res, 200, { authenticated: true });
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
