import api from '../../../core/config/axios';

// Helper penanganan array response
const parseArrayResponse = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

// GET /suppliers
export const getSuppliers = async () => {
  const response = await api.get('/suppliers');
  return parseArrayResponse(response.data);
};

// POST /suppliers
export const createSupplier = async (data) => {
  const response = await api.post('/suppliers', data);
  return response.data;
};

// PUT /suppliers/:id
export const updateSupplier = async (id, data) => {
  const response = await api.put(`/suppliers/${id}`, data);
  return response.data;
};

// DELETE /suppliers/:id
export const deleteSupplier = async (id) => {
  const response = await api.delete(`/suppliers/${id}`);
  return response.data;
};