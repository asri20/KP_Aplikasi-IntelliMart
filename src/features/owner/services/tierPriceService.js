import { axiosClient } from '@shared/lib/api/axiosClient';

/**
 * Harga bertingkat (grosir).
 *
 * Struktur data:
 *  - tm_price_code     : "kode harga" (nama paket tier), mis. GROSIR-INDOMIE-A
 *  - tr_tier_price     : tangga harga milik satu kode (min_qty, max_qty, unit_price)
 *  - tr_product_stock  : varian di satu toko memilih satu kode harga (price_code_id)
 */
const ENDPOINTS = {
  PRICE_CODES: '/price-codes',
  TIER_PRICES: '/tier-prices',
  STOCKS: '/stocks',
};

/** Batas atas khusus untuk tier "tanpa batas atas" (kolom max_qty wajib terisi). */
export const NO_UPPER_LIMIT = 999999;

const toNumber = (value) => (value === null || value === undefined ? 0 : Number(value));

const extractArray = (response) => {
  const payload = response?.data;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

export const mapPriceCode = (row) => ({
  id: row.id,
  code: row.code ?? '',
  description: row.description ?? '',
  isActive: Number(row.is_active) === 1,
  createdAt: row.created_at ?? null,
});

export const mapTier = (row) => ({
  id: row.id,
  priceCodeId: row.price_code_id,
  minQty: toNumber(row.min_qty),
  maxQty: toNumber(row.max_qty),
  unitPrice: toNumber(row.unit_price),
});

export const mapStockRow = (row) => ({
  storeId: row.store_id,
  storeName: row.store_name ?? '',
  variantId: row.variant_id,
  productName: row.product_name ?? 'Produk',
  variantName: row.variant_name ?? '',
  sku: row.sku ?? '',
  basePrice: toNumber(row.base_price),
  stock: toNumber(row.stock),
  discountStore: toNumber(row.discount_store),
  priceCodeId: row.price_code_id ?? null,
  priceCode: row.price_code ?? null,
});

// ---------- Kode harga ----------

export async function getPriceCodes() {
  const response = await axiosClient.get(ENDPOINTS.PRICE_CODES);
  return extractArray(response).map(mapPriceCode);
}

export async function createPriceCode({ code, description }) {
  const response = await axiosClient.post(ENDPOINTS.PRICE_CODES, {
    code: String(code ?? '').trim(),
    description: String(description ?? '').trim() || null,
  });
  return mapPriceCode(response.data?.data ?? {});
}

export async function setPriceCodeActive({ id, isActive }) {
  const action = isActive ? 'activate' : 'deactivate';
  const response = await axiosClient.patch(`${ENDPOINTS.PRICE_CODES}/${id}/${action}`);
  return mapPriceCode(response.data?.data ?? {});
}

// ---------- Tier ----------

/** Semua tier dari semua kode harga (dikelompokkan di sisi klien). */
export async function getAllTierPrices() {
  const response = await axiosClient.get(ENDPOINTS.TIER_PRICES);
  return extractArray(response).map(mapTier);
}

const tierBody = ({ minQty, maxQty, unitPrice }) => ({
  min_qty: Number(minQty),
  max_qty: Number(maxQty),
  unit_price: Number(unitPrice),
});

export async function createTierPrice({ priceCodeId, ...values }) {
  const response = await axiosClient.post(ENDPOINTS.TIER_PRICES, {
    price_code_id: Number(priceCodeId),
    ...tierBody(values),
  });
  return mapTier(response.data?.data ?? {});
}

export async function updateTierPrice({ id, ...values }) {
  const response = await axiosClient.put(`${ENDPOINTS.TIER_PRICES}/${id}`, tierBody(values));
  return mapTier(response.data?.data ?? {});
}

export async function deleteTierPrice(id) {
  const response = await axiosClient.delete(`${ENDPOINTS.TIER_PRICES}/${id}`);
  return response.data?.data ?? null;
}

// ---------- Pemakaian kode harga oleh varian ----------

/** Seluruh baris harga/stok varian di semua toko milik Owner. */
export async function getAllVariantPrices() {
  const response = await axiosClient.get(ENDPOINTS.STOCKS);
  return extractArray(response).map(mapStockRow);
}

/** Pasang (atau lepas, bila priceCodeId kosong) kode harga pada varian di satu toko. */
export async function assignPriceCode({ storeId, variantId, priceCodeId }) {
  const response = await axiosClient.put(
    `${ENDPOINTS.STOCKS}/${Number(storeId)}/${Number(variantId)}`,
    { price_code_id: priceCodeId ? Number(priceCodeId) : null }
  );
  return mapStockRow(response.data?.data ?? {});
}

// ---------- Perhitungan harga ----------

/**
 * Tangga harga lengkap untuk satu varian: qty di luar semua tier memakai harga dasar.
 * Mengembalikan baris { from, to (null = tanpa batas), price, isBase }.
 */
export function buildLadder(tiers = [], basePrice = 0) {
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  const rows = [];
  let cursor = 1;

  sorted.forEach((tier) => {
    if (tier.minQty > cursor) {
      rows.push({ from: cursor, to: tier.minQty - 1, price: basePrice, isBase: true });
    }
    rows.push({
      from: tier.minQty,
      to: tier.maxQty >= NO_UPPER_LIMIT ? null : tier.maxQty,
      price: tier.unitPrice,
      isBase: false,
    });
    cursor = tier.maxQty + 1;
  });

  const last = sorted[sorted.length - 1];
  if (!last || last.maxQty < NO_UPPER_LIMIT) {
    rows.push({ from: cursor, to: null, price: basePrice, isBase: true });
  }

  return rows;
}

/** Harga satuan untuk qty tertentu. */
export function resolveUnitPrice(tiers = [], basePrice = 0, qty = 1) {
  const quantity = Number(qty);
  const tier = tiers.find((item) => quantity >= item.minQty && quantity <= item.maxQty);
  return tier ? tier.unitPrice : basePrice;
}

export const formatQtyRange = (from, to) => {
  if (to === null || to === undefined || to >= NO_UPPER_LIMIT) return `${from}+`;
  return from === to ? `${from}` : `${from}–${to}`;
};
