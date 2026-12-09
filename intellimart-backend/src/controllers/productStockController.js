const ProductStockModel = require('../models/productStockModel');
const StoreModel = require('../models/storeModel');
const VariantModel = require('../models/variantModel');
const PriceCodeModel = require('../models/priceCodeModel');

const ProductStockController = {
  // GET /api/stocks
  // GET /api/stocks?store_id=1
  // GET /api/stocks?variant_id=1
  getAll: async (req, res) => {
    try {
      const { store_id, variant_id } = req.query;

      // Ambil data stok sesuai filter query
      const allData = await ProductStockModel.findAll(
        store_id,
        variant_id
      );

      // Hanya ambil stok dari toko milik Owner yang login.
      // Cari data toko untuk memeriksa owner_id secara akurat.
      const ownerStores = await StoreModel.findByOwnerId(req.user.id);
      const ownerStoreIds = new Set(
        ownerStores.map((store) => Number(store.id))
      );

      const data = allData.filter((item) =>
        ownerStoreIds.has(Number(item.store_id))
      );

      return res.status(200).json({
        success: true,
        message: 'Data stok & harga berhasil diambil',
        count: data.length,
        data
      });
    } catch (error) {
      console.error('ProductStockController.getAll error:', error);
      return res.status(500).json({
        success: false,
        message: 'Gagal mengambil data stok & harga',
        error: error.message
      });
    }
  },

  // GET /api/stocks/:store_id/:variant_id
  getOne: async (req, res) => {
    try {
      const { store_id, variant_id } = req.params;
      const store = await StoreModel.findById(store_id);

      if (
        !store ||
        Number(store.owner_id) !== Number(req.user.id)
      ) {
        return res.status(404).json({
          success: false,
          message: `Data stok/harga untuk toko ${store_id} & varian ${variant_id} tidak ditemukan`
        });
      }

      const data = await ProductStockModel.findOne(
        store_id,
        variant_id
      );

      if (!data) {
        return res.status(404).json({
          success: false,
          message: `Belum ada data stok/harga untuk toko ${store_id} & varian ${variant_id}`
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Data stok & harga berhasil diambil',
        data
      });
    } catch (error) {
      console.error('ProductStockController.getOne error:', error);
      return res.status(500).json({
        success: false,
        message: 'Gagal mengambil data stok & harga',
        error: error.message
      });
    }
  },

  // POST /api/stocks
  create: async (req, res) => {
    try {
      const {
        store_id,
        variant_id,
        base_price,
        price_code_id,
        discount_store,
        min_stock
      } = req.body;

      if (!store_id) {
        return res.status(400).json({
          success: false,
          message: 'store_id wajib diisi'
        });
      }

      if (!variant_id) {
        return res.status(400).json({
          success: false,
          message: 'variant_id wajib diisi'
        });
      }

      if (
        base_price === undefined ||
        base_price === null ||
        isNaN(base_price) ||
        Number(base_price) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'base_price wajib diisi dan tidak boleh negatif'
        });
      }

      if ('stock' in req.body) {
        return res.status(400).json({
          success: false,
          message: 'stock tidak boleh diisi lewat endpoint ini. Gunakan POST /api/stock-movements untuk stok awal.',
          error: 'STOCK_DIRECT_UPDATE_FORBIDDEN'
        });
      }

      const store = await StoreModel.findById(store_id);

      if (!store) {
        return res.status(404).json({
          success: false,
          message: `Toko dengan ID ${store_id} tidak ditemukan`
        });
      }

      if (Number(store.owner_id) !== Number(req.user.id)) {
        return res.status(404).json({
          success: false,
          message: `Toko dengan ID ${store_id} tidak ditemukan`
        });
      }

      const variant = await VariantModel.findById(variant_id);

      if (!variant) {
        return res.status(404).json({
          success: false,
          message: `Varian dengan ID ${variant_id} tidak ditemukan`
        });
      }

      // Varian milik toko tertentu hanya boleh didaftarkan ke toko yang sama.
      // (Varian legacy dengan store_id NULL tetap diizinkan demi kompatibilitas data lama.)
      if (
        variant.store_id !== null &&
        variant.store_id !== undefined &&
        Number(variant.store_id) !== Number(store_id)
      ) {
        return res.status(409).json({
          success: false,
          message: 'Varian ini milik toko lain dan tidak dapat didaftarkan ke toko ini.',
          error: 'VARIANT_STORE_MISMATCH'
        });
      }

      if (price_code_id) {
        const priceCode = await PriceCodeModel.findById(price_code_id);

        if (!priceCode) {
          return res.status(404).json({
            success: false,
            message: `Kode harga dengan ID ${price_code_id} tidak ditemukan`
          });
        }
      }

      const existing = await ProductStockModel.findOne(
        store_id,
        variant_id
      );

      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Data stok/harga untuk toko ${store_id} & varian ${variant_id} sudah ada, gunakan PUT untuk update`,
          error: 'ALREADY_EXISTS'
        });
      }

      const data = await ProductStockModel.create({
        store_id,
        variant_id,
        base_price,
        price_code_id,
        discount_store,
        min_stock
      });

      return res.status(201).json({
        success: true,
        message: 'Harga & pengaturan stok berhasil dibuat',
        data
      });
    } catch (error) {
      console.error('ProductStockController.create error:', error);
      return res.status(500).json({
        success: false,
        message: 'Gagal membuat data stok & harga',
        error: error.message
      });
    }
  },

  // PUT /api/stocks/:store_id/:variant_id
  update: async (req, res) => {
    try {
      const { store_id, variant_id } = req.params;
      const {
        base_price,
        price_code_id,
        discount_store,
        min_stock
      } = req.body;

      if ('stock' in req.body) {
        return res.status(400).json({
          success: false,
          message: 'stock tidak boleh diubah lewat endpoint ini. Gunakan POST /api/stock-movements untuk mengubah stok.',
          error: 'STOCK_DIRECT_UPDATE_FORBIDDEN'
        });
      }

      // Pastikan toko milik Owner yang sedang login
      const store = await StoreModel.findById(store_id);

      if (
        !store ||
        Number(store.owner_id) !== Number(req.user.id)
      ) {
        return res.status(404).json({
          success: false,
          message: `Data stok/harga untuk toko ${store_id} & varian ${variant_id} tidak ditemukan`
        });
      }

      const existing = await ProductStockModel.findOne(
        store_id,
        variant_id
      );

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: `Belum ada data stok/harga untuk toko ${store_id} & varian ${variant_id}, gunakan POST untuk membuat`
        });
      }

      const finalBasePrice =
        base_price !== undefined ? base_price : existing.base_price;

      const finalPriceCodeId =
        price_code_id !== undefined
          ? price_code_id
          : existing.price_code_id;

      const finalDiscountStore =
        discount_store !== undefined
          ? discount_store
          : existing.discount_store;

      const finalMinStock =
        min_stock !== undefined ? min_stock : existing.min_stock;

      if (
        finalBasePrice === undefined ||
        finalBasePrice === null ||
        isNaN(finalBasePrice) ||
        Number(finalBasePrice) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'base_price wajib diisi dan tidak boleh negatif'
        });
      }

      if (finalPriceCodeId) {
        const priceCode = await PriceCodeModel.findById(
          finalPriceCodeId
        );

        if (!priceCode) {
          return res.status(404).json({
            success: false,
            message: `Kode harga dengan ID ${finalPriceCodeId} tidak ditemukan`
          });
        }
      }

      const data = await ProductStockModel.update(
        store_id,
        variant_id,
        {
          base_price: finalBasePrice,
          price_code_id: finalPriceCodeId,
          discount_store: finalDiscountStore,
          min_stock: finalMinStock
        }
      );

      return res.status(200).json({
        success: true,
        message: 'Harga & pengaturan stok berhasil diperbarui',
        data
      });
    } catch (error) {
      console.error('ProductStockController.update error:', error);
      return res.status(500).json({
        success: false,
        message: 'Gagal memperbarui data stok & harga',
        error: error.message
      });
    }
  },

  // DELETE /api/stocks/:store_id/:variant_id
  delete: async (req, res) => {
    try {
      const { store_id, variant_id } = req.params;

      // Pastikan toko milik Owner yang sedang login
      const store = await StoreModel.findById(store_id);

      if (
        !store ||
        Number(store.owner_id) !== Number(req.user.id)
      ) {
        return res.status(404).json({
          success: false,
          message: `Data stok/harga untuk toko ${store_id} & varian ${variant_id} tidak ditemukan`
        });
      }

      // Jangan hapus baris stok bila masih ada stok atau sudah punya riwayat pergerakan.
      const current = await ProductStockModel.findOne(store_id, variant_id);
      if (current) {
        const [[hist]] = await require('../config/db').query(
          'SELECT COUNT(*) AS total FROM tt_stock_movement WHERE store_id = ? AND variant_id = ?',
          [store_id, variant_id]
        );
        if (Number(current.stock) > 0 || Number(hist.total) > 0) {
          return res.status(409).json({
            success: false,
            message: 'Data stok tidak dapat dihapus karena masih ada stok atau sudah punya riwayat pergerakan. Nonaktifkan varian sebagai gantinya.',
            error: 'STOCK_HAS_HISTORY'
          });
        }
      }

      const data = await ProductStockModel.delete(
        store_id,
        variant_id
      );

      if (!data) {
        return res.status(404).json({
          success: false,
          message: `Belum ada data stok/harga untuk toko ${store_id} & varian ${variant_id}`
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Data stok & harga berhasil dihapus',
        data
      });
    } catch (error) {
      console.error('ProductStockController.delete error:', error);
      return res.status(500).json({
        success: false,
        message: 'Gagal menghapus data stok & harga',
        error: error.message
      });
    }
  }
};

module.exports = ProductStockController;