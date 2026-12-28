import React, { useEffect, useState } from 'react';
import { fetchPurchaseNeeds, getErrorMessage } from '../api/forecastApi';
import type { PurchaseNeedItem, PurchaseNeedsResponse } from '../api/forecastApi';

const STORE_ID = 1;

const PERIOD_OPTIONS = [8, 12, 24, 52];
const COVERAGE_OPTIONS = [1, 2, 4, 8];

const selectClass =
  'p-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm dark:text-zinc-100';

const formatRupiah = (v?: number | string | null): string =>
  Number(v || 0).toLocaleString('id-ID');

// Grafik mini riwayat penjualan mingguan (SVG, tanpa library)
function Sparkline({ data, forecast }: { data: number[]; forecast?: number }) {
  if (data.length < 2) return null;

  const width = 260;
  const height = 60;
  const pad = 4;

  const all = forecast !== undefined ? [...data, forecast] : data;
  const max = Math.max(...all, 1);

  const x = (i: number) => pad + (i * (width - pad * 2)) / (all.length - 1);
  const y = (v: number) => height - pad - (v / max) * (height - pad * 2);

  const line = data.map((v, i) => `${x(i)},${y(v)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-16 text-brand-600">
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" />
      {forecast !== undefined && (
        <>
          <line
            x1={x(data.length - 1)}
            y1={y(data[data.length - 1])}
            x2={x(data.length)}
            y2={y(forecast)}
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
          <circle cx={x(data.length)} cy={y(forecast)} r="3.5" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export default function ForecastPage() {
  const [data, setData] = useState<PurchaseNeedsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [periods, setPeriods] = useState<number>(12);
  const [coverage, setCoverage] = useState<number>(2);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [onlyNeeded, setOnlyNeeded] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError('');

      try {
        const res = await fetchPurchaseNeeds(STORE_ID, periods, coverage);
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) setError(`Gagal memuat prediksi: ${getErrorMessage(err)}`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [periods, coverage]);

  const items: PurchaseNeedItem[] = (data?.items ?? []).filter(
    (it) => !onlyNeeded || it.suggested_qty > 0
  );

  const productLabel = (it: PurchaseNeedItem) =>
    [it.product_name, it.variant_name].filter(Boolean).join(' - ') || `Variant #${it.variant_id}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          Prediksi Kebutuhan Pembelian & Rekomendasi Supplier
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Prediksi permintaan mingguan memakai Weighted Moving Average dan Single Exponential
          Smoothing. Metode dengan error terkecil dipilih otomatis untuk tiap produk.
        </p>
      </div>

      {/* Kontrol */}
      <div className="bg-white dark:bg-zinc-800 rounded-xl p-4 border border-zinc-200 dark:border-zinc-700 shadow-sm flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">
            Riwayat penjualan
          </label>
          <select
            value={periods}
            onChange={(e) => setPeriods(Number(e.target.value))}
            className={selectClass}
          >
            {PERIOD_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p} minggu terakhir
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">
            Stok dicukupi untuk
          </label>
          <select
            value={coverage}
            onChange={(e) => setCoverage(Number(e.target.value))}
            className={selectClass}
          >
            {COVERAGE_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c} minggu ke depan
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 pb-2">
          <input
            type="checkbox"
            checked={onlyNeeded}
            onChange={(e) => setOnlyNeeded(e.target.checked)}
          />
          Hanya yang perlu dibeli
        </label>

        {data && (
          <p className="text-xs text-zinc-500 ml-auto pb-2">
            Data sampai minggu {data.meta.last_period}
          </p>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-lg border text-sm font-medium bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Tabel */}
      <div className="bg-white dark:bg-zinc-800 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Saran Pembelian ({items.length})
        </h2>

        {loading ? (
          <p className="p-6 text-center text-zinc-500 animate-pulse">Menghitung prediksi...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-100 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300 text-xs uppercase tracking-wider">
                <tr>
                  <th className="p-3">Produk</th>
                  <th className="p-3 text-right">Stok</th>
                  <th className="p-3 text-right">Prediksi / minggu</th>
                  <th className="p-3">Metode</th>
                  <th className="p-3 text-right">Saran Beli</th>
                  <th className="p-3">Supplier Rekomendasi</th>
                  <th className="p-3 text-right">Detail</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700">
                {items.length > 0 ? (
                  items.map((it) => {
                    const expanded = expandedId === it.variant_id;

                    return (
                      <React.Fragment key={it.variant_id}>
                        <tr className="hover:bg-zinc-50 dark:hover:bg-zinc-700/40">
                          <td className="p-3">
                            <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {productLabel(it)}
                            </p>
                            {it.sku && <p className="text-xs text-zinc-500">{it.sku}</p>}
                          </td>

                          <td className="p-3 text-right">{it.stock}</td>

                          <td className="p-3 text-right">{it.forecast_per_period}</td>

                          <td className="p-3">
                            {it.status === 'ok' && it.best_method ? (
                              <span className="px-2.5 py-1 bg-zinc-100 text-zinc-800 text-xs font-semibold rounded-full dark:bg-zinc-700 dark:text-zinc-300">
                                {it.best_method}
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 bg-amber-100 text-amber-800 text-xs font-semibold rounded-full dark:bg-amber-900/30 dark:text-amber-400">
                                Data kurang
                              </span>
                            )}
                          </td>

                          <td className="p-3 text-right font-bold text-brand-600 dark:text-brand-400">
                            {it.suggested_qty}
                          </td>

                          <td className="p-3">
                            {it.recommended_supplier ? (
                              <>
                                <p className="font-medium">{it.recommended_supplier.supplier_name}</p>
                                <p className="text-xs text-zinc-500">
                                  Skor {it.recommended_supplier.score} · Rp{' '}
                                  {formatRupiah(it.recommended_supplier.avg_price)}
                                </p>
                              </>
                            ) : (
                              <span className="text-xs text-zinc-500">Belum ada riwayat PO</span>
                            )}
                          </td>

                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => setExpandedId(expanded ? null : it.variant_id)}
                              className="px-3 py-1 bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold rounded hover:bg-zinc-300 transition"
                            >
                              {expanded ? 'Tutup' : 'Lihat'}
                            </button>
                          </td>
                        </tr>

                        {expanded && (
                          <tr>
                            <td
                              colSpan={7}
                              className="p-4 bg-zinc-50 dark:bg-zinc-900/60 border-y border-zinc-200 dark:border-zinc-700"
                            >
                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
                                {/* Kiri: prediksi */}
                                <div className="space-y-3">
                                  <h4 className="font-bold uppercase text-zinc-500 tracking-wider">
                                    Perbandingan Metode
                                  </h4>

                                  <Sparkline
                                    data={it.history}
                                    forecast={it.status === 'ok' ? it.forecast_per_period : undefined}
                                  />
                                  <p className="text-zinc-500">
                                    Penjualan mingguan ({it.periods_used} minggu). Garis putus-putus =
                                    prediksi minggu depan.
                                  </p>

                                  {it.methods ? (
                                    <table className="w-full text-left">
                                      <thead className="text-zinc-500">
                                        <tr>
                                          <th className="py-1">Metode</th>
                                          <th className="py-1 text-right">Prediksi</th>
                                          <th className="py-1 text-right">MAE</th>
                                          <th className="py-1 text-right">RMSE</th>
                                          <th className="py-1 text-right">Parameter</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {(['wma', 'ses'] as const).map((k) => {
                                          const m = it.methods![k];
                                          const isBest = it.best_method === k.toUpperCase();

                                          return (
                                            <tr
                                              key={k}
                                              className={
                                                isBest
                                                  ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                                  : ''
                                              }
                                            >
                                              <td className="py-1">
                                                {k.toUpperCase()} {isBest && '✓'}
                                              </td>
                                              <td className="py-1 text-right">{m.forecast}</td>
                                              <td className="py-1 text-right">{m.mae}</td>
                                              <td className="py-1 text-right">{m.rmse}</td>
                                              <td className="py-1 text-right">
                                                {k === 'wma' ? `n = ${m.window}` : `α = ${m.alpha}`}
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  ) : (
                                    <p className="text-amber-700 dark:text-amber-400">
                                      Riwayat penjualan belum cukup untuk membandingkan metode. Prediksi
                                      memakai rata-rata sederhana.
                                    </p>
                                  )}

                                  <p className="text-zinc-500">
                                    Kebutuhan {it.coverage_periods} minggu + safety stock{' '}
                                    {it.safety_stock} − stok {it.stock} ={' '}
                                    <strong className="text-zinc-800 dark:text-zinc-200">
                                      {it.suggested_qty}
                                    </strong>{' '}
                                    unit.
                                  </p>
                                </div>

                                {/* Kanan: supplier */}
                                <div className="space-y-3">
                                  <h4 className="font-bold uppercase text-zinc-500 tracking-wider">
                                    Peringkat Supplier
                                  </h4>

                                  {it.suppliers.length > 0 ? (
                                    <table className="w-full text-left">
                                      <thead className="text-zinc-500">
                                        <tr>
                                          <th className="py-1">#</th>
                                          <th className="py-1">Supplier</th>
                                          <th className="py-1 text-right">Harga</th>
                                          <th className="py-1 text-right">Pemenuhan</th>
                                          <th className="py-1 text-right">PO</th>
                                          <th className="py-1 text-right">Skor</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {it.suppliers.map((s) => (
                                          <tr
                                            key={s.supplier_id}
                                            className={
                                              s.rank === 1
                                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                                : ''
                                            }
                                          >
                                            <td className="py-1">{s.rank}</td>
                                            <td className="py-1">{s.supplier_name}</td>
                                            <td className="py-1 text-right">
                                              {formatRupiah(s.avg_price)}
                                            </td>
                                            <td className="py-1 text-right">
                                              {s.fulfillment_rate === null
                                                ? '-'
                                                : `${s.fulfillment_rate}%`}
                                            </td>
                                            <td className="py-1 text-right">{s.po_count}</td>
                                            <td className="py-1 text-right">{s.score}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  ) : (
                                    <p className="text-zinc-500">
                                      Belum ada riwayat PO untuk varian ini, jadi supplier belum bisa
                                      dinilai.
                                    </p>
                                  )}

                                  <p className="text-zinc-500">
                                    Skor = 50% harga (rata-rata berbobot 3 PO terakhir) + 35% pemenuhan
                                    barang + 15% pengalaman transaksi.
                                  </p>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-zinc-500">
                      {data && data.items.length === 0
                        ? 'Belum ada data penjualan pada rentang ini.'
                        : 'Tidak ada produk yang perlu dibeli saat ini.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}