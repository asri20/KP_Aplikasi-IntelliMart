
const express = require('express');
const router = express.Router();

const warehouseController = require('../controllers/warehouseController');

const {
  verifyToken,
  checkPermission
} = require('../middlewares/authMiddleware');

// Mengambil gudang berdasarkan toko.
router.get(
  '/store/:storeId',
  verifyToken,
  checkPermission('manage_stores'),
  warehouseController.getByStore
);

// Membuat gudang tambahan pada toko.
router.post(
  '/store/:storeId',
  verifyToken,
  checkPermission('manage_stores'),
  warehouseController.create
);

// Mengubah nama gudang.
router.put(
  '/:warehouseId',
  verifyToken,
  checkPermission('manage_stores'),
  warehouseController.update
);

// Mengatur gudang utama.
router.patch(
  '/:warehouseId/default',
  verifyToken,
  checkPermission('manage_stores'),
  warehouseController.setDefault
);

// Mengaktifkan atau menonaktifkan gudang.
router.patch(
  '/:warehouseId/status',
  verifyToken,
  checkPermission('manage_stores'),
  warehouseController.setStatus
);

module.exports = router;
