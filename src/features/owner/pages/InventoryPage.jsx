import { useEffect, useMemo, useState } from 'react';
import { useStores } from '../hooks/useStores';
import { useWarehouses } from '../hooks/useWarehouses';
import { ReceiveStockModal } from '../components/organisms';
import {
  getInventoryVariants,
  getInventoryStocks,
  getInventoryMovements,
  getWarehouseInventory,
} from '../services/inventoryService';
import {
  buildVariantOptions,
  fetchAllProducts,
} from '../services/variantFilterService';
import {
  isDefaultVariantName,
  matchesVariantFilter,
} from '../services/variantDisplay';
import VariantFilterSelect from '../components/molecules/VariantFilterSelect';

const tabs = [
  'Stok Produk',
  'Stok Masuk',
  'Stok Keluar',
  'Riwayat Pergerakan',
];

const getArray = (value) => (Array.isArray(value) ? value : []);

const formatDate = (value) => {
  if (!value) return '-';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Status stok per varian:
 *  - Stok Habis   : stok 0
 *  - Stok Menipis : stok <= stok minimum (hanya bila stok minimum diisi)
 *  - Tersedia     : selain itu
 */
const getStockStatus = (stock, minStock) => {
  if (stock <= 0) {
    return { label: 'Stok Habis', badge: 'bg-red-50 text-red-600', text: 'text-red-600' };
  }
  if (minStock > 0 && stock <= minStock) {
    return { label: 'Stok Menipis', badge: 'bg-amber-50 text-amber-700', text: 'text-amber-600' };
  }
  return { label: 'Tersedia', badge: 'bg-green-50 text-green-700', text: 'text-slate-800' };
};

const mapProduct = (variant, stockRows, warehouseRows, warehouseFilter, categoryByProduct) => {
  const variantId = variant.id ?? variant.variant_id;

  const stockRow = stockRows.find(
    (row) => String(row.variant_id) === String(variantId)
  );

  // Stok per gudang (dari tm_inventory) untuk varian ini.
  const perWarehouse = warehouseRows
    .filter((row) => String(row.variant_id) === String(variantId))
    .map((row) => ({
      warehouseId: row.warehouse_id,
      name: row.warehouse_name,
      qty: Number(row.stock_qty || 0),
      isDefault: Number(row.is_default) === 1,
    }));

  // Semua Gudang = total toko; gudang tertentu = stok gudang itu saja.
  const stock =
    warehouseFilter === 'all'
      ? Number(stockRow?.stock ?? 0)
      : Number(
          perWarehouse.find(
            (row) => String(row.warehouseId) === String(warehouseFilter)
          )?.qty ?? 0
        );

  return {
    id: String(variantId),
    variantId,
    name:
      stockRow?.product_name ||
      variant.product_name ||
      variant.name ||
      'Produk tanpa nama',
    variantName:
      stockRow?.variant_name ||
      variant.variant_name ||
      variant.name ||
      '',
    sku: stockRow?.sku || variant.sku || '-',
    barcode: variant.barcode || stockRow?.barcode || '',
    isActive: Number(variant.is_active ?? 1) === 1,
    productId: variant.product_id ?? stockRow?.product_id ?? null,
    minStock: Number(variant.min_stock ?? stockRow?.min_stock ?? 0),
    // Kategori dibaca dari daftar produk toko (endpoint varian tidak membawa kategori).
    category:
      categoryByProduct.get(Number(variant.product_id)) ||
      variant.category_name ||
      variant.category ||
      stockRow?.category_name ||
      'Tanpa Kategori',
    unit:
      variant.unit_name ||
      variant.unit ||
      stockRow?.unit_name ||
      'Unit',
    stock,
    perWarehouse,
  };
};

const mapMovement = (movement, products) => {
  const product = products.find(
    (item) => String(item.variantId) === String(movement.variant_id)
  );

  const movementType = String(
    movement.movement_type || ''
  ).toUpperCase();

  const incoming = ['IN', 'ADJUSTMENT_IN'].includes(movementType);

  return {
    id: movement.id,
    type: incoming ? 'Masuk' : 'Keluar',
    movementType,
    variantId: movement.variant_id,
    product:
      movement.product_name ||
      movement.variant_name ||
      product?.name ||
      'Produk',
    qty: Number(movement.qty || 0),
    warehouseId: movement.warehouse_id ?? null,
    warehouseName: movement.warehouse_name || '',
    date: formatDate(movement.created_at),
    note: movement.note || '',
  };
};

const InventoryPage = () => {
  const {
    data: stores = [],
    isLoading: storesLoading,
    isError: storesError,
  } = useStores();

  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [variants, setVariants] = useState([]);
  const [stockRows, setStockRows] = useState([]);
  const [rawMovements, setRawMovements] = useState([]);
  const [activeTab, setActiveTab] = useState('Stok Produk');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua Kategori');
  const [variantFilter, setVariantFilter] = useState('');
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [inventoryError, setInventoryError] = useState('');
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [flash, setFlash] = useState(null);
  const [warehouseRows, setWarehouseRows] = useState([]);
  const [categoryByProduct, setCategoryByProduct] = useState(() => new Map());
  const [warehouseFilter, setWarehouseFilter] = useState('all');

  // Pilih toko pertama jika belum ada toko yang dipilih.
  useEffect(() => {
    if (!stores.length) {
      setSelectedStoreId('');
      return;
    }

    setSelectedStoreId((currentId) => {
      const exists = stores.some(
        (store) => String(store.id) === String(currentId)
      );

      return exists ? currentId : String(stores[0].id);
    });
  }, [stores]);

  // Memuat data inventaris berdasarkan toko yang dipilih.
  const { data: warehouseList = [] } = useWarehouses(selectedStoreId);

  const activeWarehouses = useMemo(
    () => warehouseList.filter((item) => Number(item.is_active) === 1),
    [warehouseList]
  );

  const loadInventory = async (storeId) => {
    if (!storeId) {
      setVariants([]);
      setStockRows([]);
      setRawMovements([]);
      return;
    }

    setLoadingInventory(true);
    setInventoryError('');

    try {
      const numericStoreId = Number(storeId);

      const [variantResult, stockResult, movementResult, warehouseResult, productResult] =
        await Promise.all([
          getInventoryVariants({
            store_id: numericStoreId,
          }),
          getInventoryStocks({
            store_id: numericStoreId,
          }),
          getInventoryMovements({
            store_id: numericStoreId,
          }),
          // Stok per gudang. Jika endpoint belum tersedia, halaman tetap
          // jalan dengan total toko.
          getWarehouseInventory({
            store_id: numericStoreId,
          }).catch((error) => {
            console.warn('Stok per gudang tidak tersedia:', error.message);
            return [];
          }),
          // Daftar produk toko, dipakai untuk kategori. Bila gagal, halaman tetap jalan.
          fetchAllProducts({ scope: 'store', storeId: numericStoreId }).catch((error) => {
            console.warn('Kategori produk tidak tersedia:', error.message);
            return [];
          }),
        ]);

      setVariants(getArray(variantResult));
      setStockRows(getArray(stockResult));
      setRawMovements(getArray(movementResult));
      setWarehouseRows(getArray(warehouseResult));
      setCategoryByProduct(
        new Map(
          getArray(productResult).map((item) => [Number(item.id), item.category || null])
        )
      );
    } catch (error) {
      console.error('Gagal memuat inventaris:', error);

      setVariants([]);
      setStockRows([]);
      setRawMovements([]);

      setInventoryError(
        error.response?.data?.message ||
          error.message ||
          'Gagal mengambil data inventaris dari server.'
      );
    } finally {
      setLoadingInventory(false);
    }
  };

  // Memuat ulang data ketika toko berubah.
  useEffect(() => {
    if (!selectedStoreId) {
      setVariants([]);
      setStockRows([]);
      setRawMovements([]);
      return;
    }

    setSearch('');
    setCategory('Semua Kategori');
    setVariantFilter('');
    setActiveTab('Stok Produk');
    setFlash(null);
    setShowReceiveModal(false);
    setWarehouseFilter('all');
    setWarehouseRows([]);

    loadInventory(selectedStoreId);
  }, [selectedStoreId]);

  const products = useMemo(() => {
    return variants.map((variant) =>
      mapProduct(variant, stockRows, warehouseRows, warehouseFilter, categoryByProduct)
    );
  }, [variants, stockRows, warehouseRows, warehouseFilter, categoryByProduct]);

  const productCount = useMemo(
    () => new Set(products.map((product) => product.productId ?? product.name)).size,
    [products]
  );

  const movements = useMemo(() => {
    const mapped = rawMovements.map((movement) =>
      mapMovement(movement, products)
    );

    const byWarehouse =
      warehouseFilter === 'all'
        ? mapped
        : mapped.filter(
            (movement) =>
              String(movement.warehouseId) === String(warehouseFilter)
          );

    if (!variantFilter) return byWarehouse;

    // Hanya pergerakan milik varian yang namanya dipilih.
    const variantIds = new Set(
      products
        .filter(
          (product) =>
            matchesVariantFilter(product.variantName, variantFilter)
        )
        .map((product) => String(product.variantId))
    );

    return byWarehouse.filter((movement) =>
      variantIds.has(String(movement.variantId))
    );
  }, [rawMovements, products, warehouseFilter, variantFilter]);

  const selectedStore = stores.find(
    (store) => String(store.id) === String(selectedStoreId)
  );

  const totalStock = products.reduce(
    (total, product) => total + product.stock,
    0
  );

  const incomingTotal = movements
    .filter((item) => item.type === 'Masuk')
    .reduce((sum, item) => sum + item.qty, 0);

  const outgoingTotal = movements
    .filter((item) => item.type === 'Keluar')
    .reduce((sum, item) => sum + item.qty, 0);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const query = search.toLowerCase();

      const matchesSearch =
        product.name.toLowerCase().includes(query) ||
        product.variantName.toLowerCase().includes(query) ||
        String(product.sku).toLowerCase().includes(query) ||
        String(product.barcode).toLowerCase().includes(query);

      const matchesVariant =
        !variantFilter ||
        matchesVariantFilter(product.variantName, variantFilter);

      const matchesCategory =
        category === 'Semua Kategori' ||
        product.category === category;

      const productMovements = movements.filter(
        (movement) =>
          String(movement.variantId) === String(product.variantId)
      );

      const matchesTab =
        activeTab === 'Stok Produk' ||
        (activeTab === 'Stok Masuk' &&
          productMovements.some(
            (movement) => movement.type === 'Masuk'
          )) ||
        (activeTab === 'Stok Keluar' &&
          productMovements.some(
            (movement) => movement.type === 'Keluar'
          )) ||
        activeTab === 'Riwayat Pergerakan';

      return matchesSearch && matchesVariant && matchesCategory && matchesTab;
    });
  }, [products, movements, search, category, variantFilter, activeTab]);

  const handleReceived = (result) => {
    setFlash(result);
    loadInventory(selectedStoreId);
  };

  const categories = useMemo(
    () => [
      'Semua Kategori',
      ...new Set(products.map((product) => product.category)),
    ],
    [products]
  );

  const variantOptions = useMemo(
    () =>
      buildVariantOptions(
        products.map((product) => ({
 name: product.variantName,
 productId: product.productId ?? product.name,
 }))
      ),
    [products]
  );

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1600px] space-y-6">

        {/* HEADER */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-2xl">
                📦
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Manajemen Stok
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                  Kelola persediaan dan pantau pergerakan stok toko.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
              <label
                htmlFor="inventory-store"
                className="mb-2 block font-semibold text-slate-700"
              >
                🏪 Pilih Toko
              </label>

              <select
                id="inventory-store"
                value={selectedStoreId}
                onChange={(event) =>
                  setSelectedStoreId(event.target.value)
                }
                disabled={storesLoading || stores.length === 0}
                className="w-full min-w-[190px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:cursor-not-allowed disabled:bg-slate-50"
              >
                {storesLoading ? (
                  <option value="">Memuat toko...</option>
                ) : stores.length === 0 ? (
                  <option value="">Belum ada toko</option>
                ) : (
                  stores.map((store) => (
                    <option key={store.id} value={String(store.id)}>
                      {store.name}
                    </option>
                  ))
                )}
              </select>

              {storesError && (
                <p className="mt-2 text-xs text-red-600">
                  Gagal memuat daftar toko.
                </p>
              )}
            </div>

            {warehouseRows.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
                <label
                  htmlFor="inventory-warehouse"
                  className="mb-2 block font-semibold text-slate-700"
                >
                  🏭 Pilih Gudang
                </label>

                <select
                  id="inventory-warehouse"
                  value={warehouseFilter}
                  onChange={(event) => setWarehouseFilter(event.target.value)}
                  className="w-full min-w-[190px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                >
                  <option value="all">Semua Gudang</option>
                  {activeWarehouses.map((item) => (
                    <option
                      key={item.warehouse_id}
                      value={String(item.warehouse_id)}
                    >
                      {item.warehouse_name}
                      {Number(item.is_default) === 1 ? ' (Utama)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setFlash(null);
                setShowReceiveModal(true);
              }}
              disabled={!selectedStore || loadingInventory}
              className="rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Terima Stok
            </button>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
              <p className="font-semibold text-slate-700">
                📅{' '}
                {new Date().toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>

              <p className="mt-1 text-xs text-slate-400">
                Ringkasan persediaan
              </p>
            </div>
          </div>
        </div>

        {selectedStore && (
          <p className="text-sm text-slate-500">
            Toko yang dipilih:{' '}
            <span className="font-semibold text-slate-700">
              {selectedStore.name}
            </span>
          </p>
        )}

        {/* ERROR */}
        {inventoryError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {inventoryError}

            <button
              type="button"
              onClick={() => loadInventory(selectedStoreId)}
              className="ml-3 font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
        )}

        {/* HASIL TERIMA STOK */}
        {flash && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm ${
              flash.type === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-green-200 bg-green-50 text-green-700'
            }`}
          >
            {flash.message}
          </div>
        )}

        {/* SUMMARY */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            icon="🛍️"
            label="Total Produk"
            value={productCount}
            detail={`${products.length} varian terdaftar`}
            color="blue"
          />

          <SummaryCard
            icon="📦"
            label="Total Stok"
            value={totalStock.toLocaleString('id-ID')}
            detail="Total unit tersedia"
            color="green"
          />

          <SummaryCard
            icon="↗️"
            label="Stok Masuk"
            value={incomingTotal.toLocaleString('id-ID')}
            detail="Unit dalam riwayat"
            color="orange"
          />

          <SummaryCard
            icon="↘️"
            label="Stok Keluar"
            value={outgoingTotal.toLocaleString('id-ID')}
            detail="Unit dalam riwayat"
            color="red"
          />
        </div>

        {/* INVENTORY CONTENT */}
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">

          {/* PRODUCT TABLE */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-4 pt-3 sm:px-6">
              {tabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`shrink-0 border-b-2 px-3 py-4 text-sm font-semibold transition ${
                    activeTab === tab
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="p-4 sm:p-6">
              <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {activeTab === 'Stok Produk'
                      ? 'Daftar Stok Produk'
                      : activeTab}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {activeTab === 'Stok Produk'
                      ? 'Lihat jumlah persediaan produk di toko Anda.'
                      : 'Pantau catatan pergerakan persediaan.'}
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari produk, varian, atau SKU..."
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100 sm:w-56"
                  />

                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-400"
                  >
                    {categories.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>

                  <VariantFilterSelect
 value={variantFilter}
 onChange={setVariantFilter}
 options={variantOptions}
 className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-400"
 />
                </div>
              </div>

              {loadingInventory && (
                <p className="mb-4 text-sm text-slate-500">
                  Memuat data inventaris...
                </p>
              )}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <th className="rounded-l-lg px-4 py-4 font-semibold">
                        No
                      </th>
                      <th className="px-4 py-4 font-semibold">Produk</th>
                      <th className="px-4 py-4 font-semibold">SKU</th>
                      <th className="px-4 py-4 font-semibold">Kategori</th>
                      <th className="px-4 py-4 font-semibold">
                        {warehouseFilter === 'all' ? 'Stok (Total)' : 'Stok (Gudang)'}
                      </th>
                      <th className="rounded-r-lg px-4 py-4 font-semibold">
                        Status
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredProducts.map((product, index) => {
                      const stockStatus = getStockStatus(product.stock, product.minStock);

                      return (
                      <tr
                        key={product.variantId}
                        className="transition hover:bg-orange-50/40"
                      >
                        <td className="px-4 py-4 text-slate-400">
                          {index + 1}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-lg">
                              🛒
                            </div>

                            <div>
                              <p className="font-semibold text-slate-800">
                                {product.name}
                              </p>

                              {isDefaultVariantName(product.variantName) ? (
                                <p className="mt-1 text-xs text-slate-400">
                                  Tanpa varian
                                </p>
                              ) : (
                                product.variantName &&
                                product.variantName !== product.name && (
                                  <span className="mt-1 inline-block rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-600">
                                    {product.variantName}
                                  </span>
                                )
                              )}

                              <p className="mt-1 text-xs text-slate-400">
                                Satuan: {product.unit}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 text-slate-500">
                          {product.sku}
                        </td>

                        <td className="px-4 py-4">
                          <span className="inline-block rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                            {product.category}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <span className={`font-bold ${stockStatus.text}`}>
                            {product.stock}
                          </span>

                          <span className="ml-1 text-xs text-slate-400">
                            {product.unit}
                          </span>

                          {product.minStock > 0 && (
                            <p className="mt-1 text-xs text-slate-400">
                              Min. {product.minStock}
                            </p>
                          )}

                          {warehouseFilter === 'all' &&
                            product.perWarehouse.length > 1 && (
                              <p className="mt-1 text-xs text-slate-400">
                                {product.perWarehouse
                                  .map((item) => `${item.name}: ${item.qty}`)
                                  .join(' · ')}
                              </p>
                            )}
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${stockStatus.badge}`}
                          >
                            {stockStatus.label}
                          </span>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>

                {!loadingInventory && filteredProducts.length === 0 && (
                  <div className="py-12 text-center">
                    <div className="text-3xl">🔎</div>

                    <p className="mt-3 font-semibold text-slate-700">
                      {selectedStoreId
                        ? 'Belum ada data stok untuk ditampilkan'
                        : 'Pilih toko terlebih dahulu'}
                    </p>

                    <p className="mt-1 text-sm text-slate-500">
                      Produk akan muncul setelah data varian tersedia di database.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-col justify-between gap-2 border-t border-slate-100 pt-4 text-sm text-slate-500 sm:flex-row sm:items-center">
                <span>
                  Menampilkan {filteredProducts.length} dari {products.length} varian
                </span>

                <span className="text-xs">
                  {selectedStore
                    ? `Toko: ${selectedStore.name}`
                    : 'Belum ada toko dipilih'}
                </span>
              </div>
            </div>
          </section>

          {/* RIGHT SIDEBAR */}
          <aside className="space-y-5">

            {/* STOCK FLOW INFORMATION */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-bold text-slate-900">
                Alur Pergerakan Stok
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Pergerakan persediaan dicatat melalui proses operasional toko.
              </p>

              <div className="mt-5 space-y-4">

                <div className="flex gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-100 text-lg text-green-700">
                    ↑
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Stok Masuk
                    </p>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Klik tombol Terima Stok untuk mencatat barang masuk,
                      baik lewat input manual maupun pemindaian barcode.
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-100" />

                <div className="flex gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg text-red-600">
                    ↓
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Stok Keluar
                    </p>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Berkurang otomatis berdasarkan transaksi penjualan
                      melalui POS.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* RECENT MOVEMENTS */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900">
                  Pergerakan Terbaru
                </h2>

                <button
                  type="button"
                  onClick={() => setActiveTab('Riwayat Pergerakan')}
                  className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                >
                  Lihat Semua
                </button>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {movements.slice(0, 5).map((movement) => (
                  <div
                    key={movement.id}
                    className="flex gap-3 py-4 first:pt-0"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg ${
                        movement.type === 'Masuk'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-600'
                      }`}
                    >
                      {movement.type === 'Masuk' ? '↑' : '↓'}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800">
                        Stok {movement.type} · {movement.product}
                      </p>

                      <p
                        className={`mt-1 text-xs font-semibold ${
                          movement.type === 'Masuk'
                            ? 'text-green-600'
                            : 'text-red-600'
                        }`}
                      >
                        {movement.type === 'Masuk' ? '+' : '-'}
                        {movement.qty} unit
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {movement.date}
                        {movement.warehouseName
                          ? ` · ${movement.warehouseName}`
                          : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {movements.length === 0 && (
                <p className="py-6 text-sm text-slate-500">
                  Belum ada pergerakan stok.
                </p>
              )}
            </div>

            {/* STOCK TIPS */}
            <div className="rounded-2xl border border-orange-100 bg-orange-50 p-5">
              <div className="flex gap-3">
                <span className="text-xl">💡</span>

                <div>
                  <p className="text-sm font-bold text-orange-900">
                    Tips pengelolaan stok
                  </p>

                  <p className="mt-1 text-sm leading-6 text-orange-800">
                    Periksa produk dengan stok rendah secara berkala.
                    Pastikan penerimaan barang dan transaksi penjualan
                    tercatat agar jumlah persediaan tetap akurat.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {selectedStore && (
        <ReceiveStockModal
          isOpen={showReceiveModal}
          onClose={() => setShowReceiveModal(false)}
          storeId={selectedStoreId}
          storeName={selectedStore.name}
          products={products}
          warehouses={activeWarehouses}
          onReceived={handleReceived}
        />
      )}
    </div>
  );
};

const SummaryCard = ({ icon, label, value, detail, color }) => {
  const colors = {
    blue: 'border-blue-100 bg-blue-50/70 text-blue-700',
    green: 'border-green-100 bg-green-50/70 text-green-700',
    orange: 'border-orange-100 bg-orange-50/70 text-orange-700',
    red: 'border-red-100 bg-red-50/70 text-red-700',
  };

  return (
    <div
      className={`rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${colors[color]}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{label}</p>

          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {value}
          </p>

          <p className="mt-1 text-xs opacity-75">{detail}</p>
        </div>

        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-2xl shadow-sm">
          {icon}
        </div>
      </div>
    </div>
  );
};

export default InventoryPage;