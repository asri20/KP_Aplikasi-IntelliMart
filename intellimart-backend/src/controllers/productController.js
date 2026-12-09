const ProductModel = require('../models/productModel');
const CategoryModel = require('../models/categoryModel');
const BrandModel = require('../models/brandModel');
const UnitModel = require('../models/unitModel');
const {
  getOwnerId, parsePositiveId, resolveOwnedStore,
  sendInvalidOwner, sendInvalidStore, sendStoreNotFound,
} = require('../helpers/storeContext');

// Panjang kolom DB: tm_product.product_name = VARCHAR(150), ms_product_variant.sku/barcode = VARCHAR(50)
const MAX_PRODUCT_NAME = 150;
const MAX_CODE = 50;

function normalizeActive(value, fallback = 1) {
  const candidate = value ?? fallback;
  if (![0, 1, true, false, '0', '1'].includes(candidate)) return null;
  return [1, true, '1'].includes(candidate) ? 1 : 0;
}

// Angka >= 0 (harga). undefined/'' -> default. Tidak valid -> null.
function parseMoney(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseNonNegativeInt(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

function bad(res, message, extra = {}) {
  return res.status(400).json({ success: false, message, ...extra });
}

async function validateMasterReferences({ category_id, brand_id, unit_id, storeId }) {
  if (category_id != null && category_id !== '') {
    const id = parsePositiveId(category_id);
    if (!id || !(await CategoryModel.findByStoreId(id, storeId, { activeOnly: true }))) {
      return { field: 'category_id', message: 'Kategori tidak valid, nonaktif, atau bukan milik toko yang dipilih.' };
    }
  }
  if (brand_id != null && brand_id !== '') {
    const id = parsePositiveId(brand_id);
    if (!id || !(await BrandModel.findByStoreId(id, storeId, { activeOnly: true }))) {
      return { field: 'brand_id', message: 'Brand tidak valid, nonaktif, atau bukan milik toko yang dipilih.' };
    }
  }
  if (unit_id != null && unit_id !== '') {
    const id = parsePositiveId(unit_id);
    if (!id || !(await UnitModel.findByStoreId(id, storeId, { activeOnly: true }))) {
      return { field: 'unit_id', message: 'Satuan tidak valid, nonaktif, atau bukan milik toko yang dipilih.' };
    }
  }
  return null;
}

function listMeta(req, total, extra = {}) {
  const { search, category, brand, status, sort = 'product_id', order = 'ASC' } = req.query;
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
  return {
    page,
    limit,
    total,                                   // total seluruh hasil filter (bukan hanya halaman ini)
    total_pages: Math.max(1, Math.ceil(total / limit)),
    search: search || null,
    category: category || null,
    brand: brand || null,
    status: status || 'all',
    sort,
    order: String(order).toUpperCase() === 'DESC' ? 'DESC' : 'ASC',
    ...extra,
  };
}

const ProductController = {
  // GET /api/products?store_id=13  (daftar produk SATU toko)
  getAll: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const storeId = parsePositiveId(req.query.store_id);
      if (!storeId) return sendInvalidStore(res);
      if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);

      const { search, category, brand, status, page = 1, limit = 10, sort = 'product_id', order = 'ASC' } = req.query;
      const { rows, total } = await ProductModel.findAllByStore(ownerId, storeId, search, category, brand, page, limit, sort, order, status);
      return res.json({
        success: true,
        message: 'Data produk berhasil diambil.',
        owner_id: ownerId,
        store_id: storeId,
        count: rows.length,
        ...listMeta(req, total),
        data: rows,
      });
    } catch (error) { return next(error); }
  },

  // GET /api/products/overview[?store_id=13]  (ringkasan SEMUA toko milik Owner, hanya baca)
  getOverview: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);

      let storeId = null;
      if (req.query.store_id !== undefined && req.query.store_id !== '') {
        storeId = parsePositiveId(req.query.store_id);
        if (!storeId) return sendInvalidStore(res);
        if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);
      }

      const { search, category, brand, status, page = 1, limit = 10, sort = 'product_id', order = 'ASC' } = req.query;
      const { rows, total } = await ProductModel.findOverviewByOwner(ownerId, { storeId, search, category, brand, status, page, limit, sort, order });
      return res.json({
        success: true,
        message: 'Ringkasan produk seluruh toko berhasil diambil.',
        owner_id: ownerId,
        store_id: storeId,
        count: rows.length,
        ...listMeta(req, total),
        data: rows,
      });
    } catch (error) { return next(error); }
  },

  getById: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      const id = parsePositiveId(req.params.id);
      if (!ownerId) return sendInvalidOwner(res);
      if (!id) return bad(res, 'ID produk tidak valid.');
      const data = await ProductModel.findByIdInStore(id, ownerId);
      if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan atau bukan milik toko Owner ini.' });
      return res.json({ success: true, data });
    } catch (error) { return next(error); }
  },

  // POST /api/products  body: { store_id, product_name, ..., sku?, barcode?, cost_price?, selling_price?, min_stock? }
  create: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const storeId = parsePositiveId(req.body.store_id);
      if (!storeId) return sendInvalidStore(res);
      if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);

      const product_name = typeof req.body.product_name === 'string' ? req.body.product_name.trim() : '';
      if (!product_name) return bad(res, 'Nama produk wajib diisi.');
      if (product_name.length > MAX_PRODUCT_NAME) return bad(res, `Nama produk maksimal ${MAX_PRODUCT_NAME} karakter.`);
      const is_active = normalizeActive(req.body.is_active, 1);
      if (is_active === null) return bad(res, 'is_active harus bernilai 0 atau 1.');

      // Data varian default
      const sku = typeof req.body.sku === 'string' ? req.body.sku.trim() : '';
      if (sku.length > MAX_CODE) return bad(res, `SKU maksimal ${MAX_CODE} karakter.`);
      const barcode = typeof req.body.barcode === 'string' ? req.body.barcode.trim() : '';
      if (barcode.length > MAX_CODE) return bad(res, `Barcode maksimal ${MAX_CODE} karakter.`);
      const cost_price = parseMoney(req.body.cost_price);
      if (cost_price === null) return bad(res, 'Harga beli harus berupa angka >= 0.');
      const selling_price = parseMoney(req.body.selling_price);
      if (selling_price === null) return bad(res, 'Harga jual harus berupa angka >= 0.');
      const min_stock = parseNonNegativeInt(req.body.min_stock);
      if (min_stock === null) return bad(res, 'Stok minimum harus bilangan bulat >= 0.');
      const weight = req.body.weight === undefined || req.body.weight === null || req.body.weight === '' ? null : parseMoney(req.body.weight, null);
      if (req.body.weight !== undefined && req.body.weight !== null && req.body.weight !== '' && weight === null) {
        return bad(res, 'Berat harus berupa angka >= 0.');
      }

      const referenceError = await validateMasterReferences({ ...req.body, storeId });
      if (referenceError) return bad(res, referenceError.message, { code: 'INVALID_PRODUCT_REFERENCE', field: referenceError.field });

      const data = await ProductModel.createForStore(
        {
          owner_id: ownerId,
          store_id: storeId,
          product_name,
          description: req.body.description ?? null,
          category_id: req.body.category_id || null,
          brand_id: req.body.brand_id || null,
          unit_id: req.body.unit_id || null,
          is_active,
        },
        { sku, barcode, cost_price, selling_price, min_stock, weight }
      );
      return res.status(201).json({ success: true, message: 'Produk berhasil dibuat.', data });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ success: false, code: 'DUPLICATE_SKU_OR_BARCODE', message: 'SKU atau barcode sudah dipakai produk lain di toko ini.' });
      }
      if (error.code === 'ER_NO_REFERENCED_ROW_2') return bad(res, 'Relasi produk tidak valid.');
      return next(error);
    }
  },

  // PUT /api/products/:id  (hanya data inti produk; harga/SKU diubah lewat /api/variants)
  update: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      const id = parsePositiveId(req.params.id);
      if (!ownerId) return sendInvalidOwner(res);
      if (!id) return bad(res, 'ID produk tidak valid.');

      const existing = await ProductModel.findByIdInStore(id, ownerId);
      if (!existing) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan atau bukan milik toko Owner ini.' });
      if (req.body.store_id !== undefined && Number(req.body.store_id) !== Number(existing.store_id)) {
        return bad(res, 'Produk tidak dapat dipindahkan toko melalui endpoint edit produk.');
      }

      const product_name = typeof req.body.product_name === 'string' ? req.body.product_name.trim() : '';
      if (!product_name) return bad(res, 'Nama produk wajib diisi.');
      if (product_name.length > MAX_PRODUCT_NAME) return bad(res, `Nama produk maksimal ${MAX_PRODUCT_NAME} karakter.`);
      const is_active = normalizeActive(req.body.is_active, existing.is_active);
      if (is_active === null) return bad(res, 'is_active harus bernilai 0 atau 1.');

      const values = {
        category_id: req.body.category_id !== undefined ? req.body.category_id : existing.category_id,
        brand_id: req.body.brand_id !== undefined ? req.body.brand_id : existing.brand_id,
        unit_id: req.body.unit_id !== undefined ? req.body.unit_id : existing.unit_id,
        storeId: existing.store_id,
      };
      const referenceError = await validateMasterReferences(values);
      if (referenceError) return bad(res, referenceError.message, { code: 'INVALID_PRODUCT_REFERENCE', field: referenceError.field });

      const data = await ProductModel.updateForStore(id, ownerId, existing.store_id, {
        product_name,
        description: req.body.description !== undefined ? req.body.description : existing.description,
        category_id: values.category_id || null,
        brand_id: values.brand_id || null,
        unit_id: values.unit_id || null,
        is_active,
      });
      if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan.' });
      return res.json({ success: true, message: 'Produk berhasil diperbarui.', data });
    } catch (error) { return next(error); }
  },

  // DELETE /api/products/:id  -> NONAKTIFKAN (soft delete). Histori transaksi & stok tetap aman.
  delete: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      const id = parsePositiveId(req.params.id);
      if (!ownerId) return sendInvalidOwner(res);
      if (!id) return bad(res, 'ID produk tidak valid.');
      const existing = await ProductModel.findByIdInStore(id, ownerId);
      if (!existing) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan atau bukan milik toko Owner ini.' });
      const data = await ProductModel.deactivateForStore(id, ownerId, existing.store_id);
      if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan.' });
      return res.json({ success: true, message: 'Produk berhasil dinonaktifkan.', data });
    } catch (error) { return next(error); }
  },
};

module.exports = ProductController;