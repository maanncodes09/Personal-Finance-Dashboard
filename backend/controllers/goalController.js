const svc = require('../services/goalService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.list = asyncHandler(async (req, res) => ok(res, { goals: await svc.list(req.user._id) }));
exports.create = asyncHandler(async (req, res) => ok(res, { goal: await svc.create(req.user._id, req.body) }, 'Goal created', 201));
exports.update = asyncHandler(async (req, res) => ok(res, { goal: await svc.update(req.user._id, req.params.id, req.body) }, 'Goal updated'));
exports.contribute = asyncHandler(async (req, res) => ok(res, { goal: await svc.addContribution(req.user._id, req.params.id, req.body) }, 'Contribution added', 201));
exports.remove = asyncHandler(async (req, res) => { await svc.remove(req.user._id, req.params.id); ok(res, null, 'Goal deleted'); });
exports.tradeoff = asyncHandler(async (req, res) => ok(res, await svc.getTradeOff(req.user._id, req.params.id, req.query.change ? Number(req.query.change) : 1000)));
