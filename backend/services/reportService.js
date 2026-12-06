const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { monthRange, currentMonthKey, isMonthInProgress } = require('../utils/dateRange');
const { round2 } = require('../utils/money');
const { toCsv } = require('../utils/csv');
const { getAnalytics } = require('./analyticsService');
const { getBudgetOverview } = require('./budgetService');
const { generateInsights } = require('./insightService');
const { computeHealthScore } = require('./healthScoreService');
const goalService = require('./goalService');

async function getMonthlyReport(userId, month) {
  const key = month || currentMonthKey();
  const range = monthRange(key);
  if (!range) throw new ApiError(400, 'month must be YYYY-MM');
  const [analytics, budgets, goals, count] = await Promise.all([
    getAnalytics(userId, { month: key, months: 3 }),
    getBudgetOverview(userId, key),
    goalService.list(userId),
    Transaction.countDocuments({ user: userId, date: { $gte: range.start, $lt: range.end } }),
  ]);
  const { comparison, categories } = analytics;
  const income = comparison.income.current;
  const expense = comparison.expense.current;
  const net = comparison.net.current;
  const top = categories.items[0];
  const health = computeHealthScore({
    income, expense, previousExpense: comparison.expense.previous, transactionCount: count,
    budgets: budgets.items, goals, topCategoryPercent: top && top.total > 0 ? top.percent : null,
    monthInProgress: isMonthInProgress(key),
  });

  return {
    month: key,
    monthInProgress: isMonthInProgress(key),
    transactionCount: count,
    summary: { income, expense, net, savingsRate: income > 0 ? round2((net / income) * 100) : 0 },
    comparison,
    topCategories: categories.items.filter((c) => c.total > 0).slice(0, 5),
    budgetPerformance: budgets,
    savingsProgress: goals.map((g) => ({ _id: g._id, name: g.name, savedAmount: g.savedAmount, targetAmount: g.targetAmount, targetDate: g.targetDate, progress: g.progress })),
    observations: generateInsights({ comparison, categories, budgets: budgets.items, monthInProgress: isMonthInProgress(key) }),
    healthScore: { sufficient: health.sufficient, score: health.score, band: health.band },
  };
}

async function monthlyCsv(userId, month) {
  const key = month || currentMonthKey();
  const range = monthRange(key);
  if (!range) throw new ApiError(400, 'month must be YYYY-MM');
  const txs = await Transaction.find({ user: userId, date: { $gte: range.start, $lt: range.end } }).sort({ date: 1, _id: 1 });
  const rows = txs.map((t) => [t.date.toISOString().slice(0, 10), t.type, t.category, t.description, t.paymentMethod, t.amount]);
  return { filename: `transactions-${key}.csv`, body: toCsv(['Date', 'Type', 'Category', 'Description', 'Payment method', 'Amount (INR)'], rows) };
}

module.exports = { getMonthlyReport, monthlyCsv };
