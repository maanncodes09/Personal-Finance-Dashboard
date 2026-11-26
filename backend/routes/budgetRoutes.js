const router = require('express').Router();
const { body, query, param } = require('express-validator');
const ctrl = require('../controllers/budgetController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const id = param('id').isMongoId().withMessage('Invalid id');
const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/;
const fields = (req) => {
  const o = (c) => (req ? c : c.optional());
  return [
    o(body('category')).isString().trim().notEmpty().withMessage('Category is required'),
    o(body('month')).matches(monthRe).withMessage('month must be YYYY-MM'),
    o(body('limit')).isFloat({ gt: 0, max: 1e10 }).withMessage('Limit must be greater than 0').toFloat(),
  ];
};

router.use(protect);
router.get('/', query('month').optional().matches(monthRe).withMessage('month must be YYYY-MM'), validate, ctrl.list);
router.post('/', fields(true), validate, ctrl.create);
router.put('/:id', id, fields(false), validate, ctrl.update);
router.delete('/:id', id, validate, ctrl.remove);

module.exports = router;
