const express = require('express');
const router = express.Router();
const categoryController = require('../controllers/categoryController');
const { verifyToken, checkOwner } = require('../middlewares/authMiddleware');

router.use(verifyToken, checkOwner);
router.get('/', categoryController.listCategories); // ?store_id=9
router.get('/:id', categoryController.getCategory);
router.post('/', categoryController.addCategory); // body.store_id
router.put('/:id', categoryController.editCategory);
router.delete('/:id', categoryController.removeCategory);

module.exports = router;
