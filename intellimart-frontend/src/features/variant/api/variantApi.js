import api from '../../../core/config/axios';

// Helper penanganan array response
const parseArrayResponse = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

// GET /variants?store_id=x
export const getVariants = async (storeId = 1) => {
  const response = await api.get(`/variants?store_id=${storeId}`);
  return parseArrayResponse(response.data);
};

// GET /variants/products?store_id=x  (produk induk untuk dropdown)
export const getMasterProducts = async (storeId = 1) => {
  const response = await api.get(`/variants/products?store_id=${storeId}`);
  return parseArrayResponse(response.data);
};

// POST /variants
export const createVariant = async (data) => {
  const response = await api.post('/variants', data);
  return response.data;
};

// PUT /variants/:id
export const updateVariant = async (id, data) => {
  const response = await api.put(`/variants/${id}`, data);
  return response.data;
};

// DELETE /variants/:id
export const deleteVariant = async (id) => {
  const response = await api.delete(`/variants/${id}`);
  return response.data;
};