const svc = require('../services/transactionService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');
const C = require('../utils/constants');

exports.meta = asyncHandler(async (_req, res) =>
  ok(res, { incomeCategories: C.INCOME_CATEGORIES, expenseCategories: C.EXPENSE_CATEGORIES, paymentMethods: C.PAYMENT_METHODS }));

exports.list = asyncHandler(async (req, res) => ok(res, await svc.list(req.user._id, req.query)));
exports.get = asyncHandler(async (req, res) => ok(res, { transaction: await svc.findOwned(req.user._id, req.params.id) }));
exports.create = asyncHandler(async (req, res) =>
  ok(res, { transaction: await svc.create(req.user._id, req.body) }, 'Transaction created', 201));
exports.update = asyncHandler(async (req, res) =>
  ok(res, { transaction: await svc.update(req.user._id, req.params.id, req.body) }, 'Transaction updated'));
exports.remove = asyncHandler(async (req, res) => {
  await svc.remove(req.user._id, req.params.id);
  ok(res, null, 'Transaction deleted');
});
