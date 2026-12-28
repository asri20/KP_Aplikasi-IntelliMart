// routes/products.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');

/**
 * 1. GET /api/products
 * Ambil daftar produk berdasarkan cabang toko (store_id)
 * Mendukung filteropsional: ?store_id=1&search=indomie&category_id=2
 */
router.get('/', async (req, res) => {
  const { store_id, search, category_id } = req.query;

  if (!store_id) {
    return res.status(400).json({ error: 'Parameter store_id wajib diisi.' });
  }

  try {
    let queryText = `
      SELECT 
        p.id AS product_id,
        p.product_name,
        v.id AS variant_id,
        v.variant_name,
        v.sku,
        ps.store_id,
        ps.stock,
        ps.min_stock,
        ps.base_price,
        ps.price_code_id,
        pc.code AS price_code,
        ps.discount_store
      FROM tr_product_stock ps
      JOIN ms_product_variant v ON ps.variant_id = v.id
      JOIN tm_product p ON v.product_id = p.id
      LEFT JOIN tm_price_code pc ON ps.price_code_id = pc.id
      WHERE ps.store_id = ?
    `;

    const queryParams = [store_id];

    // Filter pencarian berdasarkan nama produk atau SKU
    if (search) {
      queryText += ` AND (p.product_name LIKE ? OR v.sku LIKE ?)`;
      queryParams.push(`%${search}%`, `%${search}%`);
    }

    // Filter berdasarkan kategori
    if (category_id) {
      queryText += ` AND p.category_id = ?`;
      queryParams.push(category_id);
    }

    const [rows] = await pool.query(queryText, queryParams);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/products/master
 * Daftar produk induk (tm_product) untuk dropdown saat menambah varian baru
 */
router.get('/master', async (req, res) => {
  const { store_id } = req.query;

  if (!store_id) {
    return res.status(400).json({
      success: false,
      message: 'Parameter store_id wajib diisi.'
    });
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

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * GET /api/products/variants
 * Mengambil daftar varian produk untuk Purchase Order
 */
router.get('/variants', async (req, res) => {
  const { store_id } = req.query;

  if (!store_id) {
    return res.status(400).json({
      success: false,
      message: 'Parameter store_id wajib diisi.'
    });
  }

  try {
    const queryText = `
      SELECT
        v.id AS id,
        v.id AS variant_id,
        p.id AS product_id,
        p.product_name,
        v.variant_name,
        v.sku,
        v.cost_price
      FROM ms_product_variant v
      JOIN tm_product p
        ON v.product_id = p.id
      JOIN tr_product_stock ps
        ON ps.variant_id = v.id
       AND ps.store_id = ?
      WHERE v.is_active = 1
        AND p.is_active = 1
      ORDER BY p.product_name ASC, v.variant_name ASC
    `;

    const [rows] = await pool.query(queryText, [store_id]);

    res.json(rows);
  } catch (err) {
    console.error('Error getProductVariants:', err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

/**
 * POST /api/products/variants
 * Tambah varian produk baru.
 * - Jika product_id dikirim  -> varian ditambahkan ke produk yang sudah ada.
 * - Jika product_name dikirim -> produk baru dibuat sekaligus varian pertamanya.
 * Sekaligus membuat baris stok awal (0) di tr_product_stock untuk toko tsb,
 * agar varian muncul di GET /variants (yang melakukan JOIN ke tr_product_stock).
 *
 * Body: {
 *   store_id, product_id?, product_name?, variant_name, sku,
 *   barcode?, cost_price, selling_price, min_stock?
 * }
 */
router.post('/variants', async (req, res) => {
  const {
    store_id,
    product_id,
    product_name,
    variant_name,
    sku,
    barcode,
    cost_price,
    selling_price,
    min_stock
  } = req.body || {};

  const storeId = Number(store_id);
  const variantName = String(variant_name || '').trim();
  const skuValue = String(sku || '').trim();
  const barcodeValue = String(barcode || '').trim() || null;
  const costPrice = Number(cost_price);
  const sellingPrice = Number(selling_price);
  const minStock = Number(min_stock || 0);
  const newProductName = String(product_name || '').trim();

  // ---------- Validasi ----------
  if (!storeId) {
    return res.status(400).json({ message: 'store_id wajib diisi.' });
  }

  if (!product_id && !newProductName) {
    return res.status(400).json({
      message: 'Pilih produk yang sudah ada atau isi nama produk baru.'
    });
  }

  if (!variantName) {
    return res.status(400).json({ message: 'Nama varian wajib diisi.' });
  }

  if (!skuValue) {
    return res.status(400).json({ message: 'SKU wajib diisi.' });
  }

  if (!Number.isFinite(costPrice) || costPrice < 0) {
    return res.status(400).json({ message: 'Harga modal tidak valid.' });
  }

  if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
    return res.status(400).json({ message: 'Harga jual tidak valid.' });
  }

  if (!Number.isFinite(minStock) || minStock < 0) {
    return res.status(400).json({ message: 'Stok minimum tidak valid.' });
  }

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    let productId = product_id ? Number(product_id) : null;
    let productName = newProductName;

    if (productId) {
      // Produk yang sudah ada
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
      // Produk baru
      const [prodResult] = await conn.query(
        `INSERT INTO tm_product (product_name, store_id, is_active)
         VALUES (?, ?, 1)`,
        [newProductName, storeId]
      );

      productId = prodResult.insertId;
    }

    // Varian baru
    const [variantResult] = await conn.query(
      `INSERT INTO ms_product_variant
         (product_id, store_id, variant_name, sku, barcode, cost_price, selling_price, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        productId,
        storeId,
        variantName,
        skuValue,
        barcodeValue,
        costPrice,
        sellingPrice
      ]
    );

    const variantId = variantResult.insertId;

    // Stok awal 0 agar varian muncul di daftar PO
    await conn.query(
      `INSERT INTO tr_product_stock
         (variant_id, store_id, stock, min_stock, base_price)
       VALUES (?, ?, 0, ?, ?)`,
      [variantId, storeId, minStock, sellingPrice]
    );

    await conn.commit();

    res.status(201).json({
      id: variantId,
      variant_id: variantId,
      product_id: productId,
      product_name: productName,
      variant_name: variantName,
      sku: skuValue,
      cost_price: costPrice
    });
  } catch (err) {
    await conn.rollback();

    console.error('Error createVariant:', err);

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message:
          'Data duplikat: SKU/barcode sudah dipakai di toko ini, atau nama varian sudah ada pada produk tersebut.'
      });
    }

    res.status(500).json({ message: err.message });
  } finally {
    conn.release();
  }
});

/**
 * 2. POST /api/products/calculate-price
 * Hitung harga akhir secara dinamis (Base Price / Tier Price + Diskon Toko)
 * Body JSON: { "price_code_id": 1, "quantity": 10, "base_price": 5000, "discount_store": 5 }
 */
router.post('/calculate-price', async (req, res) => {
  const { price_code_id, quantity, base_price, discount_store = 0 } = req.body;

  if (!quantity || base_price === undefined) {
    return res.status(400).json({ error: 'Data quantity dan base_price wajib dikirim.' });
  }

  try {
    let unitPrice = parseFloat(base_price);
    let appliedTier = false;

    // Jika produk memiliki kode harga bertingkat, cek tr_tier_price
    if (price_code_id) {
      const queryTier = `
        SELECT unit_price 
        FROM tr_tier_price
        WHERE price_code_id = ? AND ? >= min_qty AND ? <= max_qty
        LIMIT 1;
      `;
      const [tierRows] = await pool.query(queryTier, [price_code_id, quantity, quantity]);

      if (tierRows.length > 0) {
        unitPrice = parseFloat(tierRows[0].unit_price);
        appliedTier = true;
      }
    }

    // Terapkan diskon tambahan toko (persen) jika ada
    const discountAmount = (unitPrice * parseFloat(discount_store)) / 100;
    const finalUnitPrice = unitPrice - discountAmount;
    const totalPrice = finalUnitPrice * parseInt(quantity);

    res.json({
      original_base_price: parseFloat(base_price),
      tier_applied: appliedTier,
      unit_price_before_discount: unitPrice,
      discount_store_percent: parseFloat(discount_store),
      final_unit_price: finalUnitPrice,
      quantity: parseInt(quantity),
      total_price: totalPrice
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 3. GET /api/products/low-stock
 * Mengambil daftar produk yang stoknya di bawah batas minimum (menggunakan View vw_low_stock_alert)
 */
router.get('/low-stock', async (req, res) => {
  const { store_id } = req.query;

  try {
    let queryText = `SELECT * FROM vw_low_stock_alert`;
    const queryParams = [];

    if (store_id) {
      queryText += ` WHERE store_id = ?`;
      queryParams.push(store_id);
    }

    const [rows] = await pool.query(queryText, queryParams);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;