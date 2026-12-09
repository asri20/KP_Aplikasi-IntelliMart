import { axiosClient } from '@shared/lib/api/axiosClient';

import { getProductOverview, getStoreProducts } from './productService';
import {
  VARIANT_FILTER_HAS,
  VARIANT_FILTER_NONE,
  isDefaultVariantName,
  isSpecialVariantKey,
} from './variantDisplay';

const VARIANTS_URL = '/variants';
const FETCH_ALL_LIMIT = 100;
const MAX_PAGES = 30;

const toNumber = (value) =>
  value === null || value === undefined || value === '' ? null : Number(value);

/** Kunci perbandingan nama varian (tidak peka huruf besar/kecil). */
export const normalizeVariantName = (value) =>
  String(value ?? '').trim().toLowerCase();

/** Varian dari GET /variants -> bentuk ringan untuk filter. */
const mapCatalogVariant = (row, storeId) => ({
  id: row.id,
  productId: row.product_id,
  storeId: Number(storeId),
  name: row.variant_name ?? '',
  sku: row.sku ?? '',
  barcode: row.barcode ?? '',
  costPrice: toNumber(row.cost_price),
  sellPrice: toNumber(row.selling_price),
  stock: Number(row.stock ?? 0),
  isActive: Number(row.is_active) === 1,
});

/** Semua varian dari satu atau beberapa toko milik Owner. */
export async function getVariantCatalog(storeIds = []) {
  const ids = [...new Set(storeIds.map(Number).filter((id) => id > 0))];

  const perStore = await Promise.all(
    ids.map(async (storeId) => {
      const { data } = await axiosClient.get(VARIANTS_URL, {
        params: { store_id: storeId },
      });
      const rows = Array.isArray(data?.data) ? data.data : [];
      return rows.map((row) => mapCatalogVariant(row, storeId));
    })
  );

  return perStore.flat();
}

/**
 * Opsi dropdown "Varian":
 *  - group 'type' : "Produk bervarian" dan "Tanpa varian" (hanya muncul bila ada datanya)
 *  - group 'name' : satu opsi per nama varian sungguhan (varian "Default" TIDAK ikut,
 *                   karena itu bukan varian, hanya penanda produk tanpa varian)
 */
export function buildVariantOptions(catalog = []) {
  const names = new Map();
  const hasVariantProducts = new Set();
  const noVariantProducts = new Set();

  catalog.forEach((variant, index) => {
    const key = normalizeVariantName(variant.name);
    if (!key) return;
    const productKey = variant.productId ?? `row-${index}`;

    if (isDefaultVariantName(variant.name)) {
      noVariantProducts.add(productKey);
      return;
    }

    hasVariantProducts.add(productKey);
    const current = names.get(key);
    if (current) {
      current.count += 1;
    } else {
      names.set(key, { value: key, label: variant.name.trim(), count: 1, group: 'name' });
    }
  });

  // Produk yang punya varian sungguhan tidak dihitung sebagai "tanpa varian".
  hasVariantProducts.forEach((id) => noVariantProducts.delete(id));

  // Sengaja tanpa opsi "Produk bervarian": cukup pilih nama varian langsung.
  const types = [];
  if (noVariantProducts.size > 0) {
    types.push({ value: VARIANT_FILTER_NONE, label: 'Tanpa varian', count: noVariantProducts.size, group: 'type' });
  }

  const sorted = [...names.values()].sort((a, b) =>
    a.label.localeCompare(b.label, 'id', { numeric: true, sensitivity: 'base' })
  );

  return [...types, ...sorted];
}

/** Ambil SEMUA produk (semua halaman) untuk disaring di sisi klien. */
export async function fetchAllProducts({ scope, storeId, status, category }) {
  const items = [];
  let page = 1;
  let totalPages = 1;

  do {
    const result =
      scope === 'store'
        ? await getStoreProducts(storeId, {
            page,
            limit: FETCH_ALL_LIMIT,
            status,
            category,
          })
        : await getProductOverview({
            storeId,
            page,
            limit: FETCH_ALL_LIMIT,
            status,
          });

    items.push(...result.items);
    totalPages = result.meta.totalPages;
    page += 1;
  } while (page <= totalPages && page <= MAX_PAGES);

  return items;
}

/** Baris produk ditampilkan dengan data varian yang cocok. */
const withVariant = (product, variant) => ({
  ...product,
  primaryVariantId: variant.id,
  variantName: variant.name,
  sku: variant.sku || null,
  barcode: variant.barcode || null,
  costPrice: variant.costPrice,
  sellPrice: variant.sellPrice,
  stock: variant.stock,
});

const includesText = (value, query) =>
  String(value ?? '').toLowerCase().includes(query);

/**
 * Saring produk berdasarkan varian.
 *
 * - variantName : hanya produk yang punya varian dengan nama itu.
 * - search      : cocok bila nama produk ATAU nama/SKU/barcode salah satu varian cocok.
 *
 * Bila filter varian aktif atau pencarian cocok lewat varian, baris produk
 * menampilkan varian yang cocok (nama varian, SKU, harga, stok).
 */
export function filterProductsByVariant(
  products,
  catalog,
  { search = '', variantName = '' } = {}
) {
  const query = search.trim().toLowerCase();
  const wanted = normalizeVariantName(variantName);

  const byProduct = new Map();
  catalog.forEach((variant) => {
    const list = byProduct.get(variant.productId) ?? [];
    list.push(variant);
    byProduct.set(variant.productId, list);
  });

  const result = [];

  products.forEach((product) => {
    const variants = byProduct.get(product.id) ?? [];
    const special = isSpecialVariantKey(wanted);
    let candidates = variants;

    if (wanted) {
      if (special) {
        const ok =
          wanted === VARIANT_FILTER_HAS
            ? variants.some((variant) => !isDefaultVariantName(variant.name))
            : variants.length > 0 &&
              variants.every((variant) => isDefaultVariantName(variant.name));
        if (!ok) return;
      } else {
        candidates = variants.filter(
          (variant) => normalizeVariantName(variant.name) === wanted
        );
        if (candidates.length === 0) return;
      }
    }

    // Baris hanya diganti ke varian yang cocok bila yang dipilih NAMA varian tertentu.
    const overrides = Boolean(wanted) && !special;

    if (!query) {
      result.push(overrides ? withVariant(product, candidates[0]) : product);
      return;
    }

    const productMatches =
      includesText(product.name, query) ||
      includesText(product.sku, query) ||
      includesText(product.barcode, query);

    const matchedVariants = candidates.filter(
      (variant) =>
        includesText(variant.name, query) ||
        includesText(variant.sku, query) ||
        includesText(variant.barcode, query)
    );

    if (!productMatches && matchedVariants.length === 0) return;

    const display = matchedVariants[0] ?? (overrides ? candidates[0] : null);
    result.push(display ? withVariant(product, display) : product);
  });

  return result;
}

/** Potong hasil untuk halaman tertentu. */
export function paginate(items, page, limit) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * limit;

  return {
    items: items.slice(start, start + limit),
    meta: { page: safePage, limit, total, totalPages },
  };
}
