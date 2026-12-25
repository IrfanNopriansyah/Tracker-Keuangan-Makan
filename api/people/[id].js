'use strict';

const db = require('../_lib/db');
const auth = require('../_lib/auth');
const http = require('../_lib/http');
const helpers = require('../_lib/helpers');

module.exports = async function handler(req, res) {
  try {
    const id = helpers.toInt(req.query && req.query.id);
    if (!Number.isInteger(id) || id <= 0) {
      return http.sendJson(res, 400, { error: 'ID orang tidak valid.' });
    }

    if (req.method === 'DELETE') {
      if (!auth.requireAuth(req, res)) return;

      const result = await db.withTransaction(async function (client) {
        const countRes = await client.query('SELECT COUNT(*)::INT AS total FROM people');
        if (countRes.rows[0].total <= 1) {
          return { status: 400, error: 'Minimal harus ada 1 orang.' };
        }

        const existsRes = await client.query('SELECT id, nama FROM people WHERE id = $1', [id]);
        if (existsRes.rows.length === 0) {
          return { status: 404, error: 'Orang tidak ditemukan.' };
        }

        const usageRes = await client.query(
          'SELECT COUNT(*)::INT AS cnt FROM expense_shares WHERE person_id = $1',
          [id]
        );
        if (usageRes.rows[0].cnt > 0) {
          return {
            status: 409,
            error: `"${existsRes.rows[0].nama}" tidak bisa dihapus karena masih memiliki ${usageRes.rows[0].cnt} riwayat transaksi.`
          };
        }

        await client.query('DELETE FROM people WHERE id = $1', [id]);
        const remaining = await client.query(
          'SELECT id, nama, urutan FROM people ORDER BY urutan ASC, id ASC'
        );
        return { status: 200, people: remaining.rows };
      });

      if (result.error) {
        return http.sendJson(res, result.status, { error: result.error });
      }
      return http.sendJson(res, 200, { deleted: true, id: id, people: result.people });
    }

    return http.methodNotAllowed(res, ['DELETE']);
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
