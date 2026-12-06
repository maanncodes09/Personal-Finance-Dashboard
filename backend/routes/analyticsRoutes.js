const router = require('express').Router();
const { query } = require('express-validator');
const ctrl = require('../controllers/analyticsController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const month = query('month').optional().matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('month must be YYYY-MM');
const months = query('months').optional().isIn(['3', '6', '12']).withMessage('months must be 3, 6 or 12');

router.use(protect);
router.get('/', [month, months], validate, ctrl.overview);
router.get('/category/:category', month, validate, ctrl.category);
router.get('/insights', month, validate, ctrl.insights);

module.exports = router;
