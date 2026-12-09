
import { axiosClient } from '@shared/lib/api/axiosClient';
import { ENDPOINTS } from '@shared/lib/api/endpoints';

export async function getWarehouses(storeId) {
  const response = await axiosClient.get(
    ENDPOINTS.WAREHOUSES.BY_STORE(storeId)
  );

  return Array.isArray(response.data?.data)
    ? response.data.data
    : [];
}

export async function createWarehouse({ storeId, warehouse_name }) {
  const response = await axiosClient.post(
    ENDPOINTS.WAREHOUSES.CREATE(storeId),
    {
      warehouse_name,
    }
  );

  return response.data?.data;
}

export async function updateWarehouse({
  warehouseId,
  warehouse_name,
}) {
  const response = await axiosClient.put(
    ENDPOINTS.WAREHOUSES.UPDATE(warehouseId),
    {
      warehouse_name,
    }
  );

  return response.data;
}

export async function setDefaultWarehouse(warehouseId) {
  const response = await axiosClient.patch(
    ENDPOINTS.WAREHOUSES.SET_DEFAULT(warehouseId)
  );

  return response.data;
}

export async function setWarehouseStatus({
  warehouseId,
  is_active,
}) {
  const response = await axiosClient.patch(
    ENDPOINTS.WAREHOUSES.SET_STATUS(warehouseId),
    {
      is_active,
    }
  );

  return response.data;
}
