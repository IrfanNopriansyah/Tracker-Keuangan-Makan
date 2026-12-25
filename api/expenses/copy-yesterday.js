'use strict';

const db = require('../_lib/db');
const auth = require('../_lib/auth');
const http = require('../_lib/http');
const helpers = require('../_lib/helpers');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return http.methodNotAllowed(res, ['POST']);
  }

  try {
    if (!auth.requireAuth(req, res)) return;

    let body;
    try {
      body = await http.readJsonBody(req);
    } catch (err) {
      return http.sendJson(res, 400, { error: err.message });
    }

    const targetDate = typeof body.tanggal === 'string' && body.tanggal.trim()
      ? body.tanggal.trim()
      : helpers.getJakartaDateString();

    if (!helpers.isValidDateString(targetDate)) {
      return http.sendJson(res, 400, { error: 'Tanggal tujuan tidak valid.' });
    }

    const sourceDate = helpers.shiftDateString(targetDate, -1);

    const copiedCount = await db.withTransaction(async function (client) {
      const sourceExpenses = await client.query(
        `SELECT id, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode
         FROM expenses
         WHERE tanggal = $1
         ORDER BY created_at ASC, id ASC`,
        [sourceDate]
      );

      if (sourceExpenses.rows.length === 0) {
        return 0;
      }

      for (let i = 0; i < sourceExpenses.rows.length; i++) {
        const src = sourceExpenses.rows[i];
        const inserted = await client.query(
          `INSERT INTO expenses (tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
           RETURNING id`,
          [targetDate, src.kategori, src.menu_id, src.nama_item, src.harga_satuan, src.jumlah, src.split_mode]
        );
        const newId = inserted.rows[0].id;

        const srcShares = await client.query(
          'SELECT person_id, nominal FROM expense_shares WHERE expense_id = $1',
          [src.id]
        );
        for (let j = 0; j < srcShares.rows.length; j++) {
          await client.query(
            'INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES ($1, $2, $3)',
            [newId, srcShares.rows[j].person_id, srcShares.rows[j].nominal]
          );
        }
      }

      return sourceExpenses.rows.length;
    });

    if (copiedCount === 0) {
      return http.sendJson(res, 404, {
        error: `Tidak ada data transaksi pada tanggal ${sourceDate} untuk disalin.`
      });
    }

    return http.sendJson(res, 201, {
      copied: copiedCount,
      from: sourceDate,
      to: targetDate
    });
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
