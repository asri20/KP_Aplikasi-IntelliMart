import { axiosClient } from '@shared/lib/api/axiosClient';
import { ENDPOINTS } from '@shared/lib/api/endpoints';

/**
 * Master data (kategori, merek, satuan) bersifat PER TOKO.
 * Semua fungsi wajib menerima storeId.
 */
const MASTER = Object.freeze({
  categories: {
    url: ENDPOINTS.CATEGORY.LIST,
    nameKey: 'category_name',
    label: 'Kategori',
  },
  brands: {
    url: ENDPOINTS.BRAND.LIST,
    nameKey: 'brand_name',
    label: 'Merek',
  },
  units: {
    url: ENDPOINTS.UNIT.LIST,
    nameKey: 'unit_name',
    label: 'Satuan',
  },
});

export const MASTER_LABELS = Object.freeze({
  categories: MASTER.categories.label,
  brands: MASTER.brands.label,
  units: MASTER.units.label,
});

const assertStore = (storeId) => {
  if (!storeId) throw new Error('store_id wajib diisi.');
};

/** Ambil opsi {id, name} AKTIF milik satu toko. */
export async function getMasterOptions(type, storeId) {
  assertStore(storeId);
  const cfg = MASTER[type];

  const { data } = await axiosClient.get(cfg.url, {
    params: { store_id: Number(storeId) },
  });

  const rows = Array.isArray(data?.data) ? data.data : [];

  return rows
    .filter((row) => Number(row.is_active ?? 1) === 1)
    .map((row) => ({ id: row.id, name: row[cfg.nameKey] ?? row.name }));
}

/** Buat master data baru di toko tertentu. Mengembalikan {id, name}. */
export async function createMasterItem({ type, storeId, name }) {
  assertStore(storeId);
  const cfg = MASTER[type];

  const { data } = await axiosClient.post(cfg.url, {
    store_id: Number(storeId),
    [cfg.nameKey]: String(name ?? '').trim(),
  });

  const row = data?.data ?? {};
  return { id: row.id, name: row[cfg.nameKey] ?? String(name).trim() };
}