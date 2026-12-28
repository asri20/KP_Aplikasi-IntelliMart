// routes/masterData.js
// CRUD Supplier & Varian Produk
//
// Daftarkan di server/app utama:
//   app.use('/api', require('./routes/masterData'));
//
// ============================================================
// ASUMSI - SESUAIKAN DENGAN DATABASE KAMU
// ============================================================
const pool = require('../services/db'); // adapter: jalan di pg Pool maupun Sequelize

const T = {
  supplier: 'suppliers', // nama tabel supplier
  variant: 'product_variants', // nama tabel varian
  product: 'products', // nama tabel produk
};

// Kolom yang dipakai (ubah kalau nama kolom di DB berbeda)
const C = {
  supplierId: 'supplier_id',
  variantId: 'variant_id',
  productId: 'product_id',
  productName: 'name', // kolom nama di tabel products
};
// ============================================================

const express = require('express');
const router = express.Router();

// ---------- Helper ----------
const handleError = (res, err, fallback = 'Terjadi kesalahan pada server') => {
  console.error(err);

  // 23505 = unique_violation (mis. SKU / nama supplier sudah ada)
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Data dengan nilai tersebut sudah ada (duplikat).' });
  }
  // 23503 = foreign_key_violation (data masih dipakai tabel lain, mis. PO)
  if (err.code === '23503') {
    return res.status(409).json({
      error: 'Data tidak bisa dihapus/diubah karena masih dipakai data lain (mis. Purchase Order).',
    });
  }
  // 23502 = not_null_violation
  if (err.code === '23502') {
    return res.status(400).json({ error: `Kolom wajib belum diisi: ${err.column || ''}` });
  }
  return res.status(500).json({ error: fallback });
};

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const toNum = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

// ============================================================
// SUPPLIER
// ============================================================
const SUPPLIER_COLS = `${C.supplierId}, name, contact_person, phone, email, address`;

router.get('/suppliers', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${SUPPLIER_COLS} FROM ${T.supplier} ORDER BY name ASC`
    );
    res.json(rows);
  } catch (err) {
    handleError(res, err, 'Gagal mengambil data supplier');
  }
});

router.post('/suppliers', async (req, res) => {
  const name = str(req.body.name);
  if (!name) return res.status(400).json({ error: 'Nama supplier wajib diisi.' });

  try {
    const { rows } = await pool.query(
      `INSERT INTO ${T.supplier} (name, contact_person, phone, email, address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${SUPPLIER_COLS}`,
      [
        name,
        str(req.body.contact_person) || null,
        str(req.body.phone) || null,
        str(req.body.email) || null,
        str(req.body.address) || null,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    handleError(res, err, 'Gagal menambah supplier');
  }
});

router.put('/suppliers/:id', async (req, res) => {
  const name = str(req.body.name);
  if (!name) return res.status(400).json({ error: 'Nama supplier wajib diisi.' });

  try {
    const { rows } = await pool.query(
      `UPDATE ${T.supplier}
          SET name = $1, contact_person = $2, phone = $3, email = $4, address = $5
        WHERE ${C.supplierId} = $6
        RETURNING ${SUPPLIER_COLS}`,
      [
        name,
        str(req.body.contact_person) || null,
        str(req.body.phone) || null,
        str(req.body.email) || null,
        str(req.body.address) || null,
        Number(req.params.id),
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
    res.json(rows[0]);
  } catch (err) {
    handleError(res, err, 'Gagal mengubah supplier');
  }
});

router.delete('/suppliers/:id', async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM ${T.supplier} WHERE ${C.supplierId} = $1`,
      [Number(req.params.id)]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
    res.json({ message: 'Supplier berhasil dihapus.' });
  } catch (err) {
    handleError(res, err, 'Gagal menghapus supplier');
  }
});

// ============================================================
// VARIAN PRODUK
// ============================================================
const VARIANT_SELECT = `
  v.${C.variantId}   AS variant_id,
  v.${C.productId}   AS product_id,
  p.${C.productName} AS product_name,
  v.variant_name,
  v.sku,
  v.cost_price,
  v.price
`;

const VARIANT_FROM = `
  FROM ${T.variant} v
  LEFT JOIN ${T.product} p ON p.${C.productId} = v.${C.productId}
`;

// Dropdown produk untuk form varian.
// (Didaftarkan SEBELUM '/variants/:id' supaya tidak dianggap sebagai :id)
router.get('/variants/product-options', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${C.productId} AS product_id, ${C.productName} AS name
         FROM ${T.product}
        ORDER BY ${C.productName} ASC`
    );
    res.json(rows);
  } catch (err) {
    handleError(res, err, 'Gagal mengambil data produk');
  }
});

router.get('/variants', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${VARIANT_SELECT} ${VARIANT_FROM}
        ORDER BY p.${C.productName} ASC, v.variant_name ASC`
    );
    res.json(rows);
  } catch (err) {
    handleError(res, err, 'Gagal mengambil data varian');
  }
});

const validateVariant = (body) => {
  const product_id = toNum(body.product_id);
  const variant_name = str(body.variant_name);
  const sku = str(body.sku);
  const cost_price = toNum(body.cost_price);
  const price = toNum(body.price);

  if (!Number.isInteger(product_id) || product_id <= 0) return { error: 'Produk wajib dipilih.' };
  if (!variant_name) return { error: 'Nama varian wajib diisi.' };
  if (!sku) return { error: 'SKU wajib diisi.' };
  if (!Number.isFinite(cost_price) || cost_price < 0) return { error: 'Harga modal tidak valid.' };
  if (!Number.isFinite(price) || price < 0) return { error: 'Harga jual tidak valid.' };

  return { data: { product_id, variant_name, sku, cost_price, price } };
};

router.post('/variants', async (req, res) => {
  const { data, error } = validateVariant(req.body);
  if (error) return res.status(400).json({ error });

  try {
    const inserted = await pool.query(
      `INSERT INTO ${T.variant} (${C.productId}, variant_name, sku, cost_price, price)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${C.variantId} AS variant_id`,
      [data.product_id, data.variant_name, data.sku, data.cost_price, data.price]
    );

    const { rows } = await pool.query(
      `SELECT ${VARIANT_SELECT} ${VARIANT_FROM} WHERE v.${C.variantId} = $1`,
      [inserted.rows[0].variant_id]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    handleError(res, err, 'Gagal menambah varian');
  }
});

router.put('/variants/:id', async (req, res) => {
  const { data, error } = validateVariant(req.body);
  if (error) return res.status(400).json({ error });

  try {
    const updated = await pool.query(
      `UPDATE ${T.variant}
          SET ${C.productId} = $1, variant_name = $2, sku = $3, cost_price = $4, price = $5
        WHERE ${C.variantId} = $6
        RETURNING ${C.variantId} AS variant_id`,
      [data.product_id, data.variant_name, data.sku, data.cost_price, data.price, Number(req.params.id)]
    );
    if (updated.rows.length === 0) return res.status(404).json({ error: 'Varian tidak ditemukan.' });

    const { rows } = await pool.query(
      `SELECT ${VARIANT_SELECT} ${VARIANT_FROM} WHERE v.${C.variantId} = $1`,
      [Number(req.params.id)]
    );
    res.json(rows[0]);
  } catch (err) {
    handleError(res, err, 'Gagal mengubah varian');
  }
});

router.delete('/variants/:id', async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM ${T.variant} WHERE ${C.variantId} = $1`,
      [Number(req.params.id)]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Varian tidak ditemukan.' });
    res.json({ message: 'Varian berhasil dihapus.' });
  } catch (err) {
    handleError(res, err, 'Gagal menghapus varian');
  }
});

module.exports = router;