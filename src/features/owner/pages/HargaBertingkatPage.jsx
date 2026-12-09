import { useEffect, useMemo, useState } from 'react';

import { Modal } from '@shared/components/molecules';
import { formatCurrency } from '@shared/lib/utils/format';

import {
  OwnerHeader,
  OwnerSidebar,
} from '../components/organisms';
import TierLadderEditor from '../components/organisms/TierLadderEditor';
import {
  useAssignPriceCode,
  useCreatePriceCode,
  usePriceCodes,
  useSetPriceCodeActive,
  useTierPrices,
  useVariantPrices,
} from '../hooks/useTierPrices';
import { useStores } from '../hooks/useStores';
import { getErrorMessage } from '../services/productService';
import {
  buildLadder,
  formatQtyRange,
  resolveUnitPrice,
} from '../services/tierPriceService';
import {
  buildVariantOptions,
  normalizeVariantName,
} from '../services/variantFilterService';

const TABS = [
  { id: 'varian', label: 'Harga per Varian' },
  { id: 'kode', label: 'Kode Harga & Tier' },
];

const FILTER_CLASS =
  'rounded-xl border border-orange-100 bg-white px-4 py-2.5 text-sm text-slate-600 outline-none focus:border-orange-300';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100';

const FLASH_STYLES = {
  success: 'border-green-200 bg-green-50 text-green-700',
  error: 'border-red-200 bg-red-50 text-red-700',
};

const SummaryCard = ({ icon, label, value, detail }) => (
  <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
        <p className="mt-1 text-xs text-slate-400">{detail}</p>
      </div>

      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-2xl">
        {icon}
      </div>
    </div>
  </div>
);

/** Tangga harga satu varian dalam bentuk chip ringkas. */
const LadderChips = ({ tiers, basePrice }) => {
  if (!tiers.length) {
    return <span className="text-xs text-amber-700">Kode ini belum punya tier</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {buildLadder(tiers, basePrice).map((step) => (
        <span
          key={`${step.from}-${step.to}`}
          className={`whitespace-nowrap rounded-lg px-2 py-1 text-xs ${
            step.isBase
              ? 'bg-slate-100 text-slate-500'
              : 'bg-orange-50 font-semibold text-orange-700'
          }`}
        >
          {formatQtyRange(step.from, step.to)} · {formatCurrency(step.price)}
        </span>
      ))}
    </div>
  );
};

const HargaBertingkatPage = () => {
  const { data: stores = [], isLoading: storesLoading } = useStores();
  const codesQuery = usePriceCodes();
  const tiersQuery = useTierPrices();
  const variantsQuery = useVariantPrices();

  const assignMutation = useAssignPriceCode();
  const createCodeMutation = useCreatePriceCode();
  const toggleCodeMutation = useSetPriceCodeActive();

  const [activeTab, setActiveTab] = useState('varian');
  const [storeId, setStoreId] = useState('');
  const [search, setSearch] = useState('');
  const [variantKey, setVariantKey] = useState('');
  const [codeFilter, setCodeFilter] = useState('all');
  const [flash, setFlash] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

  const [selectedCodeId, setSelectedCodeId] = useState(null);
  const [codeSearch, setCodeSearch] = useState('');
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [codeForm, setCodeForm] = useState({ code: '', description: '' });
  const [codeFormError, setCodeFormError] = useState('');
  const [simQty, setSimQty] = useState('10');

  const codes = useMemo(() => codesQuery.data ?? [], [codesQuery.data]);
  const allRows = useMemo(() => variantsQuery.data ?? [], [variantsQuery.data]);
  const { tiersByCode } = tiersQuery;

  // Toko pertama dipilih otomatis.
  useEffect(() => {
    if (!stores.length) return;
    setStoreId((current) =>
      stores.some((store) => String(store.id) === String(current))
        ? current
        : String(stores[0].id)
    );
  }, [stores]);

  // Ganti toko: reset filter.
  useEffect(() => {
    setSearch('');
    setVariantKey('');
    setCodeFilter('all');
  }, [storeId]);

  // Kode harga pertama dipilih otomatis pada tab "Kode Harga & Tier".
  useEffect(() => {
    if (!codes.length) {
      setSelectedCodeId(null);
      return;
    }
    setSelectedCodeId((current) =>
      codes.some((code) => code.id === current) ? current : codes[0].id
    );
  }, [codes]);

  const storeRows = useMemo(
    () => allRows.filter((row) => String(row.storeId) === String(storeId)),
    [allRows, storeId]
  );

  const variantOptions = useMemo(
    () => buildVariantOptions(storeRows.map((row) => ({ name: row.variantName }))),
    [storeRows]
  );

  const activeCodes = useMemo(() => codes.filter((code) => code.isActive), [codes]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    return storeRows.filter((row) => {
      if (variantKey && normalizeVariantName(row.variantName) !== variantKey) return false;

      if (codeFilter === 'none' && row.priceCodeId) return false;
      if (codeFilter !== 'all' && codeFilter !== 'none' && String(row.priceCodeId) !== codeFilter) {
        return false;
      }

      if (!query) return true;

      return [row.productName, row.variantName, row.sku, row.priceCode].some((value) =>
        String(value ?? '').toLowerCase().includes(query)
      );
    });
  }, [storeRows, variantKey, codeFilter, search]);

  const usageByCode = useMemo(() => {
    const map = new Map();
    allRows.forEach((row) => {
      if (!row.priceCodeId) return;
      const list = map.get(row.priceCodeId) ?? [];
      list.push(row);
      map.set(row.priceCodeId, list);
    });
    return map;
  }, [allRows]);

  const withTier = storeRows.filter((row) => row.priceCodeId).length;

  const loading = storesLoading || codesQuery.isLoading || variantsQuery.isLoading;
  const loadError = codesQuery.isError || variantsQuery.isError || tiersQuery.isError;

  const refetchAll = () => {
    codesQuery.refetch();
    tiersQuery.refetch();
    variantsQuery.refetch();
  };

  // ---------- Aksi: pasang kode harga ke varian ----------
  const handleAssign = async (row, value) => {
    const key = `${row.storeId}-${row.variantId}`;
    setFlash(null);
    setBusyKey(key);

    try {
      await assignMutation.mutateAsync({
        storeId: row.storeId,
        variantId: row.variantId,
        priceCodeId: value || null,
      });

      const label = codes.find((code) => String(code.id) === String(value))?.code;
      setFlash({
        type: 'success',
        message: value
          ? `Kode harga ${label} dipasang pada ${row.productName}${row.variantName ? ` – ${row.variantName}` : ''}.`
          : `Harga bertingkat dilepas dari ${row.productName}${row.variantName ? ` – ${row.variantName}` : ''}.`,
      });
    } catch (error) {
      setFlash({ type: 'error', message: getErrorMessage(error, 'Kode harga gagal dipasang.') });
    } finally {
      setBusyKey(null);
    }
  };

  // ---------- Aksi: kode harga ----------
  const openCodeModal = () => {
    setCodeForm({ code: '', description: '' });
    setCodeFormError('');
    setShowCodeModal(true);
  };

  const submitCode = async (event) => {
    event.preventDefault();

    if (!codeForm.code.trim()) {
      setCodeFormError('Kode harga wajib diisi.');
      return;
    }

    try {
      const created = await createCodeMutation.mutateAsync(codeForm);
      setShowCodeModal(false);
      setSelectedCodeId(created.id);
      setActiveTab('kode');
      setFlash({ type: 'success', message: `Kode harga ${created.code} dibuat. Tambahkan tier-nya di bawah.` });
    } catch (error) {
      setCodeFormError(getErrorMessage(error, 'Kode harga gagal dibuat.'));
    }
  };

  const handleToggleCode = async (code) => {
    setFlash(null);

    try {
      await toggleCodeMutation.mutateAsync({ id: code.id, isActive: !code.isActive });
      setFlash({
        type: 'success',
        message: `Kode harga ${code.code} ${code.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`,
      });
    } catch (error) {
      setFlash({ type: 'error', message: getErrorMessage(error, 'Status kode harga gagal diubah.') });
    }
  };

  const filteredCodes = useMemo(() => {
    const query = codeSearch.trim().toLowerCase();
    if (!query) return codes;
    return codes.filter(
      (code) =>
        code.code.toLowerCase().includes(query) ||
        code.description.toLowerCase().includes(query)
    );
  }, [codes, codeSearch]);

  const selectedCode = codes.find((code) => code.id === selectedCodeId) ?? null;
  const selectedTiers = selectedCode ? tiersByCode.get(selectedCode.id) ?? [] : [];
  const selectedUsage = selectedCode ? usageByCode.get(selectedCode.id) ?? [] : [];

  return (
    <div className="min-h-screen bg-[#FFFDFC]">
      <div className="flex min-h-screen">
        <OwnerSidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <OwnerHeader />

          <main className="flex-1 p-6 lg:p-8">
            <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-2xl">
                  🏷️
                </div>

                <div>
                  <h1 className="text-2xl font-bold text-slate-900 lg:text-3xl">
                    Harga Bertingkat
                  </h1>

                  <p className="mt-1 text-sm text-slate-500">
                    Atur harga grosir: semakin banyak qty, semakin murah harga satuan.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openCodeModal}
                className="rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600"
              >
                + Kode Harga Baru
              </button>
            </div>

            <div className="mb-5 rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3 text-sm text-slate-600">
              Cara kerja: buat <span className="font-semibold">kode harga</span> berisi
              tangga qty dan harga, lalu pasang kodenya pada varian di tab{' '}
              <span className="font-semibold">Harga per Varian</span>. Varian tanpa kode
              memakai harga dasar.
            </div>

            {flash && (
              <div
                role={flash.type === 'error' ? 'alert' : 'status'}
                className={`mb-5 rounded-xl border px-4 py-3 text-sm ${FLASH_STYLES[flash.type]}`}
              >
                {flash.message}
              </div>
            )}

            {loadError && (
              <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {getErrorMessage(
                  codesQuery.error ?? variantsQuery.error ?? tiersQuery.error,
                  'Gagal memuat data harga bertingkat.'
                )}
                <button type="button" onClick={refetchAll} className="ml-3 font-semibold underline">
                  Coba lagi
                </button>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard icon="🛍️" label="Varian di Toko" value={storeRows.length} detail="Toko yang dipilih" />
              <SummaryCard icon="🏷️" label="Memakai Harga Bertingkat" value={withTier} detail="Varian dengan kode harga" />
              <SummaryCard icon="💲" label="Harga Dasar Saja" value={storeRows.length - withTier} detail="Varian tanpa kode harga" />
              <SummaryCard icon="🔖" label="Kode Harga Aktif" value={activeCodes.length} detail={`${codes.length} kode terdaftar`} />
            </div>

            <div className="mt-6 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
              <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-4 pt-3 sm:px-6">
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 border-b-2 px-3 py-4 text-sm font-semibold transition ${
                      activeTab === tab.id
                        ? 'border-orange-500 text-orange-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {loading && (
                <p className="py-10 text-center text-sm text-slate-400">Memuat data...</p>
              )}

              {/* ================= TAB: HARGA PER VARIAN ================= */}
              {!loading && activeTab === 'varian' && (
                <div className="p-4 sm:p-6">
                  <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
                    <select
                      value={storeId}
                      onChange={(event) => setStoreId(event.target.value)}
                      disabled={stores.length === 0}
                      aria-label="Pilih toko"
                      className={FILTER_CLASS}
                    >
                      {stores.length === 0 && <option value="">Belum ada toko</option>}
                      {stores.map((store) => (
                        <option key={store.id} value={String(store.id)}>
                          {store.name}
                        </option>
                      ))}
                    </select>

                    <div className="relative flex-1">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
                      <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Cari produk, varian, SKU, atau kode harga..."
                        className="w-full rounded-xl border border-orange-100 bg-white py-2.5 pl-11 pr-4 text-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-100"
                      />
                    </div>

                    <select
                      value={variantKey}
                      onChange={(event) => setVariantKey(event.target.value)}
                      aria-label="Filter varian"
                      className={FILTER_CLASS}
                    >
                      <option value="">Semua Varian</option>
                      {variantOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label} ({option.count})
                        </option>
                      ))}
                    </select>

                    <select
                      value={codeFilter}
                      onChange={(event) => setCodeFilter(event.target.value)}
                      aria-label="Filter kode harga"
                      className={FILTER_CLASS}
                    >
                      <option value="all">Semua Kode Harga</option>
                      <option value="none">Tanpa harga bertingkat</option>
                      {codes.map((code) => (
                        <option key={code.id} value={String(code.id)}>
                          {code.code}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-sm">
                      <thead className="bg-orange-50/50 text-xs font-semibold text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Produk / Varian</th>
                          <th className="px-4 py-3">SKU</th>
                          <th className="px-4 py-3">Harga Dasar</th>
                          <th className="px-4 py-3">Kode Harga</th>
                          <th className="px-4 py-3">Tangga Harga</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                              {storeRows.length === 0
                                ? 'Belum ada varian di toko ini.'
                                : 'Tidak ada varian yang cocok dengan filter.'}
                            </td>
                          </tr>
                        )}

                        {filteredRows.map((row) => {
                          const key = `${row.storeId}-${row.variantId}`;
                          const rowTiers = row.priceCodeId ? tiersByCode.get(row.priceCodeId) ?? [] : [];
                          const currentCode = codes.find((code) => code.id === row.priceCodeId);
                          const currentIsInactive = currentCode && !currentCode.isActive;

                          return (
                            <tr key={key} className="align-top transition hover:bg-orange-50/30">
                              <td className="px-4 py-4">
                                <p className="font-semibold text-slate-800">{row.productName}</p>
                                {row.variantName && (
                                  <p className="mt-0.5 text-xs text-slate-400">{row.variantName}</p>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-4 py-4 text-slate-500">
                                {row.sku || '-'}
                              </td>

                              <td className="whitespace-nowrap px-4 py-4 font-semibold text-slate-700">
                                {formatCurrency(row.basePrice)}
                              </td>

                              <td className="px-4 py-4">
                                <select
                                  value={row.priceCodeId ? String(row.priceCodeId) : ''}
                                  onChange={(event) => handleAssign(row, event.target.value)}
                                  disabled={busyKey === key}
                                  aria-label={`Kode harga untuk ${row.productName}`}
                                  className="w-full min-w-[180px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-orange-400 disabled:opacity-50"
                                >
                                  <option value="">Tanpa harga bertingkat</option>
                                  {currentIsInactive && (
                                    <option value={String(currentCode.id)}>
                                      {currentCode.code} (nonaktif)
                                    </option>
                                  )}
                                  {activeCodes.map((code) => (
                                    <option key={code.id} value={String(code.id)}>
                                      {code.code}
                                    </option>
                                  ))}
                                </select>

                                {busyKey === key && (
                                  <p className="mt-1 text-xs text-slate-400">Menyimpan...</p>
                                )}
                              </td>

                              <td className="px-4 py-4">
                                {row.priceCodeId ? (
                                  <LadderChips tiers={rowTiers} basePrice={row.basePrice} />
                                ) : (
                                  <span className="text-xs text-slate-400">Harga tunggal</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <p className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-500">
                    Menampilkan {filteredRows.length} dari {storeRows.length} varian.
                  </p>
                </div>
              )}

              {/* ================= TAB: KODE HARGA & TIER ================= */}
              {!loading && activeTab === 'kode' && (
                <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[300px_minmax(0,1fr)]">
                  <div>
                    <input
                      type="search"
                      value={codeSearch}
                      onChange={(event) => setCodeSearch(event.target.value)}
                      placeholder="Cari kode harga..."
                      className={INPUT_CLASS}
                    />

                    <ul className="mt-3 space-y-2">
                      {filteredCodes.length === 0 && (
                        <li className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
                          {codes.length === 0 ? 'Belum ada kode harga.' : 'Tidak ada kode yang cocok.'}
                        </li>
                      )}

                      {filteredCodes.map((code) => {
                        const used = usageByCode.get(code.id)?.length ?? 0;
                        const tierCount = tiersByCode.get(code.id)?.length ?? 0;

                        return (
                          <li key={code.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedCodeId(code.id)}
                              className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                                selectedCodeId === code.id
                                  ? 'border-orange-300 bg-orange-50'
                                  : 'border-slate-100 bg-white hover:border-orange-200'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="break-all text-sm font-semibold text-slate-800">{code.code}</p>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    code.isActive ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {code.isActive ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </div>

                              {code.description && (
                                <p className="mt-1 text-xs text-slate-500">{code.description}</p>
                              )}

                              <p className="mt-1.5 text-xs text-slate-400">
                                {tierCount} tier · dipakai {used} varian
                              </p>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="min-w-0">
                    {!selectedCode ? (
                      <div className="rounded-xl border border-dashed border-slate-200 px-6 py-14 text-center">
                        <div className="text-3xl">🏷️</div>
                        <p className="mt-3 font-semibold text-slate-700">Belum ada kode harga dipilih</p>
                        <p className="mt-1 text-sm text-slate-500">
                          Buat kode harga baru untuk mulai menyusun tangga harga.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div>
                            <h2 className="break-all text-lg font-bold text-slate-900">{selectedCode.code}</h2>
                            <p className="mt-1 text-sm text-slate-500">
                              {selectedCode.description || 'Tanpa deskripsi'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleCode(selectedCode)}
                            disabled={toggleCodeMutation.isPending}
                            className="shrink-0 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            {selectedCode.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </div>

                        {!selectedCode.isActive && (
                          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                            Kode nonaktif tidak muncul di pilihan pada tab Harga per Varian.
                            Varian yang sudah memakainya tetap tersimpan.
                          </p>
                        )}

                        <TierLadderEditor
                          priceCode={selectedCode}
                          tiers={selectedTiers}
                          usedBy={selectedUsage}
                        />

                        <div className="mt-6">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                            <h3 className="text-sm font-bold text-slate-800">
                              Dipakai oleh ({selectedUsage.length} varian)
                            </h3>

                            <label className="flex items-center gap-2 text-xs text-slate-500">
                              Simulasi qty
                              <input
                                type="number"
                                min="1"
                                value={simQty}
                                onChange={(event) => setSimQty(event.target.value)}
                                className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-orange-400"
                              />
                            </label>
                          </div>

                          {selectedUsage.length === 0 ? (
                            <p className="text-sm text-slate-400">
                              Belum dipasang pada varian mana pun.
                            </p>
                          ) : (
                            <div className="overflow-x-auto rounded-xl border border-slate-100">
                              <table className="w-full min-w-[420px] text-left text-xs">
                                <thead className="bg-orange-50/50 text-slate-500">
                                  <tr>
                                    <th className="px-3 py-2">Toko</th>
                                    <th className="px-3 py-2">Produk / Varian</th>
                                    <th className="px-3 py-2">Harga Dasar</th>
                                    <th className="px-3 py-2">Harga Satuan @ {Number(simQty) || 1}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {selectedUsage.map((row) => (
                                    <tr key={`${row.storeId}-${row.variantId}`}>
                                      <td className="px-3 py-2 text-slate-600">{row.storeName}</td>
                                      <td className="px-3 py-2 text-slate-700">
                                        {row.productName}
                                        {row.variantName ? ` – ${row.variantName}` : ''}
                                      </td>
                                      <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                                        {formatCurrency(row.basePrice)}
                                      </td>
                                      <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-700">
                                        {formatCurrency(
                                          resolveUnitPrice(selectedTiers, row.basePrice, Number(simQty) || 1)
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      <Modal
        isOpen={showCodeModal}
        onClose={() => setShowCodeModal(false)}
        title="Kode Harga Baru"
        description="Kode harga adalah paket tangga harga yang bisa dipasang pada banyak varian."
      >
        <form onSubmit={submitCode} className="space-y-4">
          <div>
            <label htmlFor="price-code" className="mb-1.5 block text-sm font-semibold text-slate-700">
              Kode
            </label>
            <input
              id="price-code"
              type="text"
              value={codeForm.code}
              onChange={(event) =>
                setCodeForm((form) => ({ ...form, code: event.target.value.toUpperCase() }))
              }
              placeholder="Mis. GROSIR-MINYAK-A"
              maxLength={50}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="price-code-desc" className="mb-1.5 block text-sm font-semibold text-slate-700">
              Deskripsi <span className="font-normal text-slate-400">(opsional)</span>
            </label>
            <input
              id="price-code-desc"
              type="text"
              value={codeForm.description}
              onChange={(event) =>
                setCodeForm((form) => ({ ...form, description: event.target.value }))
              }
              placeholder="Mis. Harga grosir minyak goreng"
              maxLength={150}
              className={INPUT_CLASS}
            />
          </div>

          {codeFormError && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {codeFormError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCodeModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={createCodeMutation.isPending}
              className="rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:opacity-50"
            >
              {createCodeMutation.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default HargaBertingkatPage;
