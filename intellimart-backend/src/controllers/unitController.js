const unitModel = require('../models/unitModel');
const {
  getOwnerId, parsePositiveId, resolveOwnedStore,
  sendInvalidOwner, sendInvalidStore, sendStoreNotFound,
} = require('../helpers/storeContext');

async function listUnits(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return sendInvalidOwner(res);
    const storeId = parsePositiveId(req.query.store_id);
    if (!storeId) return sendInvalidStore(res);
    if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);
    const data = await unitModel.getAllUnits(storeId);
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}

async function getUnit(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveId(req.params.id);
    if (!ownerId) return sendInvalidOwner(res);
    if (!id) return res.status(400).json({ success: false, message: 'ID satuan tidak valid.' });
    const data = await unitModel.findOwnedById(id, ownerId);
    if (!data) return res.status(404).json({ success: false, message: 'Satuan tidak ditemukan atau bukan milik toko Owner ini.' });
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}

async function addUnit(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return sendInvalidOwner(res);
    const storeId = parsePositiveId(req.body.store_id);
    if (!storeId) return sendInvalidStore(res);
    if (!(await resolveOwnedStore(ownerId, storeId))) return sendStoreNotFound(res);
    const unit_name = typeof req.body.unit_name === 'string' ? req.body.unit_name.trim() : '';
    if (!unit_name) return res.status(400).json({ success: false, message: 'Nama satuan wajib diisi.' });
    if (unit_name.length > 50) return res.status(400).json({ success: false, message: 'Nama satuan maksimal 50 karakter.' });
    if (await unitModel.findDuplicateName(unit_name, storeId)) return res.status(409).json({ success: false, code: 'UNIT_NAME_EXISTS', message: 'Nama satuan sudah digunakan di toko ini.' });
    const data = await unitModel.createUnit({ unit_name, owner_id: ownerId, store_id: storeId });
    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, code: 'UNIT_NAME_EXISTS', message: 'Nama satuan sudah digunakan di toko ini.' });
    return next(error);
  }
}

async function editUnit(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveId(req.params.id);
    if (!ownerId) return sendInvalidOwner(res);
    if (!id) return res.status(400).json({ success: false, message: 'ID satuan tidak valid.' });
    const existing = await unitModel.findOwnedById(id, ownerId);
    if (!existing) return res.status(404).json({ success: false, message: 'Satuan tidak ditemukan atau bukan milik toko Owner ini.' });
    const unit_name = typeof req.body.unit_name === 'string' ? req.body.unit_name.trim() : '';
    if (!unit_name) return res.status(400).json({ success: false, message: 'Nama satuan wajib diisi.' });
    if (unit_name.length > 50) return res.status(400).json({ success: false, message: 'Nama satuan maksimal 50 karakter.' });
    let is_active = req.body.is_active ?? existing.is_active;
    if (![0, 1, true, false, '0', '1'].includes(is_active)) return res.status(400).json({ success: false, message: 'is_active harus bernilai 0 atau 1.' });
    is_active = [1, true, '1'].includes(is_active) ? 1 : 0;
    if (await unitModel.findDuplicateName(unit_name, existing.store_id, id)) return res.status(409).json({ success: false, code: 'UNIT_NAME_EXISTS', message: 'Nama satuan sudah digunakan di toko ini.' });
    if (!is_active) {
      const pool = require('../config/db');
      const [[products]] = await pool.query('SELECT COUNT(*) AS total FROM tm_product WHERE unit_id = ? AND store_id = ?', [id, existing.store_id]);
      const [[conversions]] = await pool.query(
        `SELECT COUNT(*) AS total FROM tm_unit_conversion uc
         LEFT JOIN ms_product_variant v ON v.id = uc.variant_id
         LEFT JOIN tm_product p ON p.id = COALESCE(v.product_id, uc.product_id)
         WHERE uc.unit_id = ? AND p.store_id = ? AND uc.is_active = 1`,
        [id, existing.store_id]
      );
      if (Number(products.total || 0) || Number(conversions.total || 0)) return res.status(409).json({ success: false, code: 'UNIT_IN_USE', message: 'Satuan tidak dapat dinonaktifkan karena masih digunakan produk atau konversi satuan aktif.' });
    }
    const data = await unitModel.updateUnit(id, existing.store_id, { unit_name, is_active });
    return res.json({ success: true, data });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, code: 'UNIT_NAME_EXISTS', message: 'Nama satuan sudah digunakan di toko ini.' });
    return next(error);
  }
}

async function removeUnit(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    const id = parsePositiveId(req.params.id);
    if (!ownerId) return sendInvalidOwner(res);
    if (!id) return res.status(400).json({ success: false, message: 'ID satuan tidak valid.' });
    const existing = await unitModel.findOwnedById(id, ownerId);
    if (!existing) return res.status(404).json({ success: false, message: 'Satuan tidak ditemukan atau bukan milik toko Owner ini.' });
    const result = await unitModel.delete(id, existing.store_id);
    if (!result.unit) return res.status(404).json({ success: false, message: 'Satuan tidak ditemukan.' });
    if (result.productCount || result.conversionCount) return res.status(409).json({ success: false, code: 'UNIT_IN_USE', message: 'Satuan tidak dapat dinonaktifkan karena masih digunakan produk atau konversi satuan aktif.', data: { product_count: result.productCount, conversion_count: result.conversionCount } });
    return res.json({ success: true, message: 'Satuan dinonaktifkan. Data historis tetap dipertahankan.', data: result.unit });
  } catch (error) { return next(error); }
}

module.exports = { listUnits, getUnit, addUnit, editUnit, removeUnit };
