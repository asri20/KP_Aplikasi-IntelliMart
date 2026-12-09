// src/features/owner/services/variantDisplay.js
// Aturan tampilan varian yang dipakai SEMUA halaman (Produk, Detail Toko, Inventory, Terima Stok).
//
// Produk tanpa varian di database tetap punya 1 varian bernama "Default" (dibuat otomatis).
// "Default" itu detail teknis -> di layar ditampilkan sebagai "Tanpa varian", bukan sebagai varian.

export const DEFAULT_VARIANT_NAME = 'default';

/** Kunci khusus untuk dropdown filter (huruf kecil semua, aman dari normalizeVariantName). */
export const VARIANT_FILTER_HAS = '__has_variant__'; // produk yang punya varian sungguhan
export const VARIANT_FILTER_NONE = '__no_variant__'; // produk tanpa varian (hanya "Default")

export const isDefaultVariantName = (name) =>
  String(name ?? '').trim().toLowerCase() === DEFAULT_VARIANT_NAME;

export const isSpecialVariantKey = (key) =>
  key === VARIANT_FILTER_HAS || key === VARIANT_FILTER_NONE;

/** Cocokkan satu baris varian (nama varian) dengan pilihan filter. */
export function matchesVariantFilter(variantName, key) {
  if (!key) return true;
  const isDefault = isDefaultVariantName(variantName);
  if (key === VARIANT_FILTER_NONE) return isDefault;
  if (key === VARIANT_FILTER_HAS) return !isDefault;
  return String(variantName ?? '').trim().toLowerCase() === key;
}

/** Teks varian untuk label gabungan, mis. "Indomie Goreng – 85gr". Kosong bila Default. */
export const variantSuffix = (variantName, productName) => {
  if (!variantName || isDefaultVariantName(variantName)) return '';
  if (variantName === productName) return '';
  return ` – ${variantName}`;
};
