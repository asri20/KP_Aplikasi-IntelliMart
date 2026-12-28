// services/db.js
// Adapter query: bisa dipakai kalau config/db.js mengekspor
//   - pg Pool            -> module.exports = pool
//   - Sequelize instance -> module.exports = sequelize  (atau { sequelize })
//
// Selalu mengembalikan { rows, rowCount } dan memakai placeholder $1, $2, ...

'use strict';

const mod = require('../config/db');
const conn = mod.sequelize || mod.pool || mod.default || mod;

const isSequelize = typeof conn.getQueryInterface === 'function';

async function query(sql, params = []) {
  if (isSequelize) {
    const [results, meta] = await conn.query(sql, { bind: params });
    const rows = Array.isArray(results) ? results : [];
    return { rows, rowCount: meta && meta.rowCount !== undefined ? meta.rowCount : rows.length };
  }
  return conn.query(sql, params);
}

module.exports = { query };