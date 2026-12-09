import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { Button } from '@shared/components/atoms';
import { ErrorState } from '@shared/components/feedback';

import {
  OwnerSidebar,
  OwnerHeader,
  WarehouseManagement,
  ProductTable,
  CreateProductModal,
  ProductDetailModal,
  VariantManagerModal,
} from '@features/owner/components/organisms';

import {
  useStores,
  useProductOptions,
  useDeactivateProduct,
  useReactivateProduct,
} from '../hooks';
import VariantFilterSelect from '../components/molecules/VariantFilterSelect';
import { useVariantProducts } from '../hooks/useVariantProducts';
import { getInventoryStocks } from '../services/inventoryService';
import { getErrorMessage } from '../services/productService';

const PAGE_SIZE = 10;

const formatRupiah = (value) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));

const FLASH_STYLES = {
  success: 'border-green-200 bg-green-50 text-green-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-200 bg-red-50 text-red-700',
};

const FILTER_CLASS =
  'rounded-xl border border-orange-100 bg-white px-4 py-2.5 text-sm text-slate-600 outline-none focus:border-orange-300';

const StoreDetailPage = () => {
  const { storeId } = useParams();
  const navigate = useNavigate();

  const validStoreId = Boolean(storeId && /^\d+$/.test(storeId));

  const {
    data: stores = [],
    isLoading: storesLoading,
    isError: storesError,
    error: storesErrorDetail,
    refetch: refetchStores,
  } = useStores();

  const selectedStore = useMemo(
    () => stores.find((store) => String(store.id) === String(storeId)),
    [stores, storeId]
  );

  // ---------- Ringkasan stok (kartu di atas) ----------
  const [stockRows, setStockRows] = useState([]);
  const [stocksError, setStocksError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadStocks = async () => {
      setStocksError('');
      setStockRows([]);

      if (!validStoreId) return;

      try {
        const rows = await getInventoryStocks({ store_id: storeId });

        if (!cancelled) {
          setStockRows(
            (Array.isArray(rows) ? rows : []).filter(
              (row) => String(row.store_id) === String(storeId)
            )
          );
        }
      } catch (error) {
        if (!cancelled) {
          setStocksError(getErrorMessage(error, 'Gagal mengambil ringkasan stok toko.'));
        }
      }
    };

    loadStocks();

    return () => {
      cancelled = true;
    };
  }, [storeId, validStoreId, reloadKey]);

  const totalStock = stockRows.reduce((sum, row) => sum + Number(row.stock ?? 0), 0);
  const totalValue = stockRows.reduce(
    (sum, row) => sum + Number(row.stock ?? 0) * Number(row.base_price ?? 0),
    0
  );

  // ---------- Filter & daftar produk ----------
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [variantKey, setVariantKey] = useState('');
  const [page, setPage] = useState(1);

  // Debounce pencarian agar tidak memanggil API pada setiap ketikan.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Pindah toko: reset semua filter.
  useEffect(() => {
    setSearchInput('');
    setSearch('');
    setStatus('all');
    setCategory('all');
    setVariantKey('');
    setPage(1);
  }, [storeId]);

  const {
    data: productData,
    isLoading: productsLoading,
    isError: productsError,
    error: productsErrorDetail,
    refetch: refetchProducts,
    variantOptions,
    variantsByProduct,
  } = useVariantProducts({
    scope: 'store',
    storeId: validStoreId ? storeId : null,
    page,
    limit: PAGE_SIZE,
    search,
    status,
    category,
    variantKey,
  });

  const products = productData?.items ?? [];
  const meta = productData?.meta ?? { page: 1, total: 0, totalPages: 1 };

  const { categories } = useProductOptions(validStoreId ? storeId : null, true);

  // ---------- Aksi ----------
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);
  const [variantProduct, setVariantProduct] = useState(null);
  const [flash, setFlash] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const deactivateMutation = useDeactivateProduct();
  const reactivateMutation = useReactivateProduct();

  const handleCreate = () => {
    setFlash(null);
    setEditingProduct(null);
    setShowFormModal(true);
  };

  const handleEdit = (product) => {
    setFlash(null);
    setEditingProduct(product);
    setShowFormModal(true);
  };

  const handleCloseForm = () => {
    setShowFormModal(false);
    setEditingProduct(null);
  };

  const handleSaved = (result) => {
    setFlash(result);
    setReloadKey((key) => key + 1);
    if (!editingProduct) setPage(1);
  };

  const handleDeactivate = async (product) => {
    const confirmed = window.confirm(
      `Nonaktifkan produk "${product.name}"?\n\nProduk tidak akan tampil di POS. Riwayat transaksi dan stok tetap tersimpan, dan produk dapat diaktifkan kembali.`
    );
    if (!confirmed) return;

    setFlash(null);
    setBusyId(product.id);

    try {
      await deactivateMutation.mutateAsync(product.id);
      setFlash({ type: 'success', message: `Produk "${product.name}" berhasil dinonaktifkan.` });
      setReloadKey((key) => key + 1);
    } catch (error) {
      setFlash({ type: 'error', message: getErrorMessage(error, 'Produk gagal dinonaktifkan.') });
    } finally {
      setBusyId(null);
    }
  };

  const handleReactivate = async (product) => {
    setFlash(null);
    setBusyId(product.id);

    try {
      await reactivateMutation.mutateAsync({ product });
      setFlash({ type: 'success', message: `Produk "${product.name}" berhasil diaktifkan kembali.` });
      setReloadKey((key) => key + 1);
    } catch (error) {
      setFlash({ type: 'error', message: getErrorMessage(error, 'Produk gagal diaktifkan kembali.') });
    } finally {
      setBusyId(null);
    }
  };

  const hasFilter =
    Boolean(search) || status !== 'all' || category !== 'all' || Boolean(variantKey);

  return (
    <div className="min-h-screen bg-[#FFFDFC]">
      <div className="flex min-h-screen">
        <OwnerSidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <OwnerHeader />

          <main className="flex-1 p-6 lg:p-8">
            <Button variant="outline" onClick={() => navigate('/toko-saya')}>
              ← Kembali ke Toko Saya
            </Button>

            <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-2xl">
                  🏬
                </div>

                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    {selectedStore?.name ?? 'Detail Toko'}
                  </h1>

                  <p className="mt-1 text-sm text-slate-500">
                    {selectedStore?.location || `ID Toko: ${storeId}`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={handleCreate} disabled={!selectedStore}>
                  + Tambah Produk
                </Button>

                <Button variant="outline" onClick={() => navigate('/inventory')}>
                  Kelola Inventaris →
                </Button>
              </div>
            </div>

            {storesError && (
              <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {getErrorMessage(storesErrorDetail, 'Gagal memuat informasi toko.')}

                <button
                  type="button"
                  onClick={() => refetchStores()}
                  className="ml-2 font-semibold underline"
                >
                  Coba lagi
                </button>
              </div>
            )}

            {!storesLoading && !storesError && !selectedStore && (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                Toko tidak ditemukan pada daftar toko akun ini. Pastikan ID toko benar.
              </div>
            )}

            {selectedStore && (
              <>
                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <SummaryCard
                    icon="📦"
                    label="Jumlah Produk di Toko"
                    value={productsLoading ? '...' : meta.total}
                  />

                  <SummaryCard
                    icon="🧮"
                    label="Total Unit Stok"
                    value={totalStock.toLocaleString('id-ID')}
                  />

                  <SummaryCard
                    icon="💰"
                    label="Nilai Stok Berdasarkan Harga"
                    value={formatRupiah(totalValue)}
                  />
                </div>

                {stocksError && (
                  <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
                    {stocksError}
                  </p>
                )}

                <WarehouseManagement storeId={storeId} />

                <section className="mt-6">
                  <div className="mb-4">
                    <h2 className="text-lg font-bold text-slate-900">Produk Toko</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Kelola produk milik {selectedStore.name}. Produk toko lain tidak ditampilkan di sini.
                    </p>
                  </div>

                  {flash && (
                    <div
                      role={flash.type === 'error' ? 'alert' : 'status'}
                      className={`mb-4 rounded-xl border px-4 py-3 text-sm ${FLASH_STYLES[flash.type] ?? FLASH_STYLES.success}`}
                    >
                      {flash.message}
                    </div>
                  )}

                  <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="relative flex-1">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                        🔍
                      </span>

                      <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Cari produk, varian, SKU, atau barcode..."
                        className="w-full rounded-xl border border-orange-100 bg-white py-2.5 pl-11 pr-4 text-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-100"
                      />
                    </div>

                    <select
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        setPage(1);
                      }}
                      className={FILTER_CLASS}
                    >
                      <option value="all">Semua Kategori</option>
                      {(categories.data ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>

                    <VariantFilterSelect
 value={variantKey}
 onChange={(value) => {
 setVariantKey(value);
 setPage(1);
 }}
 options={variantOptions}
 className={FILTER_CLASS}
 />

                    <select
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value);
                        setPage(1);
                      }}
                      className={FILTER_CLASS}
                    >
                      <option value="all">Semua Status</option>
                      <option value="active">Aktif</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>

                  {productsLoading && (
                    <p className="py-10 text-center text-sm text-slate-400">
                      Memuat produk...
                    </p>
                  )}

                  {productsError && (
                    <ErrorState
                      title="Gagal memuat produk"
                      message={getErrorMessage(productsErrorDetail, 'Terjadi kesalahan saat memuat produk.')}
                      onRetry={refetchProducts}
                    />
                  )}

                  {!productsLoading && !productsError && products.length === 0 && (
                    <div className="rounded-2xl border border-orange-100 bg-white p-10 text-center shadow-sm">
                      <div className="text-4xl">📦</div>

                      <h3 className="mt-3 font-semibold text-slate-800">
                        {hasFilter ? 'Tidak ada produk yang cocok' : 'Belum ada produk di toko ini'}
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        {hasFilter
                          ? 'Ubah kata kunci atau filter pencarian Anda.'
                          : 'Mulai dengan menambahkan produk pertama untuk toko ini.'}
                      </p>

                      {!hasFilter && (
                        <div className="mt-4">
                          <Button variant="primary" onClick={handleCreate}>
                            + Tambah Produk
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {!productsLoading && !productsError && products.length > 0 && (
                    <ProductTable
                      mode="store"
                      products={products}
                      variantsByProduct={variantsByProduct}
                      highlightKey={variantKey}
                      total={meta.total}
                      page={meta.page}
                      totalPages={meta.totalPages}
                      onPageChange={setPage}
                      onView={setDetailProduct}
                      onEdit={handleEdit}
                      onManageVariants={setVariantProduct}
                      onDeactivate={handleDeactivate}
                      onReactivate={handleReactivate}
                      busyId={busyId}
                    />
                  )}
                </section>

                <CreateProductModal
                  isOpen={showFormModal}
                  onClose={handleCloseForm}
                  storeId={storeId}
                  storeName={selectedStore.name}
                  product={editingProduct}
                  onSaved={handleSaved}
                  onManageVariants={setVariantProduct}
                />

                <VariantManagerModal
                  isOpen={Boolean(variantProduct)}
                  onClose={() => setVariantProduct(null)}
                  product={variantProduct}
                  storeId={storeId}
                  storeName={selectedStore.name}
                />

                <ProductDetailModal
                  isOpen={Boolean(detailProduct)}
                  onClose={() => setDetailProduct(null)}
                  product={detailProduct}
                />
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

const SummaryCard = ({ icon, label, value }) => (
  <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
      </div>

      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-2xl">
        {icon}
      </div>
    </div>
  </div>
);

export default StoreDetailPage;