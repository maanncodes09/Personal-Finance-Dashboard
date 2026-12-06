const router = require('express').Router();
const { body, param } = require('express-validator');
const ctrl = require('../controllers/recurringController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { TYPES, PAYMENT_METHODS } = require('../utils/constants');

const id = param('id').isMongoId().withMessage('Invalid id');
const fields = (req) => {
  const o = (c) => (req ? c : c.optional());
  return [
    o(body('title')).isString().trim().isLength({ min: 1, max: 80 }).withMessage('Title is required (max 80 characters)'),
    body('type').optional().isIn(TYPES).withMessage('Type must be income or expense'),
    o(body('amount')).isFloat({ gt: 0, max: 1e10 }).withMessage('Amount must be greater than 0').toFloat(),
    o(body('category')).isString().trim().notEmpty().withMessage('Category is required'),
    o(body('frequency')).isIn(['weekly', 'monthly', 'yearly']).withMessage('Frequency must be weekly, monthly or yearly'),
    o(body('nextDueDate')).isISO8601().withMessage('Due date must be a valid date'),
    body('paymentMethod').optional().isIn(PAYMENT_METHODS).withMessage('Invalid payment method'),
    body('active').optional().isBoolean().withMessage('active must be boolean').toBoolean(),
  ];
};

router.use(protect);
router.get('/', ctrl.list);
router.post('/generate-due', ctrl.generate);
router.post('/', fields(true), validate, ctrl.create);
router.put('/:id', id, fields(false), validate, ctrl.update);
router.delete('/:id', id, validate, ctrl.remove);

module.exports = router;
