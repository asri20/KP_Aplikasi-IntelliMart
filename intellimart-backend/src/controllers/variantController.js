const VariantModel = require('../models/variantModel');
const ProductModel = require('../models/productModel');
const {
  getOwnerId, parsePositiveId, resolveOwnedStore,
  sendInvalidOwner, sendInvalidStore, sendStoreNotFound,
} = require('../helpers/storeContext');

const MAX_NAME = 100;
const MAX_CODE = 50;

const fail = (res, status, message, extra = {}) =>
  res.status(status).json({ success: false, message, ...extra });

function parseMoney(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseNonNegativeInt(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

function normalizeActive(value, fallback) {
  const candidate = value ?? fallback;
  if (![0, 1, true, false, '0', '1'].includes(candidate)) return null;
  return [1, true, '1'].includes(candidate) ? 1 : 0;
}

// Pastikan varian ada dan produknya milik Owner (via toko). Mengembalikan { variant } atau { error }.
async function loadOwnedVariant(ownerId, id) {
  const variant = await VariantModel.findById(id);
  if (!variant || Number(variant.product_owner_id) !== Number(ownerId) || !variant.product_store_id) {
    return { error: { status: 404, message: 'Varian tidak ditemukan atau bukan milik toko Owner ini.' } };
  }
  const store = await resolveOwnedStore(ownerId, variant.product_store_id);
  if (!store) return { error: { status: 404, message: 'Varian tidak ditemukan atau bukan milik toko Owner ini.' } };
  return { variant };
}

// Validasi + normalisasi field varian. existing = nilai lama (untuk update parsial).
function readVariantFields(body, existing = {}) {
  const variant_name = body.variant_name !== undefined
    ? (typeof body.variant_name === 'string' ? body.variant_name.trim() : '')
    : (existing.variant_name ?? '');
  if (!variant_name) return { error: 'Nama varian wajib diisi.' };
  if (variant_name.length > MAX_NAME) return { error: `Nama varian maksimal ${MAX_NAME} karakter.` };

  const sku = body.sku !== undefined
    ? (typeof body.sku === 'string' ? body.sku.trim() : '')
    : (existing.sku ?? '');
  if (!sku) return { error: 'SKU wajib diisi.' };
  if (sku.length > MAX_CODE) return { error: `SKU maksimal ${MAX_CODE} karakter.` };

  const barcodeRaw = body.barcode !== undefined ? body.barcode : existing.barcode;
  const barcode = typeof barcodeRaw === 'string' ? barcodeRaw.trim() : '';
  if (barcode.length > MAX_CODE) return { error: `Barcode maksimal ${MAX_CODE} karakter.` };

  const cost_price = parseMoney(body.cost_price, existing.cost_price ?? 0);
  if (cost_price === null) return { error: 'Harga beli harus berupa angka >= 0.' };
  const selling_price = parseMoney(body.selling_price, existing.selling_price ?? 0);
  if (selling_price === null) return { error: 'Harga jual harus berupa angka >= 0.' };
  const weight = parseMoney(body.weight, existing.weight ?? null);
  if (weight === null && body.weight !== undefined && body.weight !== null && body.weight !== '') {
    return { error: 'Berat harus berupa angka >= 0.' };
  }
  const min_stock = parseNonNegativeInt(body.min_stock, undefined);
  if (min_stock === null) return { error: 'Stok minimum harus bilangan bulat >= 0.' };

  return { values: { variant_name, sku, barcode: barcode || null, cost_price, selling_price, weight, min_stock } };
}

const VariantController = {
  // GET /api/variants?store_id=13[&product_id=5]
  getAll: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const storeId = parsePositiveId(req.query.store_id);
      if (!storeId) return sendInvalidStore(res);
      const store = await resolveOwnedStore(ownerId, storeId);
      if (!store) return sendStoreNotFound(res);

      let productId;
      if (req.query.product_id !== undefined && req.query.product_id !== '') {
        productId = parsePositiveId(req.query.product_id);
        if (!productId) return fail(res, 400, 'product_id tidak valid.');
        const product = await ProductModel.findByIdAndStore(productId, ownerId, storeId);
        if (!product) return fail(res, 404, 'Produk tidak ditemukan di toko yang dipilih.');
      }

      const variants = await VariantModel.findAll(productId, storeId, ownerId);
      return res.json({
        success: true,
        message: 'Data varian toko berhasil diambil.',
        store_id: storeId,
        store_name: store.store_name,
        count: variants.length,
        data: variants,
      });
    } catch (error) { return next(error); }
  },

  // GET /api/variants/:id
  getById: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const id = parsePositiveId(req.params.id);
      if (!id) return fail(res, 400, 'ID varian tidak valid.');
      const { variant, error } = await loadOwnedVariant(ownerId, id);
      if (error) return fail(res, error.status, error.message);
      return res.json({ success: true, message: 'Data varian berhasil diambil.', data: variant });
    } catch (err) { return next(err); }
  },

  // POST /api/variants  body: { product_id, variant_name, sku, barcode?, cost_price?, selling_price?, weight?, min_stock? }
  // store_id TIDAK diambil dari body; selalu mengikuti toko produk.
  create: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const productId = parsePositiveId(req.body.product_id);
      if (!productId) return fail(res, 400, 'product_id wajib berupa ID produk yang valid.');

      const product = await ProductModel.findByIdInStore(productId, ownerId);
      if (!product) return fail(res, 404, 'Produk tidak ditemukan atau bukan milik toko Owner ini.');
      if (req.body.store_id !== undefined && Number(req.body.store_id) !== Number(product.store_id)) {
        return fail(res, 400, 'store_id varian harus sama dengan toko produk.');
      }

      const parsed = readVariantFields(req.body);
      if (parsed.error) return fail(res, 400, parsed.error);
      const is_active = normalizeActive(req.body.is_active, 1);
      if (is_active === null) return fail(res, 400, 'is_active harus bernilai 0 atau 1.');

      if (await VariantModel.nameExistsInProduct(productId, parsed.values.variant_name)) {
        return fail(res, 409, `Produk ini sudah memiliki varian bernama "${parsed.values.variant_name}".`, { code: 'DUPLICATE_VARIANT_NAME' });
      }

      const data = await VariantModel.create({
        product_id: productId,
        store_id: product.store_id,
        ...parsed.values,
        is_active,
      });
      return res.status(201).json({ success: true, message: 'Varian berhasil dibuat.', data });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return fail(res, 409, 'SKU atau barcode sudah dipakai varian lain di toko ini.', { code: 'DUPLICATE_SKU_OR_BARCODE' });
      }
      return next(error);
    }
  },

  // PUT /api/variants/:id  (update parsial: field yang tidak dikirim tetap)
  update: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const id = parsePositiveId(req.params.id);
      if (!id) return fail(res, 400, 'ID varian tidak valid.');

      const { variant, error } = await loadOwnedVariant(ownerId, id);
      if (error) return fail(res, error.status, error.message);

      if (req.body.store_id !== undefined && Number(req.body.store_id) !== Number(variant.product_store_id)) {
        return fail(res, 400, 'Varian tidak dapat dipindahkan ke toko lain.');
      }

      const parsed = readVariantFields(req.body, variant);
      if (parsed.error) return fail(res, 400, parsed.error);
      const is_active = normalizeActive(req.body.is_active, variant.is_active);
      if (is_active === null) return fail(res, 400, 'is_active harus bernilai 0 atau 1.');

      if (await VariantModel.nameExistsInProduct(variant.product_id, parsed.values.variant_name, id)) {
        return fail(res, 409, `Produk ini sudah memiliki varian bernama "${parsed.values.variant_name}".`, { code: 'DUPLICATE_VARIANT_NAME' });
      }

      // Dokumen: produk aktif minimal punya 1 varian aktif.
      if (is_active === 0 && Number(variant.is_active) === 1 && Number(variant.product_is_active) === 1) {
        const activeCount = await VariantModel.countActiveByProduct(variant.product_id);
        if (activeCount <= 1) {
          return fail(res, 409, 'Varian terakhir yang aktif tidak dapat dinonaktifkan. Nonaktifkan produknya jika ingin menghentikan penjualan.', { code: 'LAST_ACTIVE_VARIANT' });
        }
      }

      const data = await VariantModel.update(id, variant.product_store_id, { ...parsed.values, is_active });
      return res.json({ success: true, message: 'Varian berhasil diperbarui.', data });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        return fail(res, 409, 'SKU atau barcode sudah dipakai varian lain di toko ini.', { code: 'DUPLICATE_SKU_OR_BARCODE' });
      }
      return next(err);
    }
  },

  // PATCH /api/variants/:id/status  body: { is_active: 0|1 }
  // Nonaktif/aktif saja. Riwayat pergerakan stok & stok TIDAK pernah disentuh.
  setStatus: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const id = parsePositiveId(req.params.id);
      if (!id) return fail(res, 400, 'ID varian tidak valid.');
      const next_active = normalizeActive(req.body.is_active, undefined);
      if (next_active === null || req.body.is_active === undefined) {
        return fail(res, 400, 'is_active wajib bernilai 0 atau 1.');
      }

      const { variant, error } = await loadOwnedVariant(ownerId, id);
      if (error) return fail(res, error.status, error.message);

      if (next_active === Number(variant.is_active)) {
        return res.json({ success: true, message: 'Status varian tidak berubah.', data: variant });
      }

      if (next_active === 0 && Number(variant.product_is_active) === 1) {
        const activeCount = await VariantModel.countActiveByProduct(variant.product_id);
        if (activeCount <= 1) {
          return fail(res, 409, 'Varian terakhir yang aktif tidak dapat dinonaktifkan. Nonaktifkan produknya jika ingin menghentikan penjualan.', { code: 'LAST_ACTIVE_VARIANT' });
        }
      }
      if (next_active === 1 && Number(variant.product_is_active) !== 1) {
        return fail(res, 409, 'Produk sedang nonaktif. Aktifkan produknya terlebih dahulu.', { code: 'PRODUCT_INACTIVE' });
      }

      const data = await VariantModel.setActive(id, next_active === 1);
      return res.json({
        success: true,
        message: next_active === 1 ? 'Varian berhasil diaktifkan.' : 'Varian berhasil dinonaktifkan.',
        data,
      });
    } catch (err) { return next(err); }
  },

  // DELETE /api/variants/:id -> NONAKTIFKAN varian (hapus fisik akan menghapus stok & riwayat via FK CASCADE)
  delete: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const id = parsePositiveId(req.params.id);
      if (!id) return fail(res, 400, 'ID varian tidak valid.');

      const { variant, error } = await loadOwnedVariant(ownerId, id);
      if (error) return fail(res, error.status, error.message);

      if (Number(variant.is_active) === 1 && Number(variant.product_is_active) === 1) {
        const activeCount = await VariantModel.countActiveByProduct(variant.product_id);
        if (activeCount <= 1) {
          return fail(res, 409, 'Varian terakhir yang aktif tidak dapat dinonaktifkan. Nonaktifkan produknya jika ingin menghentikan penjualan.', { code: 'LAST_ACTIVE_VARIANT' });
        }
      }

      const data = await VariantModel.setActive(id, false);
      return res.json({ success: true, message: 'Varian berhasil dinonaktifkan.', data });
    } catch (err) { return next(err); }
  },
};

module.exports = VariantController;