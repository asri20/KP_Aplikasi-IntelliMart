// Pakai instance axios bawaan project (baseURL + token login)
import api from '../../../core/config/axios';

export interface SupplierScore {
  rank: number;
  supplier_id: number;
  supplier_name: string;
  avg_price: number;
  last_price: number;
  fulfillment_rate: number | null;
  po_count: number;
  score: number;
  breakdown: {
    price: number;
    fulfillment: number;
    experience: number;
  };
}

export interface MethodResult {
  forecast: number;
  mae: number;
  rmse: number;
  window?: number;
  alpha?: number;
}

export interface PurchaseNeedItem {
  variant_id: number;
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  stock: number;
  history: number[];
  periods_used: number;
  coverage_periods: number;
  status: 'ok' | 'insufficient_data';
  best_method: 'WMA' | 'SES' | null;
  methods: { wma: MethodResult; ses: MethodResult } | null;
  forecast_per_period: number;
  safety_stock: number;
  suggested_qty: number;
  recommended_supplier: SupplierScore | null;
  suppliers: SupplierScore[];
}

export interface PurchaseNeedsResponse {
  meta: {
    store_id: number;
    period_unit: string;
    periods: number;
    coverage_periods: number;
    last_period: string;
    generated_at: string;
  };
  items: PurchaseNeedItem[];
}

export const fetchPurchaseNeeds = async (
  storeId: number,
  periods: number,
  coverage: number
): Promise<PurchaseNeedsResponse> => {
  const res = await api.get('/forecast/purchase-needs', {
    params: { store_id: storeId, periods, coverage },
  });
  return res.data as PurchaseNeedsResponse;
};

export const getErrorMessage = (err: any): string => {
  const data = err?.response?.data;
  const base = data?.error || data?.message || err?.message || 'Terjadi kesalahan tidak dikenal';
  return data?.detail ? `${base} (${data.detail})` : base;
};