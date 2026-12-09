const pool = require('../config/db');

async function getAllUnits(storeId) {
  const [rows] = await pool.query(
    'SELECT * FROM tm_unit WHERE store_id = ? ORDER BY id ASC',
    [storeId]
  );
  return rows;
}

// Dipertahankan untuk kompatibilitas modul lama; endpoint katalog memakai findByStoreId.
async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM tm_unit WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function findByStoreId(id, storeId, { activeOnly = false } = {}) {
  const [rows] = await pool.query(
    `SELECT * FROM tm_unit WHERE id = ? AND store_id = ? ${activeOnly ? 'AND is_active = 1' : ''} LIMIT 1`,
    [id, storeId]
  );
  return rows[0] || null;
}

async function findOwnedById(id, ownerId) {
  const [rows] = await pool.query(
    `SELECT u.* FROM tm_unit u INNER JOIN tm_store s ON s.id = u.store_id
     WHERE u.id = ? AND s.owner_id = ? AND s.is_active = 1 LIMIT 1`,
    [id, ownerId]
  );
  return rows[0] || null;
}

async function findDuplicateName(unitName, storeId, excludeId = null) {
  const [rows] = await pool.query(
    `SELECT id, unit_name FROM tm_unit WHERE store_id = ?
     AND LOWER(TRIM(unit_name)) = LOWER(TRIM(?)) AND (? IS NULL OR id <> ?) LIMIT 1`,
    [storeId, unitName, excludeId, excludeId]
  );
  return rows[0] || null;
}

async function createUnit({ unit_name, owner_id, store_id }) {
  const [result] = await pool.query(
    'INSERT INTO tm_unit (unit_name, owner_id, store_id) VALUES (?, ?, ?)',
    [unit_name, owner_id, store_id]
  );
  return findByStoreId(result.insertId, store_id);
}

async function updateUnit(id, storeId, { unit_name, is_active }) {
  const [result] = await pool.query(
    `UPDATE tm_unit SET unit_name = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND store_id = ?`,
    [unit_name, is_active, id, storeId]
  );
  return result.affectedRows ? findByStoreId(id, storeId) : null;
}

// Satuan tidak dihapus fisik agar histori dan konversi lama tidak rusak.
async function deleteUnit(id, storeId) {
  const existing = await findByStoreId(id, storeId);
  if (!existing) return { unit: null, productCount: 0, conversionCount: 0 };

  const [[products]] = await pool.query(
    'SELECT COUNT(*) AS total FROM tm_product WHERE unit_id = ? AND store_id = ?',
    [id, storeId]
  );
  const [[conversions]] = await pool.query(
    `SELECT COUNT(*) AS total FROM tm_unit_conversion uc
     INNER JOIN tm_product p ON p.id = uc.product_id AND p.store_id = ?
     WHERE uc.unit_id = ? AND uc.is_active = 1`,
    [storeId, id]
  );
  const productCount = Number(products.total || 0);
  const conversionCount = Number(conversions.total || 0);
  if (productCount || conversionCount) {
    return { unit: existing, productCount, conversionCount };
  }

  await pool.query(
    'UPDATE tm_unit SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND store_id = ?',
    [id, storeId]
  );
  return { unit: await findByStoreId(id, storeId), productCount: 0, conversionCount: 0 };
}

module.exports = {
  getAllUnits,
  createUnit,
  findById,
  findByStoreId,
  findOwnedById,
  findDuplicateName,
  updateUnit,
  delete: deleteUnit,
};
