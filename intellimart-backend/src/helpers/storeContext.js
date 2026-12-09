const StoreModel = require('../models/storeModel');

function parsePositiveId(value) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function getOwnerId(req) {
  return parsePositiveId(req.user?.id);
}

async function resolveOwnedStore(ownerId, storeId) {
  if (!ownerId || !storeId) return null;
  return StoreModel.findOwnedActiveStore(storeId, ownerId);
}

function sendInvalidOwner(res) {
  return res.status(401).json({ success: false, message: 'Identitas Owner tidak valid.' });
}

function sendInvalidStore(res) {
  return res.status(400).json({ success: false, message: 'store_id wajib diisi dan harus berupa ID toko yang valid.' });
}

function sendStoreNotFound(res) {
  return res.status(404).json({ success: false, message: 'Toko tidak ditemukan, tidak aktif, atau bukan milik Owner ini.' });
}

module.exports = {
  parsePositiveId,
  getOwnerId,
  resolveOwnedStore,
  sendInvalidOwner,
  sendInvalidStore,
  sendStoreNotFound,
};
