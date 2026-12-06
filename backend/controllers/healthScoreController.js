const { getHealthScore } = require('../services/healthScoreService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.get = asyncHandler(async (req, res) => ok(res, await getHealthScore(req.user._id, req.query.month)));
