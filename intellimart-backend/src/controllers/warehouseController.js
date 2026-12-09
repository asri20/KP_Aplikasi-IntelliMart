
const warehouseModel = require('../models/warehouseModel');
const storeModel = require('../models/storeModel');
const { logActivity } = require('../helpers/loggerHelper');

function getOwnerId(req) {
  return Number(req.user.id);
}

// ========================================================
// GET WAREHOUSES BY STORE
// GET /api/warehouses/store/:storeId
// ========================================================
async function getByStore(req, res) {
  try {
    const ownerId = getOwnerId(req);
    const storeId = Number(req.params.storeId);

    if (!Number.isInteger(storeId) || storeId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID toko tidak valid.'
      });
    }

    const store = await storeModel.findOwnedActiveStore(
      storeId,
      ownerId
    );

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Toko tidak ditemukan atau tidak dapat diakses.'
      });
    }

    const warehouses = await warehouseModel.findByStoreId(
      storeId,
      ownerId
    );

    return res.status(200).json({
      success: true,
      message: 'Berhasil mengambil daftar gudang.',
      data: warehouses
    });
  } catch (error) {
    console.error('Error Get Warehouses:', error);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil daftar gudang.'
    });
  }
}

// ========================================================
// CREATE WAREHOUSE
// POST /api/warehouses/store/:storeId
// ========================================================
async function create(req, res) {
  try {
    const ownerId = getOwnerId(req);
    const storeId = Number(req.params.storeId);
    const { warehouse_name } = req.body;

    if (!Number.isInteger(storeId) || storeId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID toko tidak valid.'
      });
    }

    if (
      typeof warehouse_name !== 'string' ||
      !warehouse_name.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Nama gudang wajib diisi.'
      });
    }

    const store = await storeModel.findOwnedActiveStore(
      storeId,
      ownerId
    );

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Toko tidak ditemukan atau tidak dapat diakses.'
      });
    }

    const warehouseId = await warehouseModel.create(
      storeId,
      warehouse_name.trim()
    );

    await logActivity(
      ownerId,
      'CREATE_WAREHOUSE',
      'tm_warehouses',
      warehouseId
    );

    return res.status(201).json({
      success: true,
      message: 'Gudang berhasil ditambahkan.',
      data: {
        warehouse_id: warehouseId,
        store_id: storeId,
        warehouse_name: warehouse_name.trim(),
        is_default: 0,
        is_active: 1
      }
    });
  } catch (error) {
    console.error('Error Create Warehouse:', error);

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Nama gudang tersebut sudah digunakan di toko ini.'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat membuat gudang.'
    });
  }
}

// ========================================================
// UPDATE WAREHOUSE NAME
// PUT /api/warehouses/:warehouseId
// ========================================================
async function update(req, res) {
  try {
    const ownerId = getOwnerId(req);
    const warehouseId = Number(req.params.warehouseId);
    const { warehouse_name } = req.body;

    if (!Number.isInteger(warehouseId) || warehouseId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID gudang tidak valid.'
      });
    }

    if (
      typeof warehouse_name !== 'string' ||
      !warehouse_name.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Nama gudang wajib diisi.'
      });
    }

    const warehouse = await warehouseModel.findOwnedWarehouse(
      warehouseId,
      ownerId
    );

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        message: 'Gudang tidak ditemukan atau tidak dapat diakses.'
      });
    }

    await warehouseModel.updateName(
      warehouseId,
      warehouse_name.trim()
    );

    await logActivity(
      ownerId,
      'UPDATE_WAREHOUSE',
      'tm_warehouses',
      warehouseId
    );

    return res.status(200).json({
      success: true,
      message: 'Nama gudang berhasil diperbarui.'
    });
  } catch (error) {
    console.error('Error Update Warehouse:', error);

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Nama gudang tersebut sudah digunakan di toko ini.'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memperbarui gudang.'
    });
  }
}

// ========================================================
// SET DEFAULT WAREHOUSE
// PATCH /api/warehouses/:warehouseId/default
// ========================================================
async function setDefault(req, res) {
  try {
    const ownerId = getOwnerId(req);
    const warehouseId = Number(req.params.warehouseId);

    if (!Number.isInteger(warehouseId) || warehouseId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID gudang tidak valid.'
      });
    }

    const warehouse = await warehouseModel.findOwnedWarehouse(
      warehouseId,
      ownerId
    );

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        message: 'Gudang tidak ditemukan atau tidak dapat diakses.'
      });
    }

    if (Number(warehouse.is_active) !== 1) {
      return res.status(400).json({
        success: false,
        message: 'Gudang tidak aktif tidak dapat dijadikan default.'
      });
    }

    const updated = await warehouseModel.setDefault(
      warehouseId,
      warehouse.store_id
    );

    if (!updated) {
      return res.status(400).json({
        success: false,
        message: 'Gudang gagal dijadikan default.'
      });
    }

    await logActivity(
      ownerId,
      'SET_DEFAULT_WAREHOUSE',
      'tm_warehouses',
      warehouseId
    );

    return res.status(200).json({
      success: true,
      message: 'Gudang utama berhasil diubah.'
    });
  } catch (error) {
    console.error('Error Set Default Warehouse:', error);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengubah gudang utama.'
    });
  }
}

// ========================================================
// ACTIVATE / DEACTIVATE WAREHOUSE
// PATCH /api/warehouses/:warehouseId/status
// ========================================================
async function setStatus(req, res) {
  try {
    const ownerId = getOwnerId(req);
    const warehouseId = Number(req.params.warehouseId);
    const { is_active } = req.body;

    if (!Number.isInteger(warehouseId) || warehouseId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID gudang tidak valid.'
      });
    }

    if (![0, 1].includes(Number(is_active))) {
      return res.status(400).json({
        success: false,
        message: 'is_active harus bernilai 0 atau 1.'
      });
    }

    const warehouse = await warehouseModel.findOwnedWarehouse(
      warehouseId,
      ownerId
    );

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        message: 'Gudang tidak ditemukan atau tidak dapat diakses.'
      });
    }

    const result = await warehouseModel.setActive(
      warehouseId,
      Number(is_active)
    );

    if (!result.success) {
      if (result.reason === 'DEFAULT_WAREHOUSE') {
        return res.status(400).json({
          success: false,
          message: 'Gudang utama tidak dapat dinonaktifkan. Jadikan gudang lain sebagai default terlebih dahulu.'
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Gudang tidak ditemukan.'
      });
    }

    await logActivity(
      ownerId,
      Number(is_active) === 1
        ? 'ACTIVATE_WAREHOUSE'
        : 'DEACTIVATE_WAREHOUSE',
      'tm_warehouses',
      warehouseId
    );

    return res.status(200).json({
      success: true,
      message: Number(is_active) === 1
        ? 'Gudang berhasil diaktifkan.'
        : 'Gudang berhasil dinonaktifkan.'
    });
  } catch (error) {
    console.error('Error Update Warehouse Status:', error);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengubah status gudang.'
    });
  }
}

module.exports = {
  getByStore,
  create,
  update,
  setDefault,
  setStatus
};
