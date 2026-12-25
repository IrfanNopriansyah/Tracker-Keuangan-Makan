'use strict';

const db = require('../_lib/db');
const http = require('../_lib/http');
const helpers = require('../_lib/helpers');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return http.methodNotAllowed(res, ['GET']);
  }

  try {
    const [totalRes, peopleRes, categoryRes, dailyRes] = await Promise.all([
      db.query(
        'SELECT COALESCE(SUM(harga_satuan * jumlah), 0)::BIGINT AS grand_total, COUNT(*)::INT AS total_items FROM expenses'
      ),
      db.query(
        `SELECT p.id, p.nama, COALESCE(SUM(es.nominal), 0)::BIGINT AS total
         FROM people p
         LEFT JOIN expense_shares es ON es.person_id = p.id
         GROUP BY p.id, p.nama, p.urutan
         ORDER BY p.urutan ASC, p.id ASC`
      ),
      db.query(
        `SELECT kategori, COALESCE(SUM(harga_satuan * jumlah), 0)::BIGINT AS total, COUNT(*)::INT AS count
         FROM expenses
         GROUP BY kategori`
      ),
      db.query(
        `SELECT
           TO_CHAR(tanggal, 'YYYY-MM-DD') AS tanggal,
           COALESCE(SUM(harga_satuan * jumlah), 0)::BIGINT AS total,
           COUNT(*)::INT AS count
         FROM expenses
         GROUP BY tanggal
         ORDER BY tanggal DESC`
      )
    ]);

    const catMap = {};
    categoryRes.rows.forEach(function (r) {
      catMap[r.kategori] = { total: Number(r.total), count: Number(r.count) };
    });

    const byCategory = helpers.CATEGORIES.map(function (cat) {
      return {
        kategori: cat,
        total: catMap[cat] ? catMap[cat].total : 0,
        count: catMap[cat] ? catMap[cat].count : 0
      };
    });

    return http.sendJson(res, 200, {
      grand_total: Number(totalRes.rows[0].grand_total),
      total_items: Number(totalRes.rows[0].total_items),
      by_person: peopleRes.rows.map(function (p) {
        return { id: p.id, nama: p.nama, total: Number(p.total) };
      }),
      by_category: byCategory,
      daily: dailyRes.rows.map(function (d) {
        return { tanggal: d.tanggal, total: Number(d.total), count: Number(d.count) };
      })
    });
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
