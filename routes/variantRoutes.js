// routes/variantRoutes.js
// CRUD Varian Produk (ms_product_variant + tm_product + tr_product_stock)
const express = require('express');
const router = express.Router();
const pool = require('../config/db');

/**
 * Validasi & normalisasi body varian (dipakai POST dan PUT)
 * @returns {{ error: string } | { data: object }}
 */
const parseVariantPayload = (body = {}, requireProduct = false) => {
  const storeId = Number(body.store_id);
  const variantName = String(body.variant_name || '').trim();
  const sku = String(body.sku || '').trim();
  const barcode = String(body.barcode || '').trim() || null;
  const costPrice = Number(body.cost_price);
  const sellingPrice = Number(body.selling_price);
  const minStock = Number(body.min_stock || 0);
  const productId = body.product_id ? Number(body.product_id) : null;
  const newProductName = String(body.product_name || '').trim();

  if (!storeId) return { error: 'store_id wajib diisi.' };

  if (requireProduct && !productId && !newProductName) {
    return { error: 'Pilih produk yang sudah ada atau isi nama produk baru.' };
  }

  if (!variantName) return { error: 'Nama varian wajib diisi.' };
  if (!sku) return { error: 'SKU wajib diisi.' };

  if (body.cost_price === '' || !Number.isFinite(costPrice) || costPrice < 0) {
    return { error: 'Harga modal tidak valid.' };
  }

  if (body.selling_price === '' || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
    return { error: 'Harga jual tidak valid.' };
  }

  if (!Number.isFinite(minStock) || minStock < 0) {
    return { error: 'Stok minimum tidak valid.' };
  }

  return {
    data: {
      storeId,
      productId,
      newProductName,
      variantName,
      sku,
      barcode,
      costPrice,
      sellingPrice,
      minStock
    }
  };
};

const DUP_MESSAGE =
  'Data duplikat: SKU/barcode sudah dipakai di toko ini, atau nama varian sudah ada pada produk tersebut.';

/**
 * GET /api/variants?store_id=1
 * Daftar varian aktif beserta stok (untuk halaman manajemen)
 */
router.get('/', async (req, res) => {
  const { store_id } = req.query;

  if (!store_id) {
    return res.status(400).json({ message: 'Parameter store_id wajib diisi.' });
  }

  try {
    const [rows] = await pool.query(
      `
      SELECT
        v.id,
        v.product_id,
        p.product_name,
        v.variant_name,
        v.sku,
        v.barcode,
        v.cost_price,
        v.selling_price,
        COALESCE(ps.stock, 0) AS stock,
        COALESCE(ps.min_stock, 0) AS min_stock
      FROM ms_product_variant v
      JOIN tm_product p ON v.product_id = p.id
      LEFT JOIN tr_product_stock ps
        ON ps.variant_id = v.id
       AND ps.store_id = ?
      WHERE v.is_active = 1
        AND p.is_active = 1
        AND (ps.store_id IS NOT NULL OR v.store_id = ?)
      ORDER BY p.product_name ASC, v.variant_name ASC
      `,
      [store_id, store_id]
    );

    res.json(rows);
  } catch (err) {
    console.error('Error getVariants:', err);
    res.status(500).json({ message: err.message });
  }
});

/**
 * GET /api/variants/products?store_id=1
 * Daftar produk induk untuk dropdown
 */
router.get('/products', async (req, res) => {
  const { store_id } = req.query;

  if (!store_id) {
    return res.status(400).json({ message: 'Parameter store_id wajib diisi.' });
  }

  try {
    const [rows] = await pool.query(
      `
      SELECT id, product_name
      FROM tm_product
      WHERE is_active = 1
        AND (store_id = ? OR store_id IS NULL)
      ORDER BY product_name ASC
      `,
      [store_id]
    );

    res.json(rows);
  } catch (err) {
    console.error('Error getMasterProducts:', err);
    res.status(500).json({ message: err.message });
  }
});

/**
 * POST /api/variants
 * - product_id dikirim   -> tambah varian ke produk yang sudah ada
 * - product_name dikirim -> buat produk baru + varian pertamanya
 */
router.post('/', async (req, res) => {
  const parsed = parseVariantPayload(req.body, true);

  if ('error' in parsed) {
    return res.status(400).json({ message: parsed.error });
  }

  const d = parsed.data;
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    let productId = d.productId;
    let productName = d.newProductName;

    if (productId) {
      const [prodRows] = await conn.query(
        `SELECT id, product_name FROM tm_product WHERE id = ? AND is_active = 1`,
        [productId]
      );

      if (prodRows.length === 0) {
        await conn.rollback();
        return res.status(404).json({ message: 'Produk tidak ditemukan.' });
      }

      productName = prodRows[0].product_name;
    } else {
      const [prodResult] = await conn.query(
        `INSERT INTO tm_product (product_name, store_id, is_active) VALUES (?, ?, 1)`,
        [d.newProductName, d.storeId]
      );

      productId = prodResult.insertId;
    }

    const [variantResult] = await conn.query(
      `INSERT INTO ms_product_variant
         (product_id, store_id, variant_name, sku, barcode, cost_price, selling_price, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [productId, d.storeId, d.variantName, d.sku, d.barcode, d.costPrice, d.sellingPrice]
    );

    const variantId = variantResult.insertId;

    await conn.query(
      `INSERT INTO tr_product_stock (variant_id, store_id, stock, min_stock, base_price)
       VALUES (?, ?, 0, ?, ?)`,
      [variantId, d.storeId, d.minStock, d.sellingPrice]
    );

    await conn.commit();

    res.status(201).json({
      id: variantId,
      variant_id: variantId,
      product_id: productId,
      product_name: productName,
      variant_name: d.variantName,
      sku: d.sku,
      cost_price: d.costPrice
    });
  } catch (err) {
    await conn.rollback();
    console.error('Error createVariant:', err);

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: DUP_MESSAGE });
    }

    res.status(500).json({ message: err.message });
  } finally {
    conn.release();
  }
});

/**
 * PUT /api/variants/:id
 * Ubah data varian (produk induk tidak diubah di sini)
 */
router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!id) {
    return res.status(400).json({ message: 'ID varian tidak valid.' });
  }

  const parsed = parseVariantPayload(req.body, false);

  if ('error' in parsed) {
    return res.status(400).json({ message: parsed.error });
  }

  const d = parsed.data;
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [exist] = await conn.query(
      `SELECT id FROM ms_product_variant WHERE id = ? AND is_active = 1`,
      [id]
    );

    if (exist.length === 0) {
      await conn.rollback();
      return res.status(404).json({ message: 'Varian tidak ditemukan.' });
    }

    await conn.query(
      `UPDATE ms_product_variant
       SET variant_name = ?, sku = ?, barcode = ?, cost_price = ?, selling_price = ?
       WHERE id = ?`,
      [d.variantName, d.sku, d.barcode, d.costPrice, d.sellingPrice, id]
    );

    const [stockRows] = await conn.query(
      `SELECT variant_id FROM tr_product_stock WHERE variant_id = ? AND store_id = ?`,
      [id, d.storeId]
    );

    if (stockRows.length > 0) {
      await conn.query(
        `UPDATE tr_product_stock
         SET min_stock = ?, base_price = ?
         WHERE variant_id = ? AND store_id = ?`,
        [d.minStock, d.sellingPrice, id, d.storeId]
      );
    } else {
      await conn.query(
        `INSERT INTO tr_product_stock (variant_id, store_id, stock, min_stock, base_price)
         VALUES (?, ?, 0, ?, ?)`,
        [id, d.storeId, d.minStock, d.sellingPrice]
      );
    }

    await conn.commit();

    res.json({ success: true, id, message: 'Varian berhasil diperbarui.' });
  } catch (err) {
    await conn.rollback();
    console.error('Error updateVariant:', err);

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: DUP_MESSAGE });
    }

    res.status(500).json({ message: err.message });
  } finally {
    conn.release();
  }
});

/**
 * DELETE /api/variants/:id
 * Soft delete (is_active = 0) agar riwayat PO/transaksi tetap utuh.
 */
router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!id) {
    return res.status(400).json({ message: 'ID varian tidak valid.' });
  }

  try {
    const [result] = await pool.query(
      `UPDATE ms_product_variant SET is_active = 0 WHERE id = ? AND is_active = 1`,
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Varian tidak ditemukan.' });
    }

    res.json({ success: true, message: 'Varian berhasil dihapus.' });
  } catch (err) {
    console.error('Error deleteVariant:', err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;