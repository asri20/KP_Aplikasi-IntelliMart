const categoryModel = require('../models/categoryModel');
const {
  getOwnerId, parsePositiveId, resolveOwnedStore,
  sendInvalidOwner, sendInvalidStore, sendStoreNotFound,
} = require('../helpers/storeContext');

async function listCategories(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return sendInvalidOwner(res);
    const storeId = parsePositiveId(req.query.store_id);
    if (!storeId) return sendInvalidStore(res);
    if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);
    const data = await categoryModel.getAllCategories(storeId);
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}

async function getCategory(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveId(req.params.id);
    if (!ownerId) return sendInvalidOwner(res);
    if (!id) return res.status(400).json({ success: false, message: 'ID kategori tidak valid.' });
    const data = await categoryModel.findOwnedById(id, ownerId);
    if (!data) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan atau bukan milik toko Owner ini.' });
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}

async function addCategory(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return sendInvalidOwner(res);
    const storeId = parsePositiveId(req.body.store_id);
    if (!storeId) return sendInvalidStore(res);
    if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);

    const category_name = typeof req.body.category_name === 'string' ? req.body.category_name.trim() : '';
    if (!category_name) return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi.' });
    if (category_name.length > 100) return res.status(400).json({ success: false, message: 'Nama kategori maksimal 100 karakter.' });

    const duplicate = await categoryModel.findDuplicateName(category_name, storeId);
    if (duplicate) return res.status(409).json({ success: false, code: 'CATEGORY_NAME_EXISTS', message: 'Nama kategori sudah digunakan di toko ini.' });

    const parentId = req.body.parent_id == null ? null : parsePositiveId(req.body.parent_id);
    if (req.body.parent_id != null) {
      if (!parentId || !(await categoryModel.findByStoreId(parentId, storeId, { activeOnly: true }))) {
        return res.status(400).json({ success: false, message: 'Kategori induk tidak valid atau bukan milik toko ini.' });
      }
    }

    const data = await categoryModel.createCategory({ category_name, parent_id: parentId, owner_id: ownerId, store_id: storeId });
    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, code: 'CATEGORY_NAME_EXISTS', message: 'Nama kategori sudah digunakan di toko ini.' });
    return next(error);
  }
}

async function editCategory(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveId(req.params.id);
    if (!ownerId) return sendInvalidOwner(res);
    if (!id) return res.status(400).json({ success: false, message: 'ID kategori tidak valid.' });

    const existing = await categoryModel.findOwnedById(id, ownerId);
    if (!existing) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan atau bukan milik toko Owner ini.' });

    const category_name = typeof req.body.category_name === 'string' ? req.body.category_name.trim() : '';
    if (!category_name) return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi.' });
    if (category_name.length > 100) return res.status(400).json({ success: false, message: 'Nama kategori maksimal 100 karakter.' });

    let is_active = req.body.is_active ?? existing.is_active;
    if (![0, 1, true, false, '0', '1'].includes(is_active)) return res.status(400).json({ success: false, message: 'is_active harus bernilai 0 atau 1.' });
    is_active = [1, true, '1'].includes(is_active) ? 1 : 0;

    const duplicate = await categoryModel.findDuplicateName(category_name, existing.store_id, id);
    if (duplicate) return res.status(409).json({ success: false, code: 'CATEGORY_NAME_EXISTS', message: 'Nama kategori sudah digunakan di toko ini.' });

    const parentId = req.body.parent_id == null ? null : parsePositiveId(req.body.parent_id);
    if (req.body.parent_id != null) {
      if (!parentId || parentId === id || !(await categoryModel.findByStoreId(parentId, existing.store_id, { activeOnly: true }))) {
        return res.status(400).json({ success: false, message: 'Kategori induk tidak valid, nonaktif, atau bukan milik toko ini.' });
      }
      if (await categoryModel.wouldCreateCycle(id, parentId, existing.store_id)) {
        return res.status(400).json({ success: false, code: 'CATEGORY_CYCLE', message: 'Kategori induk akan membentuk siklus hierarki.' });
      }
    }

    if (!is_active) {
      const children = await categoryModel.getAllCategories(existing.store_id);
      const activeChildren = children.filter((item) => Number(item.parent_id) === id && Number(item.is_active) === 1).length;
      // Produk aktif diperiksa langsung di database agar kategori aktif tidak diputus dari katalog aktif.
      const pool = require('../config/db');
      const [[usage]] = await pool.query('SELECT COUNT(*) AS total FROM tm_product WHERE category_id = ? AND store_id = ? AND is_active = 1', [id, existing.store_id]);
      if (Number(usage.total || 0) > 0 || activeChildren > 0) {
        return res.status(409).json({ success: false, code: 'CATEGORY_IN_USE', message: 'Kategori tidak dapat dinonaktifkan karena masih digunakan produk aktif atau memiliki subkategori aktif.' });
      }
    }

    const data = await categoryModel.updateCategory(id, existing.store_id, { category_name, parent_id: parentId, is_active });
    return res.json({ success: true, data });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, code: 'CATEGORY_NAME_EXISTS', message: 'Nama kategori sudah digunakan di toko ini.' });
    return next(error);
  }
}

async function removeCategory(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveId(req.params.id);
    if (!ownerId) return sendInvalidOwner(res);
    if (!id) return res.status(400).json({ success: false, message: 'ID kategori tidak valid.' });
    const existing = await categoryModel.findOwnedById(id, ownerId);
    if (!existing) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan atau bukan milik toko Owner ini.' });
    const result = await categoryModel.deleteCategory(id, existing.store_id);
    if (!result.category) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan.' });
    if (result.productCount || result.childCount) {
      return res.status(409).json({ success: false, code: 'CATEGORY_IN_USE', message: 'Kategori tidak dapat dihapus karena masih digunakan produk atau memiliki subkategori.', data: { category_id: id, product_count: result.productCount, child_count: result.childCount } });
    }
    return res.json({ success: true, message: 'Kategori berhasil dihapus.', data: result.category });
  } catch (error) { return next(error); }
}

module.exports = { listCategories, getCategory, addCategory, editCategory, removeCategory };
