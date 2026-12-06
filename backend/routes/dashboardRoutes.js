const router = require('express').Router();
const { query } = require('express-validator');
const ctrl = require('../controllers/dashboardController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

router.get(
  '/',
  protect,
  [
    query('month').optional().matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('month must be YYYY-MM'),
    query('months').optional().isIn(['3', '6', '12']).withMessage('months must be 3, 6 or 12'),
  ],
  validate,
  ctrl.get
);

module.exports = router;
