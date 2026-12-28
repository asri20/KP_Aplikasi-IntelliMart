// Pakai instance axios bawaan project (baseURL + token login)
import api from '../../../core/config/axios';

// Sesuai routes/supplierRoutes.js (tabel tm_supplier)
export interface Supplier {
  id: number;
  supplier_name: string;
  contact_person?: string | null;
  phone?: string | null;
  address?: string | null;
}

export interface SupplierInput {
  supplier_name: string;
  contact_person: string;
  phone: string;
  address: string;
}

// Backend boleh mengembalikan array langsung atau { data: [...] }
const unwrap = <T,>(res: { data: any }): T => (res.data?.data ?? res.data) as T;

export const fetchSuppliers = async (): Promise<Supplier[]> =>
  unwrap<Supplier[]>(await api.get('/suppliers'));

export const createSupplier = async (payload: SupplierInput): Promise<Supplier> =>
  unwrap<Supplier>(await api.post('/suppliers', payload));

export const updateSupplier = async (id: number, payload: SupplierInput): Promise<Supplier> =>
  unwrap<Supplier>(await api.put(`/suppliers/${id}`, payload));

// Soft delete di backend (is_active = 0), riwayat PO tetap utuh
export const deleteSupplier = async (id: number): Promise<void> => {
  await api.delete(`/suppliers/${id}`);
};

export const getErrorMessage = (err: any): string =>
  err?.response?.data?.error ||
  err?.response?.data?.message ||
  err?.message ||
  'Terjadi kesalahan tidak dikenal';