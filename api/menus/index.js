'use strict';

const db = require('../_lib/db');
const auth = require('../_lib/auth');
const http = require('../_lib/http');
const helpers = require('../_lib/helpers');

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const q = req.query || {};
      const params = [];
      const where = [];

      if (q.aktif === 'true' || q.aktif === 'false') {
        params.push(q.aktif === 'true');
        where.push(`m.aktif = $${params.length}`);
      }

      if (typeof q.search === 'string' && q.search.trim()) {
        params.push('%' + q.search.trim().toLowerCase() + '%');
        where.push(`(LOWER(m.nama) LIKE $${params.length} OR LOWER(COALESCE(m.warung, '')) LIKE $${params.length})`);
      }

      const whereSql = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

      const result = await db.query(
        `SELECT
           m.id,
           m.nama,
           m.harga,
           m.kategori,
           m.warung,
           m.aktif,
           COUNT(e.id)::INT AS order_count,
           COALESCE(SUM(e.jumlah), 0)::INT AS total_qty
         FROM menus m
         LEFT JOIN expenses e ON e.menu_id = m.id
         ${whereSql}
         GROUP BY m.id
         ORDER BY m.aktif DESC, order_count DESC, LOWER(m.nama) ASC`,
        params
      );

      return http.sendJson(res, 200, { menus: result.rows });
    }

    if (req.method === 'POST') {
      if (!auth.requireAuth(req, res)) return;

      let body;
      try {
        body = await http.readJsonBody(req);
      } catch (err) {
        return http.sendJson(res, 400, { error: err.message });
      }

      const validation = helpers.validateMenuInput(body);
      if (validation.error) {
        return http.sendJson(res, 400, { error: validation.error });
      }

      const d = validation.data;
      const result = await db.query(
        `INSERT INTO menus (nama, harga, kategori, warung, aktif, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
         RETURNING id, nama, harga, kategori, warung, aktif`,
        [d.nama, d.harga, d.kategori, d.warung, d.aktif]
      );

      return http.sendJson(res, 201, { menu: result.rows[0] });
    }

    return http.methodNotAllowed(res, ['GET', 'POST']);
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
