'use strict';

const db = require('../_lib/db');
const auth = require('../_lib/auth');
const http = require('../_lib/http');
const helpers = require('../_lib/helpers');

module.exports = async function handler(req, res) {
  try {
    const id = helpers.toInt(req.query && req.query.id);
    if (!Number.isInteger(id) || id <= 0) {
      return http.sendJson(res, 400, { error: 'ID transaksi tidak valid.' });
    }

    if (req.method === 'PUT') {
      if (!auth.requireAuth(req, res)) return;

      let body;
      try {
        body = await http.readJsonBody(req);
      } catch (err) {
        return http.sendJson(res, 400, { error: err.message });
      }

      const peopleRes = await db.query('SELECT id FROM people ORDER BY urutan ASC, id ASC');
      const allPeopleIds = peopleRes.rows.map(function (p) { return p.id; });

      const validation = helpers.validateExpenseInput(body, allPeopleIds);
      if (validation.error) {
        return http.sendJson(res, 400, { error: validation.error });
      }

      const d = validation.data;

      const updated = await db.withTransaction(async function (client) {
        let finalMenuId = d.menu_id;
        if (finalMenuId !== null) {
          const menuCheck = await client.query('SELECT id FROM menus WHERE id = $1', [finalMenuId]);
          if (menuCheck.rows.length === 0) {
            finalMenuId = null;
          }
        }

        if (d.save_as_menu && !finalMenuId) {
          const existing = await client.query(
            'SELECT id FROM menus WHERE LOWER(nama) = LOWER($1) LIMIT 1',
            [d.nama_item]
          );
          if (existing.rows.length > 0) {
            finalMenuId = existing.rows[0].id;
          } else {
            const newMenu = await client.query(
              `INSERT INTO menus (nama, harga, kategori, warung, aktif, created_at, updated_at)
               VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW())
               RETURNING id`,
              [d.nama_item, d.harga_satuan, d.kategori, d.warung]
            );
            finalMenuId = newMenu.rows[0].id;
          }
        }

        const expRes = await client.query(
          `UPDATE expenses
           SET tanggal = $1, kategori = $2, menu_id = $3, nama_item = $4, harga_satuan = $5, jumlah = $6, split_mode = $7, updated_at = NOW()
           WHERE id = $8
           RETURNING id, TO_CHAR(tanggal, 'YYYY-MM-DD') AS tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode`,
          [d.tanggal, d.kategori, finalMenuId, d.nama_item, d.harga_satuan, d.jumlah, d.split_mode, id]
        );

        if (expRes.rows.length === 0) {
          return null;
        }

        await client.query('DELETE FROM expense_shares WHERE expense_id = $1', [id]);
        for (let i = 0; i < d.shares.length; i++) {
          await client.query(
            'INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES ($1, $2, $3)',
            [id, d.shares[i].person_id, d.shares[i].nominal]
          );
        }

        return Object.assign({}, expRes.rows[0], {
          subtotal: d.subtotal,
          shares: d.shares
        });
      });

      if (!updated) {
        return http.sendJson(res, 404, { error: 'Transaksi tidak ditemukan.' });
      }

      return http.sendJson(res, 200, { expense: updated });
    }

    if (req.method === 'DELETE') {
      if (!auth.requireAuth(req, res)) return;

      const result = await db.query(
        'DELETE FROM expenses WHERE id = $1 RETURNING id',
        [id]
      );

      if (result.rows.length === 0) {
        return http.sendJson(res, 404, { error: 'Transaksi tidak ditemukan.' });
      }

      return http.sendJson(res, 200, { deleted: true, id: id });
    }

    return http.methodNotAllowed(res, ['PUT', 'DELETE']);
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
