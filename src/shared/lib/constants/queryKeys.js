/**
 * React Query Keys
 * Centralized query keys untuk cache management
 */

export const QUERY_KEYS = Object.freeze({
  // Landing
  FEATURES: ['features'],
  PRICING: ['pricing'],
  
  // Auth (placeholder untuk iterasi 2)
  AUTH_USER: ['auth', 'user'],

   // Owner
  STORES: ['stores'],
  TEAM: ['team'],
  PRODUCTS: ['products'],
  
  // Tenant (placeholder untuk iterasi 3)
  TENANT: ['tenant'],
  TENANT_LIST: ['tenant', 'list'],
  
  // Dashboard (placeholder untuk iterasi 3)
  DASHBOARD_STATS: ['dashboard', 'stats'],
});

/**
 * Query key berbasis toko (store_id) agar cache satu toko
 * tidak pernah dipakai oleh toko lain.
 */
export const productKeys = Object.freeze({
  all: ['products'],
  store: (storeId, filters = {}) => ['products', 'store', String(storeId), filters],
  overview: (filters = {}) => ['products', 'overview', filters],
  variants: (storeId, productId) => [
    'products',
    'variants',
    String(storeId),
    String(productId),
  ],
});

export const masterKeys = Object.freeze({
  list: (storeId, type) => ['master', String(storeId), type],
});