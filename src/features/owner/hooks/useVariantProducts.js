import { useMemo } from 'react';

import { useQuery } from '@tanstack/react-query';

import { getProductOverview, getStoreProducts } from '../services/productService';
import {
  buildVariantOptions,
  fetchAllProducts,
  filterProductsByVariant,
  getVariantCatalog,
  paginate,
} from '../services/variantFilterService';

const keepPrevious = (previous) => previous;

/**
 * Daftar produk dengan filter & pencarian per varian.
 *
 * - Tanpa filter varian dan tanpa kata kunci : pagination dari server (seperti biasa).
 * - Dengan filter varian atau kata kunci      : semua produk diambil lalu disaring
 *   di klien (pencarian ikut mencocokkan nama varian), kemudian dipaginasi.
 *
 * Semua query key diawali ['products', ...] sehingga ikut ter-refresh saat
 * produk dibuat/diubah/dinonaktifkan.
 *
 * @param {'overview'|'store'} scope
 * @param {number|string|null} storeId  wajib untuk scope 'store'; opsional untuk 'overview'
 * @param {Array<number|string>} storeIds  daftar toko untuk katalog varian saat overview "Semua Toko"
 */
export function useVariantProducts({
  scope = 'overview',
  storeId = null,
  storeIds = [],
  page = 1,
  limit = 10,
  search = '',
  status = 'all',
  category = 'all',
  variantKey = '',
}) {
  const catalogIds = storeId ? [storeId] : storeIds;
  const catalogKey = catalogIds.map(String).sort().join(',');
  const clientMode = Boolean(variantKey) || Boolean(search.trim());

  const catalogQuery = useQuery({
    queryKey: ['products', 'variantCatalog', catalogKey],
    queryFn: () => getVariantCatalog(catalogIds),
    enabled: catalogIds.length > 0,
    staleTime: 30 * 1000,
    retry: 1,
  });

  const catalog = catalogQuery.data;

  const variantOptions = useMemo(() => buildVariantOptions(catalog ?? []), [catalog]);

  // Semua varian per produk (dipakai tabel untuk menampilkan rincian varian).
  const variantsByProduct = useMemo(() => {
    const map = new Map();
    (catalog ?? []).forEach((variant) => {
      const key = Number(variant.productId);
      const list = map.get(key) ?? [];
      list.push(variant);
      map.set(key, list);
    });
    return map;
  }, [catalog]);

  const filters = { page, limit, search, status, category, variantKey };

  const productQuery = useQuery({
    queryKey: [
      'products',
      'variantList',
      scope,
      String(storeId ?? 'all'),
      filters,
      clientMode ? catalogQuery.dataUpdatedAt : 0,
    ],
    queryFn: async () => {
      if (!clientMode) {
        return scope === 'store'
          ? getStoreProducts(storeId, { page, limit, search, status, category })
          : getProductOverview({
              storeId: storeId ?? undefined,
              page,
              limit,
              search,
              status,
            });
      }

      const all = await fetchAllProducts({
        scope,
        storeId: storeId ?? undefined,
        status,
        category,
      });

      const filtered = filterProductsByVariant(all, catalog ?? [], {
        search,
        variantName: variantKey,
      });

      return paginate(filtered, page, limit);
    },
    enabled: (scope === 'store' ? Boolean(storeId) : true) && (!clientMode || catalogQuery.isSuccess),
    placeholderData: keepPrevious,
    retry: 1,
  });

  const catalogFailed = clientMode && catalogQuery.isError;

  return {
    data: productQuery.data,
    isLoading: productQuery.isLoading || (clientMode && catalogQuery.isLoading),
    isError: productQuery.isError || catalogFailed,
    error: productQuery.error ?? catalogQuery.error,
    refetch: () => {
      catalogQuery.refetch();
      return productQuery.refetch();
    },
    variantOptions,
    variantsByProduct,
    catalogLoading: catalogQuery.isLoading,
    clientMode,
  };
}
