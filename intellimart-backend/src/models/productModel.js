const pool = require('../config/db');

const ALLOWED_SORT = {
  product_id: 'p.id',
  product_name: 'p.product_name',
  created_at: 'p.created_at',
  updated_at: 'p.updated_at',
};

function normalizePagination(page, limit) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
  return { safePage, safeLimit, offset: (safePage - 1) * safeLimit };
}

/**
 * SELECT dasar produk per toko.
 * Menyertakan nama master, ringkasan varian, harga varian utama, dan total stok
 * (stok dibaca dari tr_product_stock, TIDAK diubah dari sini).
 * Varian utama = varian dengan id terkecil (varian default).
 */
const PRODUCT_SELECT = `
  SELECT p.*,
    s.store_name,
    c.category_name, b.brand_name, u.unit_name,
    pv.id AS primary_variant_id,
    pv.variant_name AS primary_variant_name,
    pv.sku, pv.barcode, pv.cost_price, pv.selling_price, pv.weight,
    (SELECT COUNT(*) FROM ms_product_variant v WHERE v.product_id = p.id) AS variant_count,
    (SELECT COALESCE(SUM(ps.stock), 0)
       FROM tr_product_stock ps
       INNER JOIN ms_product_variant v2 ON v2.id = ps.variant_id
      WHERE v2.product_id = p.id AND ps.store_id = p.store_id) AS total_stock
  FROM tm_product p
  INNER JOIN tm_store s ON s.id = p.store_id AND s.owner_id = p.owner_id
  LEFT JOIN tm_category c ON c.id = p.category_id AND c.store_id = p.store_id
  LEFT JOIN tm_brand b ON b.id = p.brand_id AND b.store_id = p.store_id
  LEFT JOIN tm_unit u ON u.id = p.unit_id AND u.store_id = p.store_id
  LEFT JOIN ms_product_variant pv
    ON pv.id = (SELECT MIN(v3.id) FROM ms_product_variant v3 WHERE v3.product_id = p.id)
`;

function buildFilters({ search, category, brand, status }, baseConditions, baseParams) {
  const conditions = [...baseConditions];
  const params = [...baseParams];
  if (search) {
    conditions.push('(p.product_name LIKE ? OR EXISTS (SELECT 1 FROM ms_product_variant sv WHERE sv.product_id = p.id AND (sv.sku LIKE ? OR sv.barcode LIKE ?)))');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (category) { conditions.push('p.category_id = ?'); params.push(category); }
  if (brand) { conditions.push('p.brand_id = ?'); params.push(brand); }
  if (status === 'active') conditions.push('p.is_active = 1');
  if (status === 'inactive') conditions.push('p.is_active = 0');
  return { conditions, params };
}

// Daftar produk satu toko (wajib owner_id + store_id).
async function findAllByStore(ownerId, storeId, search, category, brand, page = 1, limit = 10, sort = 'product_id', order = 'ASC', status = 'all') {
  const sortColumn = ALLOWED_SORT[sort] || 'p.id';
  const sortOrder = String(order).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  const { conditions, params } = buildFilters(
    { search, category, brand, status },
    ['p.owner_id = ?', 'p.store_id = ?'],
    [ownerId, storeId]
  );
  const { safeLimit, offset } = normalizePagination(page, limit);

  const [rows] = await pool.query(
    `${PRODUCT_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${sortColumn} ${sortOrder}
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM tm_product p WHERE ${conditions.join(' AND ')}`,
    params
  );
  return { rows, total: Number(total) };
}

// Ringkasan produk SEMUA toko aktif milik Owner (halaman Produk global, tanpa CRUD).
async function findOverviewByOwner(ownerId, { storeId, search, category, brand, status, page = 1, limit = 10, sort = 'product_id', order = 'ASC' } = {}) {
  const sortColumn = ALLOWED_SORT[sort] || 'p.id';
  const sortOrder = String(order).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  const base = ['p.owner_id = ?', 's.is_active = 1'];
  const baseParams = [ownerId];
  if (storeId) { base.push('p.store_id = ?'); baseParams.push(storeId); }
  const { conditions, params } = buildFilters({ search, category, brand, status }, base, baseParams);
  const { safeLimit, offset } = normalizePagination(page, limit);

  const [rows] = await pool.query(
    `${PRODUCT_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY s.store_name ASC, ${sortColumn} ${sortOrder}
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
       FROM tm_product p
       INNER JOIN tm_store s ON s.id = p.store_id AND s.owner_id = p.owner_id
      WHERE ${conditions.join(' AND ')}`,
    params
  );
  return { rows, total: Number(total) };
}

async function findByIdInStore(id, ownerId) {
  const [rows] = await pool.query(
    `${PRODUCT_SELECT}
     WHERE p.id = ? AND p.owner_id = ? AND s.is_active = 1
     LIMIT 1`,
    [id, ownerId]
  );
  return rows[0] || null;
}

async function findByIdAndStore(id, ownerId, storeId) {
  const [rows] = await pool.query(
    `${PRODUCT_SELECT}
     WHERE p.id = ? AND p.owner_id = ? AND p.store_id = ?
     LIMIT 1`,
    [id, ownerId, storeId]
  );
  return rows[0] || null;
}

/**
 * Membuat produk + varian default + baris harga/stok toko dalam SATU transaksi.
 * - Sesuai dokumen: setiap produk minimal punya 1 varian (varian default).
 * - tr_product_stock dibuat dengan stock = 0. Stok awal hanya lewat stock-movements.
 * - base_price toko disinkronkan dari selling_price varian.
 */
async function createForStore({ owner_id, store_id, product_name, description, category_id, brand_id, unit_id, is_active }, variant = {}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [productResult] = await conn.query(
      `INSERT INTO tm_product
        (owner_id, store_id, product_name, description, category_id, brand_id, unit_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [owner_id, store_id, product_name, description || null, category_id || null, brand_id || null, unit_id || null, is_active ?? 1]
    );
    const productId = productResult.insertId;

    const sku = variant.sku || `SKU-${store_id}-${productId}`;
    const sellingPrice = variant.selling_price ?? 0;

    const [variantResult] = await conn.query(
      `INSERT INTO ms_product_variant
        (product_id, store_id, variant_name, sku, barcode, cost_price, selling_price, weight, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productId, store_id, variant.variant_name || 'Default', sku,
        variant.barcode || null, variant.cost_price ?? 0, sellingPrice,
        variant.weight ?? null, is_active ?? 1,
      ]
    );

    await conn.query(
      `INSERT INTO tr_product_stock (store_id, variant_id, stock, base_price, min_stock)
       VALUES (?, ?, 0, ?, ?)`,
      [store_id, variantResult.insertId, sellingPrice, variant.min_stock ?? 0]
    );

    await conn.commit();
    return findByIdAndStore(productId, owner_id, store_id);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function updateForStore(id, ownerId, storeId, { product_name, description, category_id, brand_id, unit_id, is_active }) {
  await pool.query(
    `UPDATE tm_product SET product_name = ?, description = ?, category_id = ?, brand_id = ?, unit_id = ?,
       is_active = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND owner_id = ? AND store_id = ?`,
    [product_name, description || null, category_id || null, brand_id || null, unit_id || null, is_active, id, ownerId, storeId]
  );
  // MySQL melaporkan affectedRows = 0 bila nilai tidak berubah, jadi selalu baca ulang.
  return findByIdAndStore(id, ownerId, storeId);
}

/**
 * Nonaktifkan produk (soft delete). Riwayat transaksi & pergerakan stok tetap utuh.
 * Produk dan seluruh variannya menjadi is_active = 0 (tidak tampil di POS).
 */
async function deactivateForStore(id, ownerId, storeId) {
  const existing = await findByIdAndStore(id, ownerId, storeId);
  if (!existing) return null;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      'UPDATE tm_product SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ? AND store_id = ?',
      [id, ownerId, storeId]
    );
    await conn.query(
      'UPDATE ms_product_variant SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE product_id = ? AND store_id = ?',
      [id, storeId]
    );
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  return findByIdAndStore(id, ownerId, storeId);
}

// Hapus FISIK hanya untuk produk tanpa varian/gambar/konversi (tidak dipakai route; disimpan untuk kompatibilitas).
async function deleteForStore(id, ownerId, storeId) {
  const existing = await findByIdAndStore(id, ownerId, storeId);
  if (!existing) return null;

  const [variants] = await pool.query('SELECT id FROM ms_product_variant WHERE product_id = ? LIMIT 1', [id]);
  if (variants.length) {
    const error = new Error('Produk masih memiliki varian. Nonaktifkan produk atau kelola variannya terlebih dahulu.');
    error.code = 'PRODUCT_HAS_VARIANTS';
    throw error;
  }

  const [[images]] = await pool.query('SELECT COUNT(*) AS total FROM tm_product_image WHERE product_id = ?', [id]);
  const [[conversions]] = await pool.query('SELECT COUNT(*) AS total FROM tm_unit_conversion WHERE product_id = ?', [id]);
  if (Number(images.total || 0) || Number(conversions.total || 0)) {
    const error = new Error('Produk masih memiliki gambar atau data konversi satuan. Hapus/nonaktifkan relasi tersebut terlebih dahulu.');
    error.code = 'PRODUCT_HAS_DEPENDENCIES';
    throw error;
  }

  await pool.query('DELETE FROM tm_product WHERE id = ? AND owner_id = ? AND store_id = ?', [id, ownerId, storeId]);
  return existing;
}

// Legacy methods retained temporarily for controllers outside this patch.
// New product routes must use the store-scoped methods above.
async function findAll(ownerId, search, category, brand, page = 1, limit = 10, sort = 'product_id', order = 'ASC') {
  const sortColumn = ALLOWED_SORT[sort] || 'p.id';
  const sortOrder = String(order).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  const conditions = ['p.owner_id = ?'];
  const params = [ownerId];
  if (search) { conditions.push('p.product_name LIKE ?'); params.push(`%${search}%`); }
  if (category) { conditions.push('p.category_id = ?'); params.push(category); }
  if (brand) { conditions.push('p.brand_id = ?'); params.push(brand); }
  const { safeLimit, offset } = normalizePagination(page, limit);
  const [rows] = await pool.query(
    `SELECT p.*, c.category_name, b.brand_name, u.unit_name FROM tm_product p
     LEFT JOIN tm_category c ON c.id = p.category_id
     LEFT JOIN tm_brand b ON b.id = p.brand_id
     LEFT JOIN tm_unit u ON u.id = p.unit_id
     WHERE ${conditions.join(' AND ')} ORDER BY ${sortColumn} ${sortOrder} LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );
  return rows;
}

async function findById(id, ownerId) {
  const [rows] = await pool.query(
    `SELECT p.*, c.category_name, b.brand_name, u.unit_name FROM tm_product p
     LEFT JOIN tm_category c ON c.id = p.category_id
     LEFT JOIN tm_brand b ON b.id = p.brand_id
     LEFT JOIN tm_unit u ON u.id = p.unit_id
     WHERE p.id = ? AND p.owner_id = ? LIMIT 1`,
    [id, ownerId]
  );
  return rows[0] || null;
}

async function create(data) {
  const [result] = await pool.query(
    `INSERT INTO tm_product (owner_id, product_name, description, category_id, brand_id, unit_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [data.owner_id, data.product_name, data.description || null, data.category_id || null, data.brand_id || null, data.unit_id || null, data.is_active ?? 1]
  );
  return findById(result.insertId, data.owner_id);
}

async function update(id, ownerId, data) {
  await pool.query(
    `UPDATE tm_product SET product_name = ?, description = ?, category_id = ?, brand_id = ?, unit_id = ?, is_active = ?,
       updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ?`,
    [data.product_name, data.description || null, data.category_id || null, data.brand_id || null, data.unit_id || null, data.is_active ?? 1, id, ownerId]
  );
  return findById(id, ownerId);
}

async function deleteProduct(id, ownerId) {
  const existing = await findById(id, ownerId);
  if (!existing) return null;
  const [variants] = await pool.query('SELECT id FROM ms_product_variant WHERE product_id = ? LIMIT 1', [id]);
  if (variants.length) throw new Error('Produk ini masih memiliki varian yang terdaftar, hapus variannya terlebih dahulu');
  await pool.query('DELETE FROM tm_product WHERE id = ? AND owner_id = ?', [id, ownerId]);
  return existing;
}

module.exports = {
  findAllByStore,
  findOverviewByOwner,
  findByIdInStore,
  findByIdAndStore,
  createForStore,
  updateForStore,
  deactivateForStore,
  deleteForStore,
  // backward-compatible methods (dipakai productImageController, unitConversionController, dll.)
  findAll,
  findById,
  create,
  update,
  delete: deleteProduct,
};