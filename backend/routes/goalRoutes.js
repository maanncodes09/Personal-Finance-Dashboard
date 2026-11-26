const router = require('express').Router();
const { body, param, query } = require('express-validator');
const ctrl = require('../controllers/goalController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const id = param('id').isMongoId().withMessage('Invalid id');
const fields = (req) => {
  const o = (c) => (req ? c : c.optional());
  return [
    o(body('name')).isString().trim().isLength({ min: 1, max: 80 }).withMessage('Name is required (max 80 characters)'),
    o(body('targetAmount')).isFloat({ gt: 0, max: 1e10 }).withMessage('Target must be greater than 0').toFloat(),
    o(body('targetDate')).isISO8601().withMessage('Target date must be a valid date'),
    body('savedAmount').optional().isFloat({ min: 0, max: 1e10 }).withMessage('Saved amount cannot be negative').toFloat(),
  ];
};

router.use(protect);
router.get('/', ctrl.list);
router.post('/', fields(true), validate, ctrl.create);
router.put('/:id', id, fields(false), validate, ctrl.update);
router.post('/:id/contributions', id, [
  body('amount').isFloat({ gt: 0, max: 1e10 }).withMessage('Amount must be greater than 0').toFloat(),
  body('note').optional().isString().trim().isLength({ max: 120 }).withMessage('Note max 120 characters'),
], validate, ctrl.contribute);
router.get('/:id/tradeoff', id, query('change').optional().isFloat({ gt: 0, max: 1e9 }).withMessage('change must be greater than 0'), validate, ctrl.tradeoff);
router.delete('/:id', id, validate, ctrl.remove);

module.exports = router;
