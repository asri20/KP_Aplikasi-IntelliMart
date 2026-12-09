import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  OwnerSidebar,
  OwnerHeader,
  ProductTable,
  ProductDetailModal,
} from '@features/owner/components/organisms';
import { StatCard } from '@features/owner/components/molecules';
import VariantFilterSelect from '@features/owner/components/molecules/VariantFilterSelect';
import { useStores } from '@features/owner/hooks';
import { useVariantProducts } from '@features/owner/hooks/useVariantProducts';
import { getErrorMessage } from '@features/owner/services/productService';
import { Button } from '@shared/components/atoms';
import { ErrorState } from '@shared/components/feedback';

const PAGE_SIZE = 10;

const FILTER_CLASS =
  'rounded-xl border border-orange-100 bg-white px-4 py-2.5 text-sm text-slate-600 outline-none focus:border-orange-300';

/**
 * Halaman Produk (global) = RINGKASAN produk seluruh toko milik Owner.
 * Hanya baca. Tambah/edit/nonaktifkan produk dilakukan dari
 * Toko Saya -> Detail Toko.
 */
const ProdukPage = () => {
  const navigate = useNavigate();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [storeId, setStoreId] = useState('all');
  const [status, setStatus] = useState('all');
  const [variantKey, setVariantKey] = useState('');
  const [page, setPage] = useState(1);
  const [detailProduct, setDetailProduct] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data: stores = [] } = useStores();

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    variantOptions,
    variantsByProduct,
  } = useVariantProducts({
    scope: 'overview',
    storeId: storeId === 'all' ? null : storeId,
    storeIds: stores.map((store) => store.id),
    page,
    limit: PAGE_SIZE,
    search,
    status,
    variantKey,
  });

  const products = data?.items ?? [];
  const meta = data?.meta ?? { page: 1, total: 0, totalPages: 1 };

  return (
    <div className="min-h-screen bg-[#FFFDFC]">
      <div className="flex min-h-screen">
        <OwnerSidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <OwnerHeader />

          <main className="flex-1 p-6 lg:p-8">
            <div className="mb-7 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-2xl">
                  📦
                </div>

                <div>
                  <h1 className="text-2xl font-bold text-slate-900 lg:text-3xl">
                    Produk
                  </h1>

                  <p className="mt-1 text-sm text-slate-500">
                    Ringkasan produk dari semua toko Anda.
                  </p>
                </div>
              </div>

              <Button variant="primary" onClick={() => navigate('/toko-saya')}>
                Kelola Produk di Toko Saya →
              </Button>
            </div>

            <div className="mb-5 rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3 text-sm text-slate-600">
              Setiap produk dimiliki oleh satu toko. Untuk menambah, mengedit,
              atau menonaktifkan produk, buka{' '}
              <span className="font-semibold">Toko Saya → Detail Toko</span>.
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <StatCard
                icon="📦"
                tone="orange"
                title="Total Produk"
                value={isLoading ? '...' : meta.total}
                description="Sesuai filter yang dipilih"
              />

              <StatCard
                icon="🏬"
                tone="green"
                title="Jumlah Toko"
                value={stores.length}
                description="Toko milik Anda"
              />

              <StatCard
                icon="📄"
                tone="blue"
                title="Halaman"
                value={`${meta.page} / ${meta.totalPages}`}
                description={`${PAGE_SIZE} produk per halaman`}
              />
            </div>

            <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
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
                value={storeId}
                onChange={(e) => {
                  setStoreId(e.target.value);
                  setVariantKey('');
                  setPage(1);
                }}
                className={FILTER_CLASS}
              >
                <option value="all">Semua Toko</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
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

            <div className="mt-6">
              {isLoading && (
                <p className="py-10 text-center text-sm text-slate-400">
                  Memuat produk...
                </p>
              )}

              {isError && (
                <ErrorState
                  title="Gagal memuat produk"
                  message={getErrorMessage(error, 'Terjadi kesalahan saat memuat produk.')}
                  onRetry={refetch}
                />
              )}

              {!isLoading && !isError && (
                <ProductTable
                  mode="overview"
                  products={products}
                  variantsByProduct={variantsByProduct}
                  highlightKey={variantKey}
                  total={meta.total}
                  page={meta.page}
                  totalPages={meta.totalPages}
                  onPageChange={setPage}
                  onView={setDetailProduct}
                  onOpenStore={(product) => navigate(`/toko-saya/${product.storeId}`)}
                />
              )}
            </div>
          </main>

          <ProductDetailModal
            isOpen={Boolean(detailProduct)}
            onClose={() => setDetailProduct(null)}
            product={detailProduct}
          />
        </div>
      </div>
    </div>
  );
};

export default ProdukPage;