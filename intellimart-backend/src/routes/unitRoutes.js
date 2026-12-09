const express = require('express');
const router = express.Router();
const unitController = require('../controllers/unitController');
const { verifyToken, checkOwner } = require('../middlewares/authMiddleware');

router.use(verifyToken, checkOwner);
router.get('/', unitController.listUnits); // ?store_id=9
router.get('/:id', unitController.getUnit);
router.post('/', unitController.addUnit); // body.store_id
router.put('/:id', unitController.editUnit);
router.delete('/:id', unitController.removeUnit); // soft delete: is_active=0

module.exports = router;
