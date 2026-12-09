
import { axiosClient } from '@shared/lib/api/axiosClient';
import { ENDPOINTS } from '@shared/lib/api/endpoints';

const mapStore = (store) => ({
  id: store.id,
  name: store.store_name ?? '',
  location: store.location ?? '',
  phone: store.phone ?? '',
  ownerId: store.owner_id,
  managerId: store.manager_id ?? null,
  manager: store.manager_name ?? null,
  isActive: Number(store.is_active) === 1,
  totalProduk: Number(store.total_products ?? 0),
  totalTransaksi: Number(store.total_transactions ?? 0),
  totalWarehouses: Number(store.total_warehouses ?? 0),
  createdAt: store.created_at ?? null,
  updatedAt: store.updated_at ?? null,
});

export async function getStores() {
  const response = await axiosClient.get(ENDPOINTS.STORES.LIST);

  const stores = response.data?.data;

  if (!Array.isArray(stores)) {
    return [];
  }

  return stores.map(mapStore);
}

export async function createStore({ name, location, phone }) {
  const response = await axiosClient.post(ENDPOINTS.STORES.CREATE, {
    store_name: name.trim(),
    location: location?.trim() || null,
    phone: phone?.trim() || null,
  });

  return response.data?.data;
}

export async function assignManager({ storeId, managerId }) {
  const response = await axiosClient.put(
    ENDPOINTS.STORES.ASSIGN_MANAGER,
    {
      store_id: storeId,
      manager_id: managerId,
    }
  );

  return response.data;
}
