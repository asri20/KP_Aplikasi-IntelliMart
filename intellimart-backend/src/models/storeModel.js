
const pool = require('../config/db');

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT
       s.*,
       m.name AS manager_name
     FROM tm_store s
     LEFT JOIN tm_users m ON m.id = s.manager_id
     WHERE s.id = ?
     LIMIT 1`,
    [id]
  );

  return rows[0] || null;
}

// Memastikan toko aktif dan benar-benar milik Owner yang login.
async function findOwnedActiveStore(storeId, ownerId) {
  const [rows] = await pool.query(
    `SELECT id, store_name, owner_id, is_active
     FROM tm_store
     WHERE id = ?
       AND owner_id = ?
       AND is_active = 1
     LIMIT 1`,
    [storeId, ownerId]
  );

  return rows[0] || null;
}

async function findByManagerId(managerId) {
  const [rows] = await pool.query(
    `SELECT *
     FROM tm_store
     WHERE manager_id = ?
     ORDER BY id ASC
     LIMIT 1`,
    [managerId]
  );

  return rows[0] || null;
}

// Membuat toko dan Gudang Utama dalam satu transaksi.
async function createStore(storeData) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const {
      store_name,
      location,
      phone,
      owner_id,
      manager_id
    } = storeData;

    const [storeResult] = await connection.query(
      `INSERT INTO tm_store
        (
          store_name,
          location,
          phone,
          owner_id,
          manager_id,
          is_active,
          created_at,
          updated_at
        )
       VALUES (?, ?, ?, ?, ?, 1, NOW(), NOW())`,
      [
        store_name,
        location || null,
        phone || null,
        owner_id,
        manager_id || null
      ]
    );

    const storeId = storeResult.insertId;

    const [warehouseResult] = await connection.query(
      `INSERT INTO tm_warehouses
        (
          store_id,
          warehouse_name,
          is_default,
          is_active,
          created_at,
          updated_at
        )
       VALUES (?, 'Gudang Utama', 1, 1, NOW(), NOW())`,
      [storeId]
    );

    await connection.commit();

    return {
      id: storeId,
      store_name,
      location: location || null,
      phone: phone || null,
      owner_id,
      manager_id: manager_id || null,
      is_active: 1,
      default_warehouse: {
        warehouse_id: warehouseResult.insertId,
        warehouse_name: 'Gudang Utama',
        is_default: 1,
        is_active: 1
      }
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function assignManager(storeId, managerId) {
  const [result] = await pool.query(
    `UPDATE tm_store
     SET manager_id = ?, updated_at = NOW()
     WHERE id = ?`,
    [managerId, storeId]
  );

  return result.affectedRows > 0;
}


async function findByOwnerId(ownerId) {
  const [rows] = await pool.query(
    `SELECT
       s.id,
       s.store_name,
       s.location,
       s.phone,
       s.owner_id,
       s.manager_id,
       s.is_active,
       s.created_at,
       s.updated_at,

       m.name AS manager_name,

       (
         SELECT COUNT(DISTINCT v.product_id)
         FROM tr_product_stock ps
         INNER JOIN ms_product_variant v
           ON v.id = ps.variant_id
         WHERE ps.store_id = s.id
       ) AS total_products,

       (
         SELECT COUNT(*)
         FROM tt_transaction t
         WHERE t.store_id = s.id
       ) AS total_transactions,

       (
         SELECT COUNT(*)
         FROM tm_warehouses w
         WHERE w.store_id = s.id
           AND w.is_active = 1
       ) AS total_warehouses

     FROM tm_store s
     LEFT JOIN tm_users m
       ON m.id = s.manager_id

     WHERE s.owner_id = ?
     ORDER BY s.id DESC`,
    [ownerId]
  );

  return rows;
}


module.exports = {
  findById,
  findOwnedActiveStore,
  findByManagerId,
  createStore,
  assignManager,
  findByOwnerId
};
