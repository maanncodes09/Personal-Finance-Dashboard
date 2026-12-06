const svc = require('../services/recurringService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.list = asyncHandler(async (req, res) => ok(res, await svc.list(req.user._id)));
exports.create = asyncHandler(async (req, res) => ok(res, { item: await svc.create(req.user._id, req.body) }, 'Recurring item created', 201));
exports.update = asyncHandler(async (req, res) => ok(res, { item: await svc.update(req.user._id, req.params.id, req.body) }, 'Recurring item updated'));
exports.remove = asyncHandler(async (req, res) => { await svc.remove(req.user._id, req.params.id); ok(res, null, 'Recurring item deleted'); });
exports.generate = asyncHandler(async (req, res) => ok(res, await svc.generateDue(req.user._id), 'Due transactions generated'));
