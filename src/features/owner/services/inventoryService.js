import { axiosClient } from '@shared/lib/api/axiosClient';

/**
 * Endpoint inventaris.
 *
 * axiosClient diasumsikan sudah menggunakan baseURL yang
 * mengarah ke /api, sehingga tidak perlu menambahkan /api lagi.
 */
const INVENTORY_ENDPOINTS = {
  VARIANTS: '/variants',
  STOCKS: '/stocks',
  MOVEMENTS: '/stock-movements',
  WAREHOUSE_STOCKS: '/inventory',
};

/**
 * Mengambil data dari berbagai bentuk response backend.
 *
 * Mendukung:
 * { success: true, data: [...] }
 * { data: [...] }
 * [...]
 */
const extractData = (response) => {
  const payload = response?.data;

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  if (Array.isArray(payload?.data?.data)) {
    return payload.data.data;
  }

  return [];
};

/**
 * Memastikan store_id valid.
 */
const validateStoreId = (storeId) => {
  if (
    storeId === undefined ||
    storeId === null ||
    String(storeId).trim() === ''
  ) {
    throw new Error('store_id wajib diisi.');
  }

  const parsedId = Number(storeId);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    throw new Error('store_id harus berupa bilangan bulat positif.');
  }

  return parsedId;
};

/**
 * Memastikan variant_id valid.
 */
const validateVariantId = (variantId) => {
  if (
    variantId === undefined ||
    variantId === null ||
    String(variantId).trim() === ''
  ) {
    throw new Error('variant_id wajib diisi.');
  }

  const parsedId = Number(variantId);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    throw new Error('variant_id harus berupa bilangan bulat positif.');
  }

  return parsedId;
};

/**
 * Mengambil daftar varian produk.
 *
 * GET /api/variants
 *
 * @param {Object} params
 * @param {number|string} params.store_id
 * @param {number|string} params.product_id
 */

export const getInventoryVariants = async (params = {}) => {
  try {
    const storeId = validateStoreId(params.store_id);

    const response = await axiosClient.get(
      INVENTORY_ENDPOINTS.VARIANTS,
      {
        params: {
          ...params,
          store_id: storeId
        }
      }
    );

    return extractData(response);
  } catch (error) {
    console.error(
      'getInventoryVariants error:',
      error.response?.data || error.message
    );

    throw error;
  }
};


/**
 * Mengambil daftar stok berdasarkan toko.
 *
 * GET /api/stocks?store_id=...
 *
 * @param {Object} params
 * @param {number|string} params.store_id
 * @param {number|string} params.variant_id
 */
export const getInventoryStocks = async (params = {}) => {
  try {
    const queryParams = { ...params };

    if (queryParams.store_id !== undefined) {
      queryParams.store_id = validateStoreId(queryParams.store_id);
    }

    if (queryParams.variant_id !== undefined) {
      queryParams.variant_id = validateVariantId(
        queryParams.variant_id
      );
    }

    const response = await axiosClient.get(
      INVENTORY_ENDPOINTS.STOCKS,
      {
        params: queryParams,
      }
    );

    return extractData(response);
  } catch (error) {
    console.error(
      'getInventoryStocks error:',
      error.response?.data || error.message
    );

    throw error;
  }
};

/**
 * Mengambil riwayat pergerakan stok berdasarkan toko.
 *
 * GET /api/stock-movements?store_id=...
 *
 * @param {Object} params
 * @param {number|string} params.store_id
 * @param {number|string} params.variant_id
 * @param {string} params.movement_type
 */
export const getInventoryMovements = async (params = {}) => {
  try {
    const queryParams = { ...params };

    if (queryParams.store_id !== undefined) {
      queryParams.store_id = validateStoreId(queryParams.store_id);
    }

    if (queryParams.variant_id !== undefined) {
      queryParams.variant_id = validateVariantId(
        queryParams.variant_id
      );
    }

    const response = await axiosClient.get(
      INVENTORY_ENDPOINTS.MOVEMENTS,
      {
        params: queryParams,
      }
    );

    return extractData(response);
  } catch (error) {
    console.error(
      'getInventoryMovements error:',
      error.response?.data || error.message
    );

    throw error;
  }
};

/**
 * Membuat pergerakan stok.
 *
 * POST /api/stock-movements
 *
 * Catatan:
 * - Stok tidak boleh diubah langsung melalui /api/stocks.
 * - Perubahan stok harus dicatat melalui stock movement.
 * - created_by dikirim mengikuti pemanggilan dari InventoryPage.
 *
 * @param {Object} payload
 * @param {number|string} payload.store_id
 * @param {number|string} payload.variant_id
 * @param {'IN'|'OUT'|'ADJUSTMENT_IN'|'ADJUSTMENT_OUT'} payload.movement_type
 * @param {number} payload.qty
 * @param {string} [payload.reference_type]
 * @param {number|string} [payload.reference_id]
 * @param {string} [payload.note]
 * @param {number|string} [payload.created_by]
 */
export const createInventoryMovement = async (payload = {}) => {
  try {
    const storeId = validateStoreId(payload.store_id);
    const variantId = validateVariantId(payload.variant_id);

    const qty = Number(payload.qty);

    if (!Number.isInteger(qty) || qty <= 0) {
      throw new Error(
        'qty harus berupa bilangan bulat positif.'
      );
    }

    const allowedMovementTypes = [
      'IN',
      'OUT',
      'ADJUSTMENT_IN',
      'ADJUSTMENT_OUT',
    ];

    const movementType = String(
      payload.movement_type || ''
    ).toUpperCase();

    if (!allowedMovementTypes.includes(movementType)) {
      throw new Error(
        'movement_type tidak valid. Gunakan IN, OUT, ADJUSTMENT_IN, atau ADJUSTMENT_OUT.'
      );
    }

    const requestBody = {
      store_id: storeId,
      variant_id: variantId,
      movement_type: movementType,
      qty,
      reference_type: payload.reference_type || null,
      reference_id: payload.reference_id ?? null,
      note: payload.note || '',
    };

    // Gudang tujuan/asal. Bila kosong, backend memakai gudang utama toko.
    if (
      payload.warehouse_id !== undefined &&
      payload.warehouse_id !== null &&
      payload.warehouse_id !== ''
    ) {
      requestBody.warehouse_id = Number(payload.warehouse_id);
    }

    if (
      payload.created_by !== undefined &&
      payload.created_by !== null
    ) {
      requestBody.created_by = Number(payload.created_by);
    }

    const response = await axiosClient.post(
      INVENTORY_ENDPOINTS.MOVEMENTS,
      requestBody
    );

    return response?.data?.data ?? response?.data;
  } catch (error) {
    console.error(
      'createInventoryMovement error:',
      error.response?.data || error.message
    );

    throw error;
  }
};

/**
 * Mengambil satu data stok untuk kombinasi toko dan varian.
 *
 * GET /api/stocks/:store_id/:variant_id
 */
export const getInventoryStockDetail = async (
  storeId,
  variantId
) => {
  try {
    const validStoreId = validateStoreId(storeId);
    const validVariantId = validateVariantId(variantId);

    const response = await axiosClient.get(
      `${INVENTORY_ENDPOINTS.STOCKS}/${validStoreId}/${validVariantId}`
    );

    return response?.data?.data ?? response?.data;
  } catch (error) {
    console.error(
      'getInventoryStockDetail error:',
      error.response?.data || error.message
    );

    throw error;
  }
};

/**
 * Membuat pengaturan stok dan harga untuk toko.
 *
 * POST /api/stocks
 *
 * Penting:
 * Endpoint ini hanya membuat baris pengaturan stok/harga.
 * Jumlah stok awal tetap harus dicatat melalui movement IN.
 */
export const createInventoryStock = async (payload = {}) => {
  try {
    const storeId = validateStoreId(payload.store_id);
    const variantId = validateVariantId(payload.variant_id);
    const basePrice = Number(payload.base_price);

    if (!Number.isFinite(basePrice) || basePrice < 0) {
      throw new Error(
        'base_price wajib berupa angka dan tidak boleh negatif.'
      );
    }

    const requestBody = {
      store_id: storeId,
      variant_id: variantId,
      base_price: basePrice,
    };

    if (payload.price_code_id !== undefined) {
      requestBody.price_code_id = payload.price_code_id;
    }

    if (payload.discount_store !== undefined) {
      requestBody.discount_store = payload.discount_store;
    }

    if (payload.min_stock !== undefined) {
      requestBody.min_stock = payload.min_stock;
    }

    const response = await axiosClient.post(
      INVENTORY_ENDPOINTS.STOCKS,
      requestBody
    );

    return response?.data?.data ?? response?.data;
  } catch (error) {
    console.error(
      'createInventoryStock error:',
      error.response?.data || error.message
    );

    throw error;
  }
};

/**
 * Stok per varian per gudang untuk satu toko.
 *
 * GET /api/inventory?store_id=1[&warehouse_id=2]
 */
export const getWarehouseInventory = async (params = {}) => {
  try {
    const queryParams = {
      store_id: validateStoreId(params.store_id),
    };

    if (params.warehouse_id) {
      queryParams.warehouse_id = Number(params.warehouse_id);
    }

    const response = await axiosClient.get(
      INVENTORY_ENDPOINTS.WAREHOUSE_STOCKS,
      { params: queryParams }
    );

    return extractData(response);
  } catch (error) {
    console.error(
      'getWarehouseInventory error:',
      error.response?.data || error.message
    );

    throw error;
  }
};

export default {
  getWarehouseInventory,
  getInventoryVariants,
  getInventoryStocks,
  getInventoryMovements,
  createInventoryMovement,
  getInventoryStockDetail,
  createInventoryStock,
};