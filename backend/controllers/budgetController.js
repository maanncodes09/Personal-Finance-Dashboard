const svc = require('../services/budgetService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.list = asyncHandler(async (req, res) => ok(res, await svc.getBudgetOverview(req.user._id, req.query.month)));
exports.create = asyncHandler(async (req, res) => ok(res, { budget: await svc.create(req.user._id, req.body) }, 'Budget created', 201));
exports.update = asyncHandler(async (req, res) => ok(res, { budget: await svc.update(req.user._id, req.params.id, req.body) }, 'Budget updated'));
exports.remove = asyncHandler(async (req, res) => { await svc.remove(req.user._id, req.params.id); ok(res, null, 'Budget deleted'); });
