const svc = require('../services/reportService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.monthly = asyncHandler(async (req, res) => ok(res, await svc.getMonthlyReport(req.user._id, req.query.month)));
exports.monthlyCsv = asyncHandler(async (req, res) => {
  const { filename, body } = await svc.monthlyCsv(req.user._id, req.query.month);
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"` }).send(body);
});
