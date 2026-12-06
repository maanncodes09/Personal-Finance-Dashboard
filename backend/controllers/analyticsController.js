const analytics = require('../services/analyticsService');
const { getInsights } = require('../services/insightService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.overview = asyncHandler(async (req, res) => ok(res, await analytics.getAnalytics(req.user._id, req.query)));
exports.category = asyncHandler(async (req, res) => ok(res, await analytics.categoryTransactions(req.user._id, req.params.category, req.query.month)));
exports.insights = asyncHandler(async (req, res) => ok(res, await getInsights(req.user._id, req.query.month)));
