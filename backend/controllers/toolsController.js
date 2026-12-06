const sim = require('../services/simulatorService');
const challenges = require('../services/challengeService');
const subs = require('../services/subscriptionService');
const purchase = require('../services/purchaseService');
const forecast = require('../services/forecastService');
const heatmap = require('../services/heatmapService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

exports.whatIf = asyncHandler(async (req, res) => ok(res, await sim.runSimulation(req.user._id, req.body)));
exports.listChallenges = asyncHandler(async (req, res) => ok(res, { challenges: await challenges.list(req.user._id, req.query.today) }));
exports.createChallenge = asyncHandler(async (req, res) => ok(res, { challenge: await challenges.create(req.user._id, req.body) }, 'Challenge created', 201));
exports.updateChallenge = asyncHandler(async (req, res) => ok(res, { challenge: await challenges.update(req.user._id, req.params.id, req.body) }, 'Challenge updated'));
exports.deleteChallenge = asyncHandler(async (req, res) => { await challenges.remove(req.user._id, req.params.id); ok(res, null, 'Challenge deleted'); });
exports.subscriptions = asyncHandler(async (req, res) => ok(res, await subs.getSubscriptions(req.user._id, { today: req.query.today, days: req.query.days ? Number(req.query.days) : 30 })));
exports.purchaseCheck = asyncHandler(async (req, res) => ok(res, await purchase.checkPurchase(req.user._id, req.body)));
exports.forecast = asyncHandler(async (req, res) => ok(res, await forecast.getForecast(req.user._id, { today: req.query.today, months: req.query.months })));
exports.heatmap = asyncHandler(async (req, res) => ok(res, await heatmap.getHeatmap(req.user._id, req.query.month, req.query.today)));
