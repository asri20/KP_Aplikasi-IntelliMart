import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { masterKeys, productKeys } from '@shared/lib/constants/queryKeys';

import {
  createMasterItem,
  getMasterOptions,
} from '../services/lookupService';

import {
  createProductWithStock,
  createVariant,
  deactivateProduct,
  getProductOverview,
  getProductVariants,
  getStoreProducts,
  reactivateProduct,
  setVariantActive,
  updateProductWithVariant,
  updateVariant,
} from '../services/productService';

const keepPrevious = (previous) => previous;

/** Daftar produk SATU toko (cache dipisah per store_id + filter). */
export function useStoreProducts(storeId, filters = {}) {
  return useQuery({
    queryKey: productKeys.store(storeId, filters),
    queryFn: () => getStoreProducts(storeId, filters),
    enabled: Boolean(storeId),
    placeholderData: keepPrevious,
    retry: 1,
  });
}

/** Ringkasan produk semua toko milik Owner (hanya baca). */
export function useProductOverview(filters = {}) {
  return useQuery({
    queryKey: productKeys.overview(filters),
    queryFn: () => getProductOverview(filters),
    placeholderData: keepPrevious,
    retry: 1,
  });
}

/** Varian milik satu produk (termasuk stok dan stok minimum). */
export function useProductVariants(storeId, productId, enabled = true) {
  return useQuery({
    queryKey: productKeys.variants(storeId, productId),
    queryFn: () => getProductVariants(storeId, productId),
    enabled: Boolean(storeId && productId && enabled),
    staleTime: 0,
    retry: 1,
  });
}

function useInvalidateProducts() {
  const queryClient = useQueryClient();

  return () => {
    queryClient.invalidateQueries({ queryKey: productKeys.all });
    queryClient.invalidateQueries({ queryKey: ['stores'] });
  };
}

export function useCreateProduct() {
  const invalidate = useInvalidateProducts();

  return useMutation({
    mutationFn: createProductWithStock,
    onSuccess: invalidate,
  });
}

export function useUpdateProduct() {
  const invalidate = useInvalidateProducts();

  return useMutation({
    mutationFn: updateProductWithVariant,
    onSuccess: invalidate,
    // Sebagian data bisa saja sudah tersimpan, jadi tetap segarkan daftar.
    onError: invalidate,
  });
}

export function useDeactivateProduct() {
  const invalidate = useInvalidateProducts();

  return useMutation({
    mutationFn: deactivateProduct,
    onSuccess: invalidate,
  });
}

export function useReactivateProduct() {
  const invalidate = useInvalidateProducts();

  return useMutation({
    mutationFn: reactivateProduct,
    onSuccess: invalidate,
    onError: invalidate,
  });
}

/** Pilihan dropdown (aktif) milik SATU toko. */
export function useProductOptions(storeId, enabled = true) {
  const options = {
    staleTime: 60 * 1000,
    enabled: Boolean(storeId && enabled),
    retry: false,
  };

  const categories = useQuery({
    queryKey: masterKeys.list(storeId, 'categories'),
    queryFn: () => getMasterOptions('categories', storeId),
    ...options,
  });

  const brands = useQuery({
    queryKey: masterKeys.list(storeId, 'brands'),
    queryFn: () => getMasterOptions('brands', storeId),
    ...options,
  });

  const units = useQuery({
    queryKey: masterKeys.list(storeId, 'units'),
    queryFn: () => getMasterOptions('units', storeId),
    ...options,
  });

  return { categories, brands, units };
}

/** Tambah kategori/merek/satuan baru pada toko yang sedang dibuka. */
export function useCreateMasterItem(storeId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ type, name }) => createMasterItem({ type, storeId, name }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: masterKeys.list(storeId, variables.type),
      });
    },
  });
}

/** Tambah varian pada produk. */
export function useCreateVariant() {
  const invalidate = useInvalidateProducts();
  return useMutation({ mutationFn: createVariant, onSuccess: invalidate });
}

/** Ubah data varian. */
export function useUpdateVariant() {
  const invalidate = useInvalidateProducts();
  return useMutation({ mutationFn: updateVariant, onSuccess: invalidate });
}

/** Aktifkan / nonaktifkan varian. */
export function useSetVariantActive() {
  const invalidate = useInvalidateProducts();
  return useMutation({ mutationFn: setVariantActive, onSuccess: invalidate, onError: invalidate });
}
