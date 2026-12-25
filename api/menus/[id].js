'use strict';

const db = require('../_lib/db');
const auth = require('../_lib/auth');
const http = require('../_lib/http');
const helpers = require('../_lib/helpers');

module.exports = async function handler(req, res) {
  try {
    const id = helpers.toInt(req.query && req.query.id);
    if (!Number.isInteger(id) || id <= 0) {
      return http.sendJson(res, 400, { error: 'ID menu tidak valid.' });
    }

    if (req.method === 'PUT') {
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
        `UPDATE menus
         SET nama = $1, harga = $2, kategori = $3, warung = $4, aktif = $5, updated_at = NOW()
         WHERE id = $6
         RETURNING id, nama, harga, kategori, warung, aktif`,
        [d.nama, d.harga, d.kategori, d.warung, d.aktif, id]
      );

      if (result.rows.length === 0) {
        return http.sendJson(res, 404, { error: 'Menu tidak ditemukan.' });
      }

      // Catatan: Perubahan harga menu TIDAK mengubah riwayat transaksi di tabel expenses
      // karena expenses menyimpan snapshot harga_satuan dan nama_item sendiri.
      return http.sendJson(res, 200, { menu: result.rows[0] });
    }

    if (req.method === 'PATCH') {
      if (!auth.requireAuth(req, res)) return;

      let body;
      try {
        body = await http.readJsonBody(req);
      } catch (err) {
        return http.sendJson(res, 400, { error: err.message });
      }

      if (typeof body.aktif !== 'boolean') {
        return http.sendJson(res, 400, { error: 'Status aktif harus berupa boolean.' });
      }

      const result = await db.query(
        `UPDATE menus
         SET aktif = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, nama, harga, kategori, warung, aktif`,
        [body.aktif, id]
      );

      if (result.rows.length === 0) {
        return http.sendJson(res, 404, { error: 'Menu tidak ditemukan.' });
      }

      return http.sendJson(res, 200, { menu: result.rows[0] });
    }

    return http.methodNotAllowed(res, ['PUT', 'PATCH']);
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
