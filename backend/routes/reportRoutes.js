const router = require('express').Router();
const { query } = require('express-validator');
const ctrl = require('../controllers/reportController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const month = query('month').optional().matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('month must be YYYY-MM');
router.use(protect);
router.get('/monthly', month, validate, ctrl.monthly);
router.get('/monthly.csv', month, validate, ctrl.monthlyCsv);

module.exports = router;
