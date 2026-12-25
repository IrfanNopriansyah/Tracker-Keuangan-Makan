'use strict';

const db = require('../_lib/db');
const auth = require('../_lib/auth');
const http = require('../_lib/http');
const helpers = require('../_lib/helpers');

async function loadExpensesByDate(tanggal) {
  const expensesRes = await db.query(
    `SELECT
       e.id,
       TO_CHAR(e.tanggal, 'YYYY-MM-DD') AS tanggal,
       e.kategori,
       e.menu_id,
       e.nama_item,
       e.harga_satuan,
       e.jumlah,
       (e.harga_satuan * e.jumlah)::INT AS subtotal,
       e.split_mode
     FROM expenses e
     WHERE e.tanggal = $1
     ORDER BY e.created_at ASC, e.id ASC`,
    [tanggal]
  );

  const expenses = expensesRes.rows;
  if (expenses.length === 0) {
    return [];
  }

  const ids = expenses.map(function (e) { return e.id; });
  const sharesRes = await db.query(
    `SELECT
       es.expense_id,
       es.person_id,
       p.nama AS person_nama,
       es.nominal
     FROM expense_shares es
     JOIN people p ON p.id = es.person_id
     WHERE es.expense_id = ANY($1::INT[])
     ORDER BY p.urutan ASC, p.id ASC`,
    [ids]
  );

  const shareMap = {};
  for (let i = 0; i < sharesRes.rows.length; i++) {
    const row = sharesRes.rows[i];
    if (!shareMap[row.expense_id]) shareMap[row.expense_id] = [];
    shareMap[row.expense_id].push({
      person_id: row.person_id,
      person_nama: row.person_nama,
      nominal: Number(row.nominal)
    });
  }

  return expenses.map(function (e) {
    return Object.assign({}, e, {
      harga_satuan: Number(e.harga_satuan),
      jumlah: Number(e.jumlah),
      subtotal: Number(e.subtotal),
      shares: shareMap[e.id] || []
    });
  });
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const requested = req.query && typeof req.query.tanggal === 'string'
        ? req.query.tanggal.trim()
        : '';
      const tanggal = requested || helpers.getJakartaDateString();

      if (!helpers.isValidDateString(tanggal)) {
        return http.sendJson(res, 400, { error: 'Parameter tanggal tidak valid (gunakan YYYY-MM-DD).' });
      }

      const [peopleRes, expenses] = await Promise.all([
        db.query('SELECT id, nama, urutan FROM people ORDER BY urutan ASC, id ASC'),
        loadExpensesByDate(tanggal)
      ]);

      const people = peopleRes.rows;
      const categoryTotals = {};
      helpers.CATEGORIES.forEach(function (cat) { categoryTotals[cat] = 0; });

      const personTotalsMap = {};
      people.forEach(function (p) { personTotalsMap[p.id] = 0; });

      let dailyTotal = 0;
      for (let i = 0; i < expenses.length; i++) {
        const exp = expenses[i];
        dailyTotal += exp.subtotal;
        if (categoryTotals[exp.kategori] !== undefined) {
          categoryTotals[exp.kategori] += exp.subtotal;
        }
        for (let j = 0; j < exp.shares.length; j++) {
          const s = exp.shares[j];
          if (personTotalsMap[s.person_id] === undefined) {
            personTotalsMap[s.person_id] = 0;
          }
          personTotalsMap[s.person_id] += s.nominal;
        }
      }

      const personTotals = people.map(function (p) {
        return {
          id: p.id,
          nama: p.nama,
          total: personTotalsMap[p.id] || 0
        };
      });

      return http.sendJson(res, 200, {
        tanggal: tanggal,
        today_jakarta: helpers.getJakartaDateString(),
        people: people,
        expenses: expenses,
        summary: {
          daily_total: dailyTotal,
          by_category: categoryTotals,
          by_person: personTotals
        }
      });
    }

    if (req.method === 'POST') {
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

      const created = await db.withTransaction(async function (client) {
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
          `INSERT INTO expenses (tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
           RETURNING id, TO_CHAR(tanggal, 'YYYY-MM-DD') AS tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode`,
          [d.tanggal, d.kategori, finalMenuId, d.nama_item, d.harga_satuan, d.jumlah, d.split_mode]
        );
        const expense = expRes.rows[0];

        for (let i = 0; i < d.shares.length; i++) {
          await client.query(
            'INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES ($1, $2, $3)',
            [expense.id, d.shares[i].person_id, d.shares[i].nominal]
          );
        }

        return Object.assign({}, expense, {
          subtotal: d.subtotal,
          shares: d.shares,
          saved_menu: Boolean(d.save_as_menu && finalMenuId)
        });
      });

      return http.sendJson(res, 201, { expense: created });
    }

    return http.methodNotAllowed(res, ['GET', 'POST']);
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
