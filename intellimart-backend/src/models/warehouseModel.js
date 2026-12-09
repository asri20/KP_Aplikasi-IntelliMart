
const pool = require('../config/db');

// Memastikan gudang berada di toko aktif milik Owner.
async function findOwnedWarehouse(warehouseId, ownerId) {
  const [rows] = await pool.query(
    `SELECT
       w.warehouse_id,
       w.store_id,
       w.warehouse_name,
       w.is_default,
       w.is_active,
       w.created_at,
       w.updated_at
     FROM tm_warehouses w
     INNER JOIN tm_store s ON s.id = w.store_id
     WHERE w.warehouse_id = ?
       AND s.owner_id = ?
       AND s.is_active = 1
     LIMIT 1`,
    [warehouseId, ownerId]
  );

  return rows[0] || null;
}

// Mengambil seluruh gudang dari satu toko milik Owner.
async function findByStoreId(storeId, ownerId) {
  const [rows] = await pool.query(
    `SELECT
       w.warehouse_id,
       w.store_id,
       w.warehouse_name,
       w.is_default,
       w.is_active,
       w.created_at,
       w.updated_at
     FROM tm_warehouses w
     INNER JOIN tm_store s ON s.id = w.store_id
     WHERE w.store_id = ?
       AND s.owner_id = ?
     ORDER BY w.is_default DESC, w.warehouse_id ASC`,
    [storeId, ownerId]
  );

  return rows;
}

// Membuat gudang tambahan.
async function create(storeId, warehouseName) {
  const [result] = await pool.query(
    `INSERT INTO tm_warehouses
      (
        store_id,
        warehouse_name,
        is_default,
        is_active,
        created_at,
        updated_at
      )
     VALUES (?, ?, 0, 1, NOW(), NOW())`,
    [storeId, warehouseName]
  );

  return result.insertId;
}

// Mengubah nama gudang.
async function updateName(warehouseId, warehouseName) {
  const [result] = await pool.query(
    `UPDATE tm_warehouses
     SET warehouse_name = ?,
         updated_at = NOW()
     WHERE warehouse_id = ?`,
    [warehouseName, warehouseId]
  );

  return result.affectedRows > 0;
}

// Mengatur gudang sebagai default.
// Perubahan dua baris dilakukan dalam satu transaksi.
async function setDefault(warehouseId, storeId) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // Pastikan gudang tujuan aktif.
    const [targetRows] = await connection.query(
      `SELECT warehouse_id
       FROM tm_warehouses
       WHERE warehouse_id = ?
         AND store_id = ?
         AND is_active = 1
       LIMIT 1
       FOR UPDATE`,
      [warehouseId, storeId]
    );

    if (targetRows.length === 0) {
      await connection.rollback();
      return false;
    }

    await connection.query(
      `UPDATE tm_warehouses
       SET is_default = 0,
           updated_at = NOW()
       WHERE store_id = ?`,
      [storeId]
    );

    await connection.query(
      `UPDATE tm_warehouses
       SET is_default = 1,
           updated_at = NOW()
       WHERE warehouse_id = ?
         AND store_id = ?`,
      [warehouseId, storeId]
    );

    await connection.commit();

    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Mengaktifkan atau menonaktifkan gudang.
// Gudang default aktif tidak boleh dinonaktifkan.
async function setActive(warehouseId, isActive) {
  const [rows] = await pool.query(
    `SELECT warehouse_id, is_default, is_active
     FROM tm_warehouses
     WHERE warehouse_id = ?
     LIMIT 1`,
    [warehouseId]
  );

  if (!rows.length) {
    return {
      success: false,
      reason: 'NOT_FOUND'
    };
  }

  const warehouse = rows[0];

  if (Number(isActive) === 0 && Number(warehouse.is_default) === 1) {
    return {
      success: false,
      reason: 'DEFAULT_WAREHOUSE'
    };
  }

  await pool.query(
    `UPDATE tm_warehouses
     SET is_active = ?,
         updated_at = NOW()
     WHERE warehouse_id = ?`,
    [Number(isActive), warehouseId]
  );

  return {
    success: true
  };
}

module.exports = {
  findOwnedWarehouse,
  findByStoreId,
  create,
  updateName,
  setDefault,
  setActive
};
