'use strict';

const auth = require('../_lib/auth');
const http = require('../_lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return http.methodNotAllowed(res, ['POST']);
  }

  auth.clearSessionCookie(res, req);
  return http.sendJson(res, 200, { authenticated: false });
};
