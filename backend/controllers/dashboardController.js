const { getDashboard } = require('../services/dashboardService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.get = asyncHandler(async (req, res) => ok(res, await getDashboard(req.user._id, req.query)));
