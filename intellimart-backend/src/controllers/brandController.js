const BrandModel = require('../models/brandModel');
const {
  getOwnerId, parsePositiveId, resolveOwnedStore,
  sendInvalidOwner, sendInvalidStore, sendStoreNotFound,
} = require('../helpers/storeContext');

const BrandController = {
  getAll: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const storeId = parsePositiveId(req.query.store_id);
      if (!storeId) return sendInvalidStore(res);
      if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);
      const data = await BrandModel.getAllBrands(storeId);
      return res.json({ success: true, message: 'Data brand berhasil diambil', count: data.length, data });
    } catch (error) { return next(error); }
  },

  getById: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      const id = parsePositiveId(req.params.id);
      if (!ownerId) return sendInvalidOwner(res);
      if (!id) return res.status(400).json({ success: false, message: 'ID brand tidak valid.' });
      const data = await BrandModel.findOwnedById(id, ownerId);
      if (!data) return res.status(404).json({ success: false, message: 'Brand tidak ditemukan atau bukan milik toko Owner ini.' });
      return res.json({ success: true, data });
    } catch (error) { return next(error); }
  },

  create: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      if (!ownerId) return sendInvalidOwner(res);
      const storeId = parsePositiveId(req.body.store_id);
      if (!storeId) return sendInvalidStore(res);
      if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);
      const brand_name = typeof req.body.brand_name === 'string' ? req.body.brand_name.trim() : '';
      if (!brand_name) return res.status(400).json({ success: false, message: 'Nama brand wajib diisi.' });
      if (brand_name.length > 100) return res.status(400).json({ success: false, message: 'Nama brand maksimal 100 karakter.' });
      if (await BrandModel.findDuplicateName(brand_name, storeId)) return res.status(409).json({ success: false, code: 'BRAND_NAME_EXISTS', message: 'Nama brand sudah digunakan di toko ini.' });
      const data = await BrandModel.createBrand({ brand_name, owner_id: ownerId, store_id: storeId });
      return res.status(201).json({ success: true, message: 'Brand berhasil dibuat.', data });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, code: 'BRAND_NAME_EXISTS', message: 'Nama brand sudah digunakan di toko ini.' });
      return next(error);
    }
  },

  update: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      const id = parsePositiveId(req.params.id);
      if (!ownerId) return sendInvalidOwner(res);
      if (!id) return res.status(400).json({ success: false, message: 'ID brand tidak valid.' });
      const existing = await BrandModel.findOwnedById(id, ownerId);
      if (!existing) return res.status(404).json({ success: false, message: 'Brand tidak ditemukan atau bukan milik toko Owner ini.' });
      const brand_name = typeof req.body.brand_name === 'string' ? req.body.brand_name.trim() : '';
      if (!brand_name) return res.status(400).json({ success: false, message: 'Nama brand wajib diisi.' });
      if (brand_name.length > 100) return res.status(400).json({ success: false, message: 'Nama brand maksimal 100 karakter.' });
      let is_active = req.body.is_active ?? existing.is_active;
      if (![0, 1, true, false, '0', '1'].includes(is_active)) return res.status(400).json({ success: false, message: 'is_active harus bernilai 0 atau 1.' });
      is_active = [1, true, '1'].includes(is_active) ? 1 : 0;
      if (await BrandModel.findDuplicateName(brand_name, existing.store_id, id)) return res.status(409).json({ success: false, code: 'BRAND_NAME_EXISTS', message: 'Nama brand sudah digunakan di toko ini.' });
      if (!is_active) {
        const pool = require('../config/db');
        const [[usage]] = await pool.query('SELECT COUNT(*) AS total FROM tm_product WHERE brand_id = ? AND store_id = ? AND is_active = 1', [id, existing.store_id]);
        if (Number(usage.total || 0)) return res.status(409).json({ success: false, code: 'BRAND_IN_USE', message: 'Brand tidak dapat dinonaktifkan karena masih digunakan produk aktif.' });
      }
      const data = await BrandModel.updateBrand(id, existing.store_id, { brand_name, is_active });
      return res.json({ success: true, message: 'Brand berhasil diperbarui.', data });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, code: 'BRAND_NAME_EXISTS', message: 'Nama brand sudah digunakan di toko ini.' });
      return next(error);
    }
  },

  delete: async (req, res, next) => {
    try {
      const ownerId = getOwnerId(req);
      const id = parsePositiveId(req.params.id);
      if (!ownerId) return sendInvalidOwner(res);
      if (!id) return res.status(400).json({ success: false, message: 'ID brand tidak valid.' });
      const existing = await BrandModel.findOwnedById(id, ownerId);
      if (!existing) return res.status(404).json({ success: false, message: 'Brand tidak ditemukan atau bukan milik toko Owner ini.' });
      const result = await BrandModel.delete(id, existing.store_id);
      if (!result.brand) return res.status(404).json({ success: false, message: 'Brand tidak ditemukan.' });
      if (result.activeProductCount) return res.status(409).json({ success: false, code: 'BRAND_IN_USE', message: 'Brand tidak dapat dinonaktifkan karena masih digunakan produk aktif.', data: { active_product_count: result.activeProductCount } });
      return res.json({ success: true, message: 'Brand dinonaktifkan. Data historis tetap dipertahankan.', data: result.brand });
    } catch (error) { return next(error); }
  },
};

module.exports = BrandController;
