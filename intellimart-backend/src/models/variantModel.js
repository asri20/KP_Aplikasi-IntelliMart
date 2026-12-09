const pool = require('../config/db');

// Daftar varian milik toko + owner tertentu (opsional per produk).
async function findAll(product_id, store_id, owner_id) {
  const conditions = ['p.store_id = ?', 'p.owner_id = ?'];
  const params = [store_id, owner_id];

  if (product_id !== undefined && product_id !== null && product_id !== '') {
    conditions.push('v.product_id = ?');
    params.push(product_id);
  }

  const [rows] = await pool.query(
    `SELECT
       v.*,
       p.product_name,
       p.owner_id AS product_owner_id,
       p.store_id AS product_store_id,
       COALESCE(ps.stock, 0) AS stock, ps.base_price, COALESCE(ps.min_stock, 0) AS min_stock,
       p.is_active AS product_is_active,
       u.unit_name AS base_unit_name,
       (SELECT COUNT(*) FROM tt_stock_movement m WHERE m.variant_id = v.id) AS movement_count
     FROM ms_product_variant v
     INNER JOIN tm_product p ON p.id = v.product_id
     LEFT JOIN tm_unit u ON u.id = p.unit_id
     LEFT JOIN tr_product_stock ps ON ps.variant_id = v.id AND ps.store_id = p.store_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY v.id ASC`,
    params
  );
  return rows;
}

// store_id yang dikembalikan = store_id PRODUK (sumber kebenaran kepemilikan toko).
async function findById(id) {
  const [rows] = await pool.query(
    `SELECT
       v.*,
       p.product_name,
       p.owner_id AS product_owner_id,
       p.is_active AS product_is_active,
       p.store_id AS product_store_id,
       p.store_id AS store_id,
       (SELECT COUNT(*) FROM tt_stock_movement m WHERE m.variant_id = v.id) AS movement_count
     FROM ms_product_variant v
     INNER JOIN tm_product p ON p.id = v.product_id
     WHERE v.id = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

// Nama varian harus unik di dalam satu produk (collation utf8mb4_unicode_ci -> tidak peka huruf besar/kecil).
async function nameExistsInProduct(product_id, variant_name, excludeId = null) {
  const params = [product_id, variant_name];
  let sql = 'SELECT id FROM ms_product_variant WHERE product_id = ? AND variant_name = ?';
  if (excludeId) { sql += ' AND id <> ?'; params.push(excludeId); }
  const [rows] = await pool.query(sql + ' LIMIT 1', params);
  return rows.length > 0;
}

async function countActiveByProduct(product_id) {
  const [[row]] = await pool.query(
    'SELECT COUNT(*) AS total FROM ms_product_variant WHERE product_id = ? AND is_active = 1',
    [product_id]
  );
  return Number(row.total || 0);
}

/**
 * Buat varian untuk produk. store_id WAJIB berasal dari produk (bukan dari input pengguna).
 * Sekaligus membuat baris harga/stok toko (stock = 0) agar varian muncul di inventori.
 */
async function create({ product_id, store_id, variant_name, sku, barcode, cost_price, selling_price, weight, is_active, min_stock }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO ms_product_variant
         (product_id, store_id, variant_name, sku, barcode, cost_price, selling_price, weight, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [product_id, store_id, variant_name, sku, barcode || null, cost_price ?? 0, selling_price ?? 0, weight ?? null, is_active ?? 1]
    );

    await conn.query(
      `INSERT IGNORE INTO tr_product_stock (store_id, variant_id, stock, base_price, min_stock)
       VALUES (?, ?, 0, ?, ?)`,
      [store_id, result.insertId, selling_price ?? 0, min_stock ?? 0]
    );

    await conn.commit();
    return findById(result.insertId);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/**
 * Update varian. store_id tidak pernah diubah.
 * selling_price disinkronkan ke tr_product_stock.base_price (harga jual toko) agar modul
 * inventori/dashboard yang masih membaca base_price tetap konsisten.
 */
async function update(id, storeId, { variant_name, sku, barcode, cost_price, selling_price, weight, is_active, min_stock }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `UPDATE ms_product_variant
          SET variant_name = ?, sku = ?, barcode = ?, cost_price = ?, selling_price = ?,
              weight = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND store_id <=> ?`,
      [variant_name, sku, barcode || null, cost_price ?? 0, selling_price ?? 0, weight ?? null, is_active ?? 1, id, storeId]
    );

    // upsert harga toko (stok TIDAK disentuh)
    await conn.query(
      `INSERT INTO tr_product_stock (store_id, variant_id, stock, base_price, min_stock)
       VALUES (?, ?, 0, ?, ?)
       ON DUPLICATE KEY UPDATE base_price = VALUES(base_price),
         min_stock = COALESCE(?, min_stock)`,
      [storeId, id, selling_price ?? 0, min_stock ?? 0, min_stock === undefined ? null : min_stock]
    );

    await conn.commit();
    return findById(id);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function setActive(id, isActive) {
  await pool.query(
    'UPDATE ms_product_variant SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [isActive ? 1 : 0, id]
  );
  return findById(id);
}

// Hapus fisik: TIDAK dipakai route (FK CASCADE akan ikut menghapus stok & riwayat). Disimpan untuk kompatibilitas.
async function deleteVariant(id) {
  const existing = await findById(id);
  if (!existing) return null;
  await pool.query('DELETE FROM ms_product_variant WHERE id = ?', [id]);
  return existing;
}

module.exports = {
  findAll,
  findById,
  countActiveByProduct,
  nameExistsInProduct,
  create,
  update,
  setActive,
  delete: deleteVariant,
};