const pool = require('../config/db');

async function getAllCategories(storeId) {
  const [rows] = await pool.query(
    `SELECT id, parent_id, category_name, is_active, owner_id, store_id, created_at, updated_at
     FROM tm_category WHERE store_id = ? ORDER BY id ASC`,
    [storeId]
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM tm_category WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function findByStoreId(id, storeId, { activeOnly = false } = {}) {
  const [rows] = await pool.query(
    `SELECT * FROM tm_category WHERE id = ? AND store_id = ? ${activeOnly ? 'AND is_active = 1' : ''} LIMIT 1`,
    [id, storeId]
  );
  return rows[0] || null;
}

async function findOwnedById(id, ownerId) {
  const [rows] = await pool.query(
    `SELECT c.* FROM tm_category c
     INNER JOIN tm_store s ON s.id = c.store_id
     WHERE c.id = ? AND s.owner_id = ? AND s.is_active = 1 LIMIT 1`,
    [id, ownerId]
  );
  return rows[0] || null;
}


async function wouldCreateCycle(categoryId, proposedParentId, storeId) {
  let cursor = proposedParentId;
  const visited = new Set();
  while (cursor !== null && cursor !== undefined) {
    if (Number(cursor) === Number(categoryId)) return true;
    if (visited.has(Number(cursor))) return true;
    visited.add(Number(cursor));
    const parent = await findByStoreId(cursor, storeId);
    if (!parent) return true;
    cursor = parent.parent_id;
  }
  return false;
}

async function findDuplicateName(categoryName, storeId, excludeId = null) {
  const [rows] = await pool.query(
    `SELECT id, category_name FROM tm_category
     WHERE store_id = ? AND LOWER(TRIM(category_name)) = LOWER(TRIM(?))
       AND (? IS NULL OR id <> ?) LIMIT 1`,
    [storeId, categoryName, excludeId, excludeId]
  );
  return rows[0] || null;
}

async function createCategory({ category_name, parent_id, owner_id, store_id }) {
  const [result] = await pool.query(
    `INSERT INTO tm_category (parent_id, category_name, owner_id, store_id)
     VALUES (?, ?, ?, ?)`,
    [parent_id || null, category_name, owner_id, store_id]
  );
  return findByStoreId(result.insertId, store_id);
}

async function updateCategory(id, storeId, { category_name, parent_id, is_active }) {
  const [result] = await pool.query(
    `UPDATE tm_category SET category_name = ?, parent_id = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND store_id = ?`,
    [category_name, parent_id || null, is_active, id, storeId]
  );
  if (!result.affectedRows) return null;
  return findByStoreId(id, storeId);
}

async function deleteCategory(id, storeId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT * FROM tm_category WHERE id = ? AND store_id = ? FOR UPDATE`,
      [id, storeId]
    );
    const category = rows[0] || null;
    if (!category) {
      await connection.rollback();
      return { category: null, productCount: 0, childCount: 0 };
    }

    const [[products]] = await connection.query(
      'SELECT COUNT(*) AS total FROM tm_product WHERE category_id = ? AND store_id = ?',
      [id, storeId]
    );
    const [[children]] = await connection.query(
      'SELECT COUNT(*) AS total FROM tm_category WHERE parent_id = ? AND store_id = ?',
      [id, storeId]
    );
    const productCount = Number(products.total || 0);
    const childCount = Number(children.total || 0);

    if (productCount || childCount) {
      await connection.rollback();
      return { category, productCount, childCount };
    }

    await connection.query('DELETE FROM tm_category WHERE id = ? AND store_id = ?', [id, storeId]);
    await connection.commit();
    return { category, productCount: 0, childCount: 0 };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  getAllCategories,
  findById,
  findByStoreId,
  findOwnedById,
  findDuplicateName,
  wouldCreateCycle,
  createCategory,
  updateCategory,
  deleteCategory,
};
