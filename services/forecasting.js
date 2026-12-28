// services/forecasting.js
// Logika murni (tanpa akses database) untuk:
//   1. Prediksi permintaan: Weighted Moving Average (WMA) & Single Exponential Smoothing (SES)
//   2. Pemilihan metode terbaik lewat backtest (MAE / RMSE)
//   3. Saran jumlah pembelian (dengan safety stock)
//   4. Skor rekomendasi supplier

'use strict';

const DEFAULTS = {
  wmaWindow: 3, // jumlah periode terakhir yang dipakai WMA (bobot 1,2,3 -> terbaru paling besar)
  minPeriods: 6, // minimal jumlah periode data supaya backtest bermakna
  z: 1.65, // z-score service level ~95% untuk safety stock
  priceWindow: 3, // jumlah PO terakhir untuk rata-rata harga supplier
  experienceTarget: 5, // jumlah PO yang dianggap "berpengalaman" (skor penuh)
  supplierWeights: { price: 0.5, fulfillment: 0.35, experience: 0.15 },
};

const round = (v, d = 2) => {
  const m = 10 ** d;
  return Math.round((Number(v) + Number.EPSILON) * m) / m;
};

// ---------- Utilitas deret waktu ----------
const addDays = (key, n) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// rows: [{ period: 'YYYY-MM-DD' (awal minggu), qty }]
// Periode tanpa penjualan diisi 0.
const fillSeries = (rows, startKey, endKey, stepDays = 7) => {
  const map = new Map(rows.map((r) => [r.period, Number(r.qty)]));
  const out = [];
  for (let k = startKey; k <= endKey; k = addDays(k, stepDays)) {
    out.push(map.get(k) ?? 0);
  }
  return out;
};

// Buang nol di depan (produk belum dijual) supaya tidak membiaskan forecast
const trimLeadingZeros = (series) => {
  const i = series.findIndex((v) => v > 0);
  return i === -1 ? [] : series.slice(i);
};

const metrics = (actuals, preds) => {
  const n = actuals.length;
  let ae = 0;
  let se = 0;
  for (let i = 0; i < n; i += 1) {
    const e = actuals[i] - preds[i];
    ae += Math.abs(e);
    se += e * e;
  }
  return { mae: ae / n, rmse: Math.sqrt(se / n) };
};

// ---------- WMA ----------
// window: array nilai (lama -> baru). Bobot 1..n, nilai terbaru berbobot terbesar.
const wmaPredict = (window) => {
  let num = 0;
  let den = 0;
  window.forEach((x, i) => {
    num += x * (i + 1);
    den += i + 1;
  });
  return num / den;
};

// ---------- SES ----------
// fitted[t] = prediksi untuk series[t] (one-step-ahead), fitted[0] = series[0]
// next      = prediksi periode berikutnya
const sesRun = (series, alpha) => {
  const fitted = [series[0]];
  for (let t = 1; t < series.length; t += 1) {
    fitted[t] = alpha * series[t - 1] + (1 - alpha) * fitted[t - 1];
  }
  const last = series.length - 1;
  const next = alpha * series[last] + (1 - alpha) * fitted[last];
  return { fitted, next };
};

// ---------- Evaluasi kedua metode ----------
// Mengembalikan null jika data belum cukup.
const evaluateMethods = (series, opts = {}) => {
  const n = opts.wmaWindow ?? DEFAULTS.wmaWindow;
  const minPeriods = opts.minPeriods ?? DEFAULTS.minPeriods;

  if (series.length < Math.max(minPeriods, n + 3)) return null;

  // Titik evaluasi sama untuk kedua metode (t = n .. akhir) supaya adil
  const actuals = series.slice(n);

  // WMA
  const wmaPreds = [];
  for (let t = n; t < series.length; t += 1) {
    wmaPreds.push(wmaPredict(series.slice(t - n, t)));
  }
  const wmaM = metrics(actuals, wmaPreds);
  const wma = {
    forecast: wmaPredict(series.slice(-n)),
    mae: wmaM.mae,
    rmse: wmaM.rmse,
    window: n,
  };

  // SES: cari alpha 0.1 .. 0.9 dengan RMSE terkecil
  let ses = null;
  for (let a = 1; a <= 9; a += 1) {
    const alpha = a / 10;
    const { fitted, next } = sesRun(series, alpha);
    const m = metrics(actuals, fitted.slice(n));
    if (!ses || m.rmse < ses.rmse) {
      ses = { forecast: next, mae: m.mae, rmse: m.rmse, alpha };
    }
  }

  // Pilih metode: MAE terkecil. Seri -> SES.
  const best = wma.mae < ses.mae ? 'WMA' : 'SES';

  return { wma, ses, best };
};

// ---------- Saran pembelian ----------
// forecastPerPeriod : prediksi permintaan per periode (mis. per minggu)
// coveragePeriods   : berapa periode ke depan yang ingin dicukupi stok
// rmse              : error metode terpilih (dasar safety stock)
const purchaseSuggestion = ({ forecastPerPeriod, rmse, stock, coveragePeriods, z }) => {
  const zz = z ?? DEFAULTS.z;
  const demand = forecastPerPeriod * coveragePeriods;
  const safety = zz * rmse * Math.sqrt(coveragePeriods);
  const qty = Math.max(0, Math.ceil(demand + safety - stock));
  return { demand, safety, qty };
};

// ---------- Rekomendasi supplier ----------
// lines: baris PO untuk SATU varian, terurut TERBARU -> LAMA
//   { supplier_id, supplier_name, po_id, status, unit_price, qty_ordered, qty_received }
const scoreSuppliers = (lines, opts = {}) => {
  const w = opts.weights ?? DEFAULTS.supplierWeights;
  const priceWindow = opts.priceWindow ?? DEFAULTS.priceWindow;
  const target = opts.experienceTarget ?? DEFAULTS.experienceTarget;

  // PO DRAFT / CANCELLED belum merupakan transaksi nyata -> tidak dihitung
  const valid = lines.filter((l) => {
    const s = String(l.status || '').toUpperCase();
    return s !== 'DRAFT' && s !== 'CANCELLED' && s !== 'CANCELED';
  });

  const bySupplier = new Map();
  valid.forEach((l) => {
    if (!bySupplier.has(l.supplier_id)) bySupplier.set(l.supplier_id, []);
    bySupplier.get(l.supplier_id).push(l);
  });

  const stats = [];
  bySupplier.forEach((rows, supplierId) => {
    // Harga: WMA dari PO terakhir (terbaru berbobot paling besar)
    const recent = rows.slice(0, priceWindow); // terbaru dulu
    let pNum = 0;
    let pDen = 0;
    recent.forEach((r, i) => {
      const weight = recent.length - i; // terbaru = bobot terbesar
      pNum += Number(r.unit_price) * weight;
      pDen += weight;
    });
    const avgPrice = pNum / pDen;

    // Pemenuhan: hanya PO yang sudah ada penerimaan (RECEIVED / PARTIALLY_RECEIVED)
    const done = rows.filter((r) => {
      const s = String(r.status || '').toUpperCase();
      return s === 'RECEIVED' || s === 'PARTIALLY_RECEIVED' || s === 'PARTIAL';
    });
    const ordered = done.reduce((s, r) => s + Number(r.qty_ordered || 0), 0);
    const received = done.reduce((s, r) => s + Number(r.qty_received || 0), 0);
    const fulfillment = ordered > 0 ? Math.min(received / ordered, 1) : null;

    const poCount = new Set(rows.map((r) => r.po_id)).size;

    stats.push({
      supplier_id: supplierId,
      supplier_name: rows[0].supplier_name,
      avgPrice,
      lastPrice: Number(rows[0].unit_price),
      fulfillment,
      poCount,
    });
  });

  if (stats.length === 0) return [];

  const minPrice = Math.min(...stats.map((s) => s.avgPrice));

  const scored = stats.map((s) => {
    const priceScore = s.avgPrice > 0 ? minPrice / s.avgPrice : 1;
    const fulfillScore = s.fulfillment === null ? 0.5 : s.fulfillment; // netral bila belum ada data
    const expScore = Math.min(s.poCount / target, 1);

    const total = w.price * priceScore + w.fulfillment * fulfillScore + w.experience * expScore;

    return {
      supplier_id: s.supplier_id,
      supplier_name: s.supplier_name,
      avg_price: round(s.avgPrice),
      last_price: round(s.lastPrice),
      fulfillment_rate: s.fulfillment === null ? null : round(s.fulfillment * 100, 1),
      po_count: s.poCount,
      score: round(total * 100, 1),
      breakdown: {
        price: round(priceScore * 100, 1),
        fulfillment: round(fulfillScore * 100, 1),
        experience: round(expScore * 100, 1),
      },
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s, i) => ({ rank: i + 1, ...s }));
};

module.exports = {
  DEFAULTS,
  round,
  addDays,
  fillSeries,
  trimLeadingZeros,
  wmaPredict,
  sesRun,
  evaluateMethods,
  purchaseSuggestion,
  scoreSuppliers,
};