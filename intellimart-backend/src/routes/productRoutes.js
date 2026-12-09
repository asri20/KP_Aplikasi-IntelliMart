const express = require('express');
const router = express.Router();
const ProductController = require('../controllers/productController');
const { verifyToken, checkOwner } = require('../middlewares/authMiddleware');

// Katalog produk bersifat per toko.
// GET /            -> ?store_id=...  (daftar produk satu toko)
// GET /overview    -> ringkasan semua toko milik Owner (hanya baca) -- WAJIB sebelum '/:id'
// POST /           -> body.store_id
// DELETE /:id      -> menonaktifkan produk (soft delete)
router.use(verifyToken, checkOwner);
router.get('/overview', ProductController.getOverview);
router.get('/', ProductController.getAll);
router.get('/:id', ProductController.getById);
router.post('/', ProductController.create);
router.put('/:id', ProductController.update);
router.delete('/:id', ProductController.delete);

module.exports = router;