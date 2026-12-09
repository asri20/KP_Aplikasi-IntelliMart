
const storeModel = require('../models/storeModel');
const { logActivity } = require('../helpers/loggerHelper');
const userModel = require('../models/userModel');

function getOwnerId(req) {
  return Number(req.user.id);
}

// Validasi Manager sebelum ditugaskan ke toko.
async function validateManager(managerId, storeId = null) {
  const manager = await userModel.findById(managerId);

  if (!manager) {
    return {
      valid: false,
      status: 404,
      message: 'User Manager tidak ditemukan.'
    };
  }

  if (Number(manager.is_active) !== 1) {
    return {
      valid: false,
      status: 400,
      message: 'Akun Manager tidak aktif.'
    };
  }

  const managerRole = await userModel.findRoleByName('Manager');

  if (
    !managerRole ||
    Number(manager.role_id) !== Number(managerRole.id)
  ) {
    return {
      valid: false,
      status: 400,
      message: 'User yang dipilih harus memiliki role Manager.'
    };
  }

  const existingStore = await storeModel.findByManagerId(managerId);

  if (existingStore && Number(existingStore.id) !== Number(storeId)) {
    return {
      valid: false,
      status: 409,
      message: 'Manager ini sudah ditugaskan ke toko lain.'
    };
  }

  return {
    valid: true,
    manager
  };
}

// ========================================================
// CREATE STORE
// POST /api/stores
// ========================================================
async function createStore(req, res) {
  try {
    const {
      store_name,
      location,
      phone,
      manager_id
    } = req.body;

    const ownerId = getOwnerId(req);

    if (
      typeof store_name !== 'string' ||
      !store_name.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Nama toko (store_name) wajib diisi.'
      });
    }

    // Jika Manager diberikan ketika membuat toko,
    // pastikan Manager valid dan belum ditugaskan ke toko lain.
    let managerId = null;

    if (manager_id !== undefined && manager_id !== null && manager_id !== '') {
      managerId = Number(manager_id);

      if (!Number.isInteger(managerId) || managerId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'manager_id harus berupa ID yang valid.'
        });
      }

      const validation = await validateManager(managerId);

      if (!validation.valid) {
        return res.status(validation.status).json({
          success: false,
          message: validation.message
        });
      }
    }

    const newStore = await storeModel.createStore({
      store_name: store_name.trim(),
      location: location || null,
      phone: phone || null,
      owner_id: ownerId,
      manager_id: managerId
    });

    await logActivity(
      ownerId,
      'CREATE_STORE',
      'tm_store',
      newStore.id
    );

    return res.status(201).json({
      success: true,
      message: 'Toko dan Gudang Utama berhasil dibuat.',
      data: newStore
    });
  } catch (error) {
    console.error('Error Create Store:', error);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan server saat membuat toko.'
    });
  }
}

// ========================================================
// ASSIGN MANAGER TO STORE
// PUT /api/stores/assign-manager
// ========================================================
async function assignManagerToStore(req, res) {
  try {
    const { store_id, manager_id } = req.body;

    const ownerId = getOwnerId(req);
    const storeId = Number(store_id);
    const managerId = Number(manager_id);

    if (
      !Number.isInteger(storeId) ||
      storeId <= 0 ||
      !Number.isInteger(managerId) ||
      managerId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'store_id dan manager_id harus berupa ID yang valid.'
      });
    }

    const store = await storeModel.findById(storeId);

    if (!store) {
      return res.status(404).json({
        success: false,
        message: 'Toko tidak ditemukan.'
      });
    }

    if (Number(store.owner_id) !== ownerId) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Anda bukan pemilik toko ini.'
      });
    }

    if (Number(store.is_active) !== 1) {
      return res.status(400).json({
        success: false,
        message: 'Manager tidak dapat ditugaskan ke toko yang tidak aktif.'
      });
    }

    const validation = await validateManager(managerId, storeId);

    if (!validation.valid) {
      return res.status(validation.status).json({
        success: false,
        message: validation.message
      });
    }

    await storeModel.assignManager(storeId, managerId);

    await logActivity(
      ownerId,
      'ASSIGN_MANAGER',
      'tm_store',
      storeId
    );

    return res.status(200).json({
      success: true,
      message: 'Manager berhasil ditugaskan ke toko.'
    });
  } catch (error) {
    console.error('Error Assign Manager:', error);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan server saat menugaskan Manager.'
    });
  }
}

// ========================================================
// GET MY STORES
// GET /api/stores
// ========================================================
async function getMyStores(req, res) {
  try {
    const ownerId = getOwnerId(req);

    const stores = await storeModel.findByOwnerId(ownerId);

    return res.status(200).json({
      success: true,
      message: 'Berhasil mengambil daftar toko.',
      data: stores
    });
  } catch (error) {
    console.error('Error Get Stores:', error);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan server saat mengambil daftar toko.'
    });
  }
}

module.exports = {
  createStore,
  assignManagerToStore,
  getMyStores
};
