'use strict';

const db = require('../_lib/db');
const auth = require('../_lib/auth');
const http = require('../_lib/http');

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const result = await db.query(
        'SELECT id, nama, urutan FROM people ORDER BY urutan ASC, id ASC'
      );
      return http.sendJson(res, 200, { people: result.rows });
    }

    if (req.method === 'POST') {
      if (!auth.requireAuth(req, res)) return;

      let body;
      try {
        body = await http.readJsonBody(req);
      } catch (err) {
        return http.sendJson(res, 400, { error: err.message });
      }

      const nama = typeof body.nama === 'string' ? body.nama.trim() : '';
      if (!nama || nama.length > 100) {
        return http.sendJson(res, 400, { error: 'Nama orang wajib diisi (maks. 100 karakter).' });
      }

      const created = await db.withTransaction(async function (client) {
        const maxRes = await client.query(
          'SELECT COALESCE(MAX(urutan), 0)::INT AS max_urutan FROM people'
        );
        const nextUrutan = maxRes.rows[0].max_urutan + 1;

        const insertRes = await client.query(
          'INSERT INTO people (nama, urutan) VALUES ($1, $2) RETURNING id, nama, urutan',
          [nama, nextUrutan]
        );
        const allRes = await client.query(
          'SELECT id, nama, urutan FROM people ORDER BY urutan ASC, id ASC'
        );
        return { person: insertRes.rows[0], people: allRes.rows };
      });

      return http.sendJson(res, 201, created);
    }

    if (req.method === 'PUT') {
      if (!auth.requireAuth(req, res)) return;

      let body;
      try {
        body = await http.readJsonBody(req);
      } catch (err) {
        return http.sendJson(res, 400, { error: err.message });
      }

      const items = Array.isArray(body.people) ? body.people : [];
      if (items.length === 0) {
        return http.sendJson(res, 400, { error: 'Daftar nama orang tidak boleh kosong.' });
      }

      for (let i = 0; i < items.length; i++) {
        const p = items[i] || {};
        const id = Number(p.id);
        const nama = typeof p.nama === 'string' ? p.nama.trim() : '';
        if (!Number.isInteger(id) || id <= 0) {
          return http.sendJson(res, 400, { error: 'ID orang tidak valid.' });
        }
        if (!nama || nama.length > 100) {
          return http.sendJson(res, 400, { error: 'Nama orang wajib diisi (maks. 100 karakter).' });
        }
      }

      const updated = await db.withTransaction(async function (client) {
        for (let i = 0; i < items.length; i++) {
          await client.query(
            'UPDATE people SET nama = $1 WHERE id = $2',
            [items[i].nama.trim(), Number(items[i].id)]
          );
        }
        const rows = await client.query(
          'SELECT id, nama, urutan FROM people ORDER BY urutan ASC, id ASC'
        );
        return rows.rows;
      });

      return http.sendJson(res, 200, { people: updated });
    }

    return http.methodNotAllowed(res, ['GET', 'POST', 'PUT']);
  } catch (err) {
    return http.handleServerError(res, err);
  }
};
