const pool = require('../config/db');

async function getAllBrands(storeId) {
  const [rows] = await pool.query(
    'SELECT * FROM tm_brand WHERE store_id = ? ORDER BY id ASC',
    [storeId]
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM tm_brand WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function findByStoreId(id, storeId, { activeOnly = false } = {}) {
  const [rows] = await pool.query(
    `SELECT * FROM tm_brand WHERE id = ? AND store_id = ? ${activeOnly ? 'AND is_active = 1' : ''} LIMIT 1`,
    [id, storeId]
  );
  return rows[0] || null;
}

async function findOwnedById(id, ownerId) {
  const [rows] = await pool.query(
    `SELECT b.* FROM tm_brand b INNER JOIN tm_store s ON s.id = b.store_id
     WHERE b.id = ? AND s.owner_id = ? AND s.is_active = 1 LIMIT 1`,
    [id, ownerId]
  );
  return rows[0] || null;
}

async function findDuplicateName(brandName, storeId, excludeId = null) {
  const [rows] = await pool.query(
    `SELECT id, brand_name FROM tm_brand WHERE store_id = ?
     AND LOWER(TRIM(brand_name)) = LOWER(TRIM(?)) AND (? IS NULL OR id <> ?) LIMIT 1`,
    [storeId, brandName, excludeId, excludeId]
  );
  return rows[0] || null;
}

async function createBrand({ brand_name, owner_id, store_id }) {
  const [result] = await pool.query(
    'INSERT INTO tm_brand (brand_name, owner_id, store_id) VALUES (?, ?, ?)',
    [brand_name, owner_id, store_id]
  );
  return findByStoreId(result.insertId, store_id);
}

async function updateBrand(id, storeId, { brand_name, is_active }) {
  const [result] = await pool.query(
    `UPDATE tm_brand SET brand_name = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND store_id = ?`,
    [brand_name, is_active, id, storeId]
  );
  return result.affectedRows ? findByStoreId(id, storeId) : null;
}

// Penghapusan brand dilakukan sebagai nonaktif agar referensi historis tetap utuh.
async function deleteBrand(id, storeId) {
  const existing = await findByStoreId(id, storeId);
  if (!existing) return { brand: null, activeProductCount: 0 };

  const [[usage]] = await pool.query(
    `SELECT COUNT(*) AS total FROM tm_product
     WHERE brand_id = ? AND store_id = ? AND is_active = 1`,
    [id, storeId]
  );
  const activeProductCount = Number(usage.total || 0);
  if (activeProductCount) return { brand: existing, activeProductCount };

  await pool.query(
    'UPDATE tm_brand SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND store_id = ?',
    [id, storeId]
  );
  return { brand: await findByStoreId(id, storeId), activeProductCount: 0 };
}

module.exports = {
  getAllBrands,
  createBrand,
  findById,
  findByStoreId,
  findOwnedById,
  findDuplicateName,
  updateBrand,
  delete: deleteBrand,
};
