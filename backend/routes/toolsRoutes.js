const router = require('express').Router();
const { body, query, param } = require('express-validator');
const ctrl = require('../controllers/toolsController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const id = param('id').isMongoId().withMessage('Invalid id');
const day = (chain) => chain.matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Use YYYY-MM-DD');
const challengeFields = (req) => {
  const o = (c) => (req ? c : c.optional());
  return [
    o(body('title')).isString().trim().isLength({ min: 1, max: 80 }).withMessage('Title is required (max 80 characters)'),
    body('category').optional({ values: 'falsy' }).isString().trim(),
    o(day(body('startDate'))), o(day(body('endDate'))),
  ];
};

router.use(protect);

router.post('/what-if', [
  body('changes').isArray({ min: 1, max: 5 }).withMessage('Add between 1 and 5 changes'),
  body('changes.*.type').isIn(['reduce_category', 'increase_income', 'add_expense']).withMessage('Unknown change type'),
  body('changes.*.amount').isFloat({ gt: 0, max: 1e9 }).withMessage('Each amount must be greater than 0').toFloat(),
  body('months').optional().isInt({ min: 1, max: 60 }).withMessage('months must be 1-60').toInt(),
], validate, ctrl.whatIf);

router.get('/challenges', day(query('today').optional()), validate, ctrl.listChallenges);
router.post('/challenges', challengeFields(true), validate, ctrl.createChallenge);
router.put('/challenges/:id', id, challengeFields(false), validate, ctrl.updateChallenge);
router.delete('/challenges/:id', id, validate, ctrl.deleteChallenge);

router.get('/subscriptions', [day(query('today').optional()), query('days').optional().isInt({ min: 1, max: 365 }).withMessage('days must be 1-365')], validate, ctrl.subscriptions);

router.get('/forecast', [day(query('today').optional()), query('months').optional().isInt({ min: 1, max: 12 }).withMessage('months must be 1-12')], validate, ctrl.forecast);
router.get('/heatmap', [query('month').optional().matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('month must be YYYY-MM'), day(query('today').optional())], validate, ctrl.heatmap);

router.post('/purchase-check', [
  body('price').isFloat({ gt: 0, max: 1e10 }).withMessage('Price must be greater than 0').toFloat(),
  body('category').isString().trim().notEmpty().withMessage('Category is required'),
], validate, ctrl.purchaseCheck);

module.exports = router;
