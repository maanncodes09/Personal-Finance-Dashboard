const router = require('express').Router();
const { body, query, param } = require('express-validator');
const ctrl = require('../controllers/transactionController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { TYPES, PAYMENT_METHODS } = require('../utils/constants');

const payload = (required) => {
  const opt = (chain) => (required ? chain : chain.optional());
  return [
    opt(body('type')).isIn(TYPES).withMessage('Type must be income or expense'),
    opt(body('amount')).isFloat({ gt: 0, max: 1e10 }).withMessage('Amount must be a number greater than 0').toFloat(),
    opt(body('category')).isString().trim().notEmpty().withMessage('Category is required'),
    body('description').optional().isString().trim().isLength({ max: 200 }).withMessage('Description max 200 characters'),
    body('date').optional().isISO8601().withMessage('Date must be a valid date'),
    body('paymentMethod').optional().isIn(PAYMENT_METHODS).withMessage('Invalid payment method'),
    body('isRecurring').optional().isBoolean().withMessage('isRecurring must be boolean').toBoolean(),
  ];
};

const listQuery = [
  query('type').optional().isIn(TYPES).withMessage('Invalid type'),
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100'),
  query('sortBy').optional().isIn(['date', 'amount', 'createdAt']).withMessage('Invalid sortBy'),
  query('order').optional().isIn(['asc', 'desc']).withMessage('order must be asc or desc'),
  query('from').optional().matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('from must be YYYY-MM-DD'),
  query('to').optional().matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('to must be YYYY-MM-DD'),
];

router.use(protect);
router.get('/meta/categories', ctrl.meta);
router.get('/', listQuery, validate, ctrl.list);
router.post('/', payload(true), validate, ctrl.create);
router.get('/:id', param('id').isMongoId().withMessage('Invalid id'), validate, ctrl.get);
router.put('/:id', param('id').isMongoId().withMessage('Invalid id'), payload(false), validate, ctrl.update);
router.delete('/:id', param('id').isMongoId().withMessage('Invalid id'), validate, ctrl.remove);

module.exports = router;
