
const express = require('express');
const router = express.Router();

const storeController = require('../controllers/storeController');

const {
  verifyToken,
  checkPermission
} = require('../middlewares/authMiddleware');

// Membuat toko beserta Gudang Utama.
router.post(
  '/',
  verifyToken,
  checkPermission('manage_stores'),
  storeController.createStore
);

// Mengambil daftar toko milik Owner yang login.
router.get(
  '/',
  verifyToken,
  checkPermission('manage_stores'),
  storeController.getMyStores
);

// Menugaskan Manager ke toko.
router.put(
  '/assign-manager',
  verifyToken,
  checkPermission('manage_stores'),
  storeController.assignManagerToStore
);

module.exports = router;
