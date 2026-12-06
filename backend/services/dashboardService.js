const Transaction = require('../models/Transaction');
const { monthRange, currentMonthKey, monthKeysBack, isMonthInProgress } = require('../utils/dateRange');
const { round2 } = require('../utils/money');
const budgetService = require('./budgetService');
const goalService = require('./goalService');

// ---- Pure helpers (unit-tested) ----
// Percent change; null when the previous value is 0 (undefined growth).
const pctChange = (cur, prev) => (prev === 0 ? null : round2(((cur - prev) / Math.abs(prev)) * 100));
// Savings rate = net / income * 100; 0 when there is no income. May be negative.
const savingsRate = (income, net) => (income > 0 ? round2((net / income) * 100) : 0);

const sumFor = (rows, month, type) =>
  round2(rows.filter((r) => r._id.month === month && r._id.type === type).reduce((s, r) => s + r.total, 0));

// rows: [{ _id: { month, type }, total }]; opening = balance before the first month.
function buildSeries(rows, keys, opening = 0) {
  let balance = round2(opening);
  return keys.map((month) => {
    const income = sumFor(rows, month, 'income');
    const expense = sumFor(rows, month, 'expense');
    balance = round2(balance + income - expense);
    return { month, income, expense, net: round2(income - expense), balance };
  });
}

// rows: [{ _id: category, total }] -> sorted desc with percent of total.
function withPercent(rows) {
  const total = round2(rows.reduce((s, r) => s + r.total, 0));
  return {
    total,
    items: rows
      .map((r) => ({ category: r._id, total: round2(r.total), percent: total > 0 ? round2((r.total / total) * 100) : 0 }))
      .sort((a, b) => b.total - a.total),
  };
}

// ---- Data access ----
async function getDashboard(userId, { month, months } = {}) {
  const monthKey = month || currentMonthKey();
  const span = [3, 6, 12].includes(Number(months)) ? Number(months) : 6;
  const keys = monthKeysBack(monthKey, span);
  const seriesStart = monthRange(keys[0]).start;
  const current = monthRange(monthKey);

  const [monthlyRows, openingRows, categoryRows, recent, anyData, budgetOverview, goals] = await Promise.all([
    Transaction.aggregate([
      { $match: { user: userId, date: { $gte: seriesStart, $lt: current.end } } },
      { $group: { _id: { month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } }, type: '$type' }, total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([
      { $match: { user: userId, date: { $lt: seriesStart } } },
      { $group: { _id: '$type', total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([
      { $match: { user: userId, type: 'expense', date: { $gte: current.start, $lt: current.end } } },
      { $group: { _id: '$category', total: { $sum: '$amount' } } },
    ]),
    Transaction.find({ user: userId }).sort({ date: -1, _id: -1 }).limit(5),
    Transaction.exists({ user: userId }),
    budgetService.getBudgetOverview(userId, monthKey),
    goalService.list(userId),
  ]);

  const opening = (openingRows.find((r) => r._id === 'income')?.total || 0) - (openingRows.find((r) => r._id === 'expense')?.total || 0);
  const series = buildSeries(monthlyRows, keys, opening);
  const cur = series[series.length - 1];
  const prev = series[series.length - 2];
  const prevBalance = prev.balance;

  return {
    month: monthKey,
    months: span,
    monthInProgress: isMonthInProgress(monthKey),
    hasData: Boolean(anyData),
    balance: {
      current: cur.balance, // cumulative through the end of the selected month
      previous: prevBalance, // cumulative through the end of the previous month
      change: round2(cur.balance - prevBalance),
      changePercent: prevBalance > 0 ? pctChange(cur.balance, prevBalance) : null,
    },
    totals: {
      income: cur.income,
      expense: cur.expense,
      net: cur.net,
      savingsRate: savingsRate(cur.income, cur.net),
    },
    previousTotals: { income: prev.income, expense: prev.expense, net: prev.net },
    changes: {
      income: pctChange(cur.income, prev.income),
      expense: pctChange(cur.expense, prev.expense),
      net: pctChange(cur.net, prev.net),
    },
    series,
    categoryBreakdown: withPercent(categoryRows),
    recent,
    budgets: { ...budgetOverview, items: [...budgetOverview.items].sort((a, b) => b.percentUsed - a.percentUsed).slice(0, 4) },
    goals: goals.slice(0, 3),
  };
}

module.exports = { getDashboard, pctChange, savingsRate, buildSeries, withPercent };
