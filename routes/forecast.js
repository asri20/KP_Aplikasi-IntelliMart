// routes/forecast.js
// Prediksi kebutuhan pembelian (WMA & SES) + rekomendasi supplier
// Versi MySQL (mysql2/promise): placeholder "?" dan `const [rows] = await pool.query(...)`
//
// Daftarkan di server.js:
//   app.use('/api/forecast', require('./routes/forecast'));
//
// Endpoint:
//   GET /api/forecast/purchase-needs?store_id=1&periods=12&coverage=2
//   GET /api/forecast/supplier-recommendation?store_id=1&variant_id=10

const express = require('express');
const pool = require('../config/db');
const F = require('../services/forecasting');

const router = express.Router();

// ============================================================
// QUERY SQL (MySQL) - disesuaikan dengan skema database IntelliMart
//
//   Penjualan : tt_transaction (header) + tt_transaction_detail (quantity per variant)
//   Stok      : tm_inventory (per gudang) + tm_warehouses (gudang -> toko)
//   PO        : tt_purchase_order (id) + tt_purchase_order_detail (po_id) + tm_supplier
//   Varian    : ms_product_variant + tm_product (nama produk)
// ============================================================

// Awal minggu (Senin) dari minggu berjalan
const WEEK_START_SQL = `
  SELECT DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY), '%Y-%m-%d') AS week_start
`;

// Status transaksi yang TIDAK dihitung sebagai penjualan.
// Cek nilai status asli: SELECT DISTINCT status FROM tt_transaction;
const EXCLUDED_STATUSES = ['CANCELLED', 'CANCELED', 'VOID', 'REFUNDED', 'FAILED', 'RETURNED'];

// Penjualan per varian per minggu (minggu dimulai Senin).
// params: store_id, tanggal awal, awal minggu berjalan (minggu berjalan tidak ikut dihitung)
const SALES_SQL = `
  SELECT d.variant_id,
         DATE_FORMAT(DATE_SUB(DATE(t.created_at), INTERVAL WEEKDAY(t.created_at) DAY), '%Y-%m-%d') AS period,
         SUM(d.quantity) AS qty
    FROM tt_transaction_detail d
    JOIN tt_transaction t ON t.id = d.transaction_id
   WHERE t.store_id = ?
     AND t.created_at >= ?
     AND t.created_at <  ?
     AND UPPER(COALESCE(t.status, '')) NOT IN (${EXCLUDED_STATUSES.map((x) => `'${x}'`).join(', ')})
   GROUP BY d.variant_id, period
`;

// Stok saat ini per varian = total semua gudang aktif milik toko
const STOCK_SQL = `
  SELECT i.variant_id, SUM(i.stock_qty) AS qty
    FROM tm_inventory i
    JOIN tm_warehouses w ON w.warehouse_id = i.warehouse_id
   WHERE w.store_id = ?
     AND w.is_active = 1
   GROUP BY i.variant_id
`;

// Info varian: nama produk, nama varian, SKU
const VARIANT_SQL = `
  SELECT v.id AS variant_id,
         p.product_name AS product_name,
         v.variant_name AS variant_name,
         v.sku AS sku
    FROM ms_product_variant v
    LEFT JOIN tm_product p ON p.id = v.product_id
`;

// Riwayat PO per varian per supplier (terbaru -> lama)
const PO_LINES_SQL = `
  SELECT d.variant_id,
         po.supplier_id,
         sp.supplier_name AS supplier_name,
         po.id AS po_id,
         po.status,
         d.unit_price,
         d.qty_ordered,
         d.qty_received
    FROM tt_purchase_order_detail d
    JOIN tt_purchase_order po ON po.id = d.po_id
    JOIN tm_supplier sp       ON sp.id = po.supplier_id
   WHERE po.store_id = ?
   ORDER BY po.order_date DESC, po.id DESC
`;

// ============================================================

const toInt = (v, def, min, max) => {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(Math.max(n, min), max);
};

// MySQL mengembalikan DECIMAL sebagai string -> ubah ke number
const normalizePoLines = (rows) =>
  rows.map((r) => ({
    variant_id: Number(r.variant_id),
    supplier_id: Number(r.supplier_id),
    supplier_name: r.supplier_name,
    po_id: Number(r.po_id),
    status: r.status,
    unit_price: Number(r.unit_price),
    qty_ordered: Number(r.qty_ordered),
    qty_received: Number(r.qty_received),
  }));

const groupLinesByVariant = (lines) => {
  const map = new Map();
  lines.forEach((l) => {
    if (!map.has(l.variant_id)) map.set(l.variant_id, []);
    map.get(l.variant_id).push(l);
  });
  return map;
};

// ------------------------------------------------------------
// GET /purchase-needs
// ------------------------------------------------------------
router.get('/purchase-needs', async (req, res) => {
  const storeId = toInt(req.query.store_id, 1, 1, 1e9);
  const periods = toInt(req.query.periods, 12, 6, 52); // jumlah minggu riwayat
  const coverage = toInt(req.query.coverage, 2, 1, 12); // stok dicukupi untuk N minggu

  try {
    const [wkRows] = await pool.query(WEEK_START_SQL);
    const currentWeek = wkRows[0].week_start;
    const endKey = F.addDays(currentWeek, -7); // minggu lengkap terakhir
    const startKey = F.addDays(endKey, -7 * (periods - 1));

    const [[salesRows], [stockRows], [variantRows], [poRows]] = await Promise.all([
      pool.query(SALES_SQL, [storeId, startKey, currentWeek]),
      pool.query(STOCK_SQL, [storeId]),
      pool.query(VARIANT_SQL),
      pool.query(PO_LINES_SQL, [storeId]),
    ]);

    const salesByVariant = new Map();
    salesRows.forEach((r) => {
      const vid = Number(r.variant_id);
      if (!salesByVariant.has(vid)) salesByVariant.set(vid, []);
      salesByVariant.get(vid).push({ period: r.period, qty: Number(r.qty) });
    });

    const stockByVariant = new Map(stockRows.map((r) => [Number(r.variant_id), Number(r.qty)]));
    const variantInfo = new Map(variantRows.map((r) => [Number(r.variant_id), r]));
    const poByVariant = groupLinesByVariant(normalizePoLines(poRows));

    const items = [];

    salesByVariant.forEach((rows, variantId) => {
      const info = variantInfo.get(variantId) || {};
      const stock = stockByVariant.get(variantId) ?? 0;

      const series = F.trimLeadingZeros(F.fillSeries(rows, startKey, endKey));
      const evaluation = F.evaluateMethods(series);

      const suppliers = F.scoreSuppliers(poByVariant.get(variantId) || []);
      const recommended = suppliers[0] || null;

      const base = {
        variant_id: variantId,
        product_name: info.product_name || null,
        variant_name: info.variant_name || null,
        sku: info.sku || null,
        stock,
        history: series,
        periods_used: series.length,
        coverage_periods: coverage,
        recommended_supplier: recommended,
        suppliers,
      };

      if (!evaluation) {
        // Data kurang -> fallback rata-rata sederhana, tanpa perbandingan metode
        const avg = series.length ? series.reduce((a, b) => a + b, 0) / series.length : 0;
        const demand = avg * coverage;

        items.push({
          ...base,
          status: 'insufficient_data',
          best_method: null,
          methods: null,
          forecast_per_period: F.round(avg),
          safety_stock: 0,
          suggested_qty: Math.max(0, Math.ceil(demand - stock)),
        });
        return;
      }

      const best = evaluation.best === 'WMA' ? evaluation.wma : evaluation.ses;
      const s = F.purchaseSuggestion({
        forecastPerPeriod: best.forecast,
        rmse: best.rmse,
        stock,
        coveragePeriods: coverage,
      });

      items.push({
        ...base,
        status: 'ok',
        best_method: evaluation.best,
        methods: {
          wma: {
            forecast: F.round(evaluation.wma.forecast),
            mae: F.round(evaluation.wma.mae),
            rmse: F.round(evaluation.wma.rmse),
            window: evaluation.wma.window,
          },
          ses: {
            forecast: F.round(evaluation.ses.forecast),
            mae: F.round(evaluation.ses.mae),
            rmse: F.round(evaluation.ses.rmse),
            alpha: evaluation.ses.alpha,
          },
        },
        forecast_per_period: F.round(best.forecast),
        safety_stock: F.round(s.safety),
        suggested_qty: s.qty,
      });
    });

    items.sort((a, b) => b.suggested_qty - a.suggested_qty);

    res.json({
      meta: {
        store_id: storeId,
        period_unit: 'week',
        periods,
        coverage_periods: coverage,
        last_period: endKey,
        generated_at: new Date().toISOString(),
      },
      items,
    });
  } catch (err) {
    console.error('Gagal menghitung kebutuhan pembelian:', err);
    res.status(500).json({
      error: 'Gagal menghitung prediksi kebutuhan pembelian.',
      detail: err.sqlMessage || err.message, // hapus saat production
    });
  }
});

// ------------------------------------------------------------
// GET /supplier-recommendation?variant_id=
// ------------------------------------------------------------
router.get('/supplier-recommendation', async (req, res) => {
  const storeId = toInt(req.query.store_id, 1, 1, 1e9);
  const variantId = parseInt(req.query.variant_id, 10);

  if (!Number.isInteger(variantId)) {
    return res.status(400).json({ error: 'variant_id wajib diisi.' });
  }

  try {
    const [rows] = await pool.query(PO_LINES_SQL, [storeId]);
    const lines = normalizePoLines(rows).filter((r) => r.variant_id === variantId);

    res.json({
      variant_id: variantId,
      suppliers: F.scoreSuppliers(lines),
    });
  } catch (err) {
    console.error('Gagal membuat rekomendasi supplier:', err);
    res.status(500).json({
      error: 'Gagal membuat rekomendasi supplier.',
      detail: err.sqlMessage || err.message, // hapus saat production
    });
  }
});

module.exports = router;