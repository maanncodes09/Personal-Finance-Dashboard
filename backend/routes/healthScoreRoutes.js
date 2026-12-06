const router = require('express').Router();
const { query } = require('express-validator');
const ctrl = require('../controllers/healthScoreController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

router.get('/', protect, query('month').optional().matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('month must be YYYY-MM'), validate, ctrl.get);

module.exports = router;
