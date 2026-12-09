const express = require('express');
const router = express.Router();
const UnitConversionController = require('../controllers/unitConversionController');
const UnitConversionModel = require('../models/unitConversionModel');
const ProductModel = require('../models/productModel');
const { verifyToken, checkOwner } = require('../middlewares/authMiddleware');
const { getOwnerId, parsePositiveId } = require('../helpers/storeContext');

// Sebelumnya rute ini TANPA autentikasi. Sekarang: JWT + Owner + produk harus milik Owner (via toko).
async function ensureOwnedProduct(req, res, next) {
  try {
    const ownerId = getOwnerId(req);
    if (!ownerId) return res.status(401).json({ success: false, message: 'Identitas Owner tidak valid.' });

    let productId = req.body?.product_id ?? req.query?.product_id;
    if (req.params.id) {
      const conv = await UnitConversionModel.findById(req.params.id);
      if (!conv) return res.status(404).json({ success: false, message: 'Konversi satuan tidak ditemukan.' });
      productId = conv.product_id;
    }
    if (!parsePositiveId(productId)) {
      return res.status(400).json({ success: false, message: 'product_id wajib berupa ID produk yang valid.' });
    }
    const product = await ProductModel.findByIdInStore(Number(productId), ownerId);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Produk tidak ditemukan atau bukan milik toko Owner ini.' });
    }
    return next();
  } catch (err) { return next(err); }
}

router.use(verifyToken, checkOwner);

// GET    /api/unit-conversions                 - Ambil semua (opsional: ?product_id=1)
// GET    /api/unit-conversions/:id             - Ambil satu by ID
// POST   /api/unit-conversions                 - Buat konversi satuan baru
// PUT    /api/unit-conversions/:id             - Update konversi satuan
// DELETE /api/unit-conversions/:id             - Hapus konversi satuan

router.get('/',    ensureOwnedProduct, UnitConversionController.getAll);
router.get('/:id', ensureOwnedProduct, UnitConversionController.getById);
router.post('/',   ensureOwnedProduct, UnitConversionController.create);
router.put('/:id', ensureOwnedProduct, UnitConversionController.update);
router.delete('/:id', ensureOwnedProduct, UnitConversionController.delete);

module.exports = router;
