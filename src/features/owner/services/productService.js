import { axiosClient } from '@shared/lib/api/axiosClient';
import { ENDPOINTS } from '@shared/lib/api/endpoints';

const toNumber = (value) =>
  value === null || value === undefined || value === ''
    ? null
    : Number(value);

/** Pesan error yang ramah dari response backend. */
export const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

/** Bentuk DB (snake_case) -> bentuk UI. */
export const mapProduct = (p) => ({
  id: p.id,
  storeId: p.store_id,
  storeName: p.store_name ?? '',
  name: p.product_name,
  description: p.description ?? '',
  categoryId: p.category_id ?? null,
  brandId: p.brand_id ?? null,
  unitId: p.unit_id ?? null,
  category: p.category_name ?? null,
  brand: p.brand_name ?? null,
  unit: p.unit_name ?? null,
  isActive: Number(p.is_active) === 1,
  primaryVariantId: p.primary_variant_id ?? null,
  variantName: p.primary_variant_name ?? null,
  variantCount: Number(p.variant_count ?? 0),
  sku: p.sku ?? null,
  barcode: p.barcode ?? null,
  costPrice: toNumber(p.cost_price),
  sellPrice: toNumber(p.selling_price),
  weight: toNumber(p.weight),
  stock: Number(p.total_stock ?? 0),
});

export const mapVariant = (v) => ({
  id: v.id,
  productId: v.product_id,
  name: v.variant_name ?? '',
  sku: v.sku ?? '',
  barcode: v.barcode ?? '',
  costPrice: toNumber(v.cost_price) ?? 0,
  sellPrice: toNumber(v.selling_price) ?? 0,
  weight: toNumber(v.weight),
  stock: Number(v.stock ?? 0),
  minStock: Number(v.min_stock ?? 0),
  isActive: Number(v.is_active) === 1,
  storeId: v.store_id ?? v.product_store_id ?? null,
  baseUnit: v.base_unit_name ?? null,
  movementCount: Number(v.movement_count ?? 0),
  hasHistory: Number(v.movement_count ?? 0) > 0,
});

const mapList = (data) => ({
  items: (data?.data ?? []).map(mapProduct),
  meta: {
    page: Number(data?.page ?? 1),
    limit: Number(data?.limit ?? 10),
    total: Number(data?.total ?? 0),
    totalPages: Number(data?.total_pages ?? 1),
  },
});

const cleanParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) =>
        value !== undefined && value !== null && value !== '' && value !== 'all'
    )
  );

/** Daftar produk SATU toko. */
export async function getStoreProducts(storeId, filters = {}) {
  if (!storeId) throw new Error('store_id wajib diisi.');

  const { data } = await axiosClient.get(ENDPOINTS.PRODUCT.LIST, {
    params: cleanParams({
      store_id: Number(storeId),
      page: filters.page ?? 1,
      limit: filters.limit ?? 10,
      search: filters.search?.trim(),
      status: filters.status,
      category: filters.category,
      sort: 'product_id',
      order: 'DESC',
    }),
  });

  return mapList(data);
}

/** Ringkasan produk semua toko milik Owner (hanya baca). */
export async function getProductOverview(filters = {}) {
  const { data } = await axiosClient.get(ENDPOINTS.PRODUCT.OVERVIEW, {
    params: cleanParams({
      store_id: filters.storeId,
      page: filters.page ?? 1,
      limit: filters.limit ?? 10,
      search: filters.search?.trim(),
      status: filters.status,
      sort: 'product_id',
      order: 'DESC',
    }),
  });

  return mapList(data);
}

/** Daftar varian milik satu produk (menyertakan stok & stok minimum). */
export async function getProductVariants(storeId, productId) {
  const { data } = await axiosClient.get(ENDPOINTS.VARIANT.LIST, {
    params: { store_id: Number(storeId), product_id: Number(productId) },
  });

  return (data?.data ?? []).map(mapVariant);
}

const numberOrZero = (value) => (value === '' || value == null ? 0 : Number(value));

/**
 * CREATE: produk + varian default (satu transaksi di backend),
 * lalu stok awal (jika diisi) lewat stock-movements.
 *
 * Mengembalikan { product, stockError }.
 * stockError berisi pesan bila produk tersimpan tetapi stok awal gagal.
 */
export async function createProductWithStock({ storeId, form }) {
  const payload = {
    store_id: Number(storeId),
    product_name: form.name.trim(),
    description: form.description?.trim() || null,
    category_id: form.categoryId ? Number(form.categoryId) : null,
    brand_id: form.brandId ? Number(form.brandId) : null,
    unit_id: form.unitId ? Number(form.unitId) : null,
    is_active: 1,
    barcode: form.barcode?.trim() || '',
    cost_price: numberOrZero(form.costPrice),
    selling_price: numberOrZero(form.sellPrice),
    min_stock: numberOrZero(form.minStock),
  };

  if (form.sku?.trim()) payload.sku = form.sku.trim();
  if (form.weight !== '' && form.weight != null) {
    payload.weight = Number(form.weight);
  }

  const { data } = await axiosClient.post(ENDPOINTS.PRODUCT.CREATE, payload);
  const product = mapProduct(data.data);

  const initialStock = numberOrZero(form.initialStock);
  let stockError = null;

  if (initialStock > 0) {
    try {
      await axiosClient.post(ENDPOINTS.STOCK_MOVEMENT.CREATE, {
        store_id: Number(storeId),
        variant_id: Number(product.primaryVariantId),
        movement_type: 'IN',
        qty: initialStock,
        reference_type: 'INITIAL',
        note: 'Stok awal produk baru',
      });
    } catch (error) {
      stockError = getErrorMessage(error, 'alasan tidak diketahui');
    }
  }

  return { product, stockError };
}

/**
 * UPDATE: data inti produk (PUT /products/:id) lalu varian utama
 * (PUT /variants/:id). Kedua request tidak atomik, jadi kegagalan
 * varian dilaporkan terpisah.
 */
export async function updateProductWithVariant({ product, variantId, form }) {
  await axiosClient.put(ENDPOINTS.PRODUCT.UPDATE(product.id), {
    product_name: form.name.trim(),
    description: form.description?.trim() || null,
    category_id: form.categoryId ? Number(form.categoryId) : null,
    brand_id: form.brandId ? Number(form.brandId) : null,
    unit_id: form.unitId ? Number(form.unitId) : null,
  });

  if (variantId) {
    const variantPayload = {
      variant_name: form.variantName.trim(),
      sku: form.sku.trim(),
      barcode: form.barcode?.trim() || '',
      cost_price: numberOrZero(form.costPrice),
      selling_price: numberOrZero(form.sellPrice),
      min_stock: numberOrZero(form.minStock),
    };

    if (form.weight !== '' && form.weight != null) {
      variantPayload.weight = Number(form.weight);
    }

    try {
      await axiosClient.put(`${ENDPOINTS.VARIANT.LIST}/${variantId}`, variantPayload);
    } catch (error) {
      const reason = getErrorMessage(error, 'alasan tidak diketahui');
      const wrapped = new Error(
        `Data produk tersimpan, tetapi data varian gagal disimpan: ${reason}`
      );
      wrapped.response = error.response;
      throw wrapped;
    }
  }

  return true;
}

/** Nonaktifkan produk (soft delete): produk + semua variannya. */
export async function deactivateProduct(id) {
  const { data } = await axiosClient.delete(ENDPOINTS.PRODUCT.DELETE(id));
  return data;
}

/**
 * Aktifkan kembali produk. Backend menonaktifkan produk beserta semua
 * variannya, jadi keduanya harus diaktifkan lagi.
 */
export async function reactivateProduct({ product }) {
  await axiosClient.put(ENDPOINTS.PRODUCT.UPDATE(product.id), {
    product_name: product.name,
    is_active: 1,
  });

  const variants = await getProductVariants(product.storeId, product.id);

  for (const variant of variants.filter((v) => !v.isActive)) {
    await axiosClient.put(`${ENDPOINTS.VARIANT.LIST}/${variant.id}`, {
      is_active: 1,
    });
  }

  return true;
}

const variantPayload = (form) => {
  const payload = {
    variant_name: form.name.trim(),
    sku: form.sku.trim(),
    barcode: form.barcode?.trim() || '',
    cost_price: numberOrZero(form.costPrice),
    selling_price: numberOrZero(form.sellPrice),
    min_stock: numberOrZero(form.minStock),
  };
  if (form.weight !== '' && form.weight != null) payload.weight = Number(form.weight);
  return payload;
};

/** Tambah varian baru pada produk (store_id selalu mengikuti toko produk di backend). */
export async function createVariant({ productId, form }) {
  const { data } = await axiosClient.post(ENDPOINTS.VARIANT.LIST, {
    product_id: Number(productId),
    ...variantPayload(form),
  });
  return mapVariant(data.data);
}

/** Ubah data varian. Stok TIDAK diubah di sini (stok hanya lewat pergerakan stok). */
export async function updateVariant({ variantId, form }) {
  const { data } = await axiosClient.put(`${ENDPOINTS.VARIANT.LIST}/${variantId}`, variantPayload(form));
  return mapVariant(data.data);
}

/** Aktif/nonaktifkan varian. Riwayat & stok tidak disentuh. */
export async function setVariantActive({ variantId, isActive }) {
  const { data } = await axiosClient.patch(`${ENDPOINTS.VARIANT.LIST}/${variantId}/status`, {
    is_active: isActive ? 1 : 0,
  });
  return mapVariant(data.data);
}
