const express = require('express');
const router = express.Router();
const brandController = require('../controllers/brandController');
const { verifyToken, checkOwner } = require('../middlewares/authMiddleware');

router.use(verifyToken, checkOwner);
router.get('/', brandController.getAll); // ?store_id=9
router.get('/:id', brandController.getById);
router.post('/', brandController.create); // body.store_id
router.put('/:id', brandController.update);
router.delete('/:id', brandController.delete); // soft delete: is_active=0

module.exports = router;
