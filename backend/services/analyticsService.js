const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { EXPENSE_CATEGORIES } = require('../utils/constants');
const { monthRange, currentMonthKey, previousMonthKey, monthKeysBack, isMonthInProgress } = require('../utils/dateRange');
const { round2 } = require('../utils/money');
const { buildSeries, pctChange } = require('./dashboardService');

// ---- Pure helpers (unit-tested) ----
// curRows/prevRows: [{ _id: category, total }]. Includes categories that only appeared last month.
function categoryComparison(curRows, prevRows) {
  const cur = Object.fromEntries(curRows.map((r) => [r._id, r.total]));
  const prev = Object.fromEntries(prevRows.map((r) => [r._id, r.total]));
  const total = round2(Object.values(cur).reduce((s, v) => s + v, 0));
  const items = [...new Set([...Object.keys(cur), ...Object.keys(prev)])].map((category) => {
    const t = round2(cur[category] || 0);
    const p = round2(prev[category] || 0);
    return {
      category,
      total: t,
      percent: total > 0 ? round2((t / total) * 100) : 0,
      previousTotal: p,
      change: round2(t - p),
      changePercent: pctChange(t, p),
    };
  });
  items.sort((a, b) => b.total - a.total || b.previousTotal - a.previousTotal);
  return { total, items };
}

const daysInMonth = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

// rows: [{ _id: 'YYYY-MM-DD', total }] -> one entry per day of the month, zero-filled.
function fillDaily(rows, monthKey) {
  const byDay = Object.fromEntries(rows.map((r) => [r._id, r.total]));
  return Array.from({ length: daysInMonth(monthKey) }, (_, i) => {
    const date = `${monthKey}-${String(i + 1).padStart(2, '0')}`;
    return { date, expense: round2(byDay[date] || 0) };
  });
}

const compare = (cur, prev) => ({ current: cur, previous: prev, changePercent: pctChange(cur, prev) });

// ---- Data access ----
async function getAnalytics(userId, { month, months } = {}) {
  const key = month || currentMonthKey();
  const span = [3, 6, 12].includes(Number(months)) ? Number(months) : 6;
  const keys = monthKeysBack(key, span);
  const cur = monthRange(key);
  const prev = monthRange(previousMonthKey(key));
  const start = monthRange(keys[0]).start;
  const expenseIn = (from, to) => ({ user: userId, type: 'expense', date: { $gte: from, $lt: to } });

  const [monthlyRows, curCat, prevCat, dailyRows] = await Promise.all([
    Transaction.aggregate([
      { $match: { user: userId, date: { $gte: start, $lt: cur.end } } },
      { $group: { _id: { month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } }, type: '$type' }, total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([{ $match: expenseIn(cur.start, cur.end) }, { $group: { _id: '$category', total: { $sum: '$amount' } } }]),
    Transaction.aggregate([{ $match: expenseIn(prev.start, prev.end) }, { $group: { _id: '$category', total: { $sum: '$amount' } } }]),
    Transaction.aggregate([
      { $match: expenseIn(cur.start, cur.end) },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } }, total: { $sum: '$amount' } } },
    ]),
  ]);

  const series = buildSeries(monthlyRows, keys, 0).map(({ month: m, income, expense, net }) => ({ month: m, income, expense, net }));
  const c = series[series.length - 1];
  const p = series[series.length - 2];
  const categories = categoryComparison(curCat, prevCat);

  return {
    month: key,
    months: span,
    monthInProgress: isMonthInProgress(key),
    series,
    comparison: { income: compare(c.income, p.income), expense: compare(c.expense, p.expense), net: compare(c.net, p.net) },
    categories,
    highestCategory: categories.items.length && categories.items[0].total > 0 ? categories.items[0] : null,
    daily: fillDaily(dailyRows, key),
  };
}

async function categoryTransactions(userId, category, month) {
  if (!EXPENSE_CATEGORIES.includes(category)) throw new ApiError(400, 'Unknown expense category');
  const range = monthRange(month || currentMonthKey());
  if (!range) throw new ApiError(400, 'month must be YYYY-MM');
  const items = await Transaction.find({ user: userId, type: 'expense', category, date: { $gte: range.start, $lt: range.end } })
    .sort({ date: -1, _id: -1 })
    .limit(200);
  return { category, month: month || currentMonthKey(), total: round2(items.reduce((s, t) => s + t.amount, 0)), count: items.length, items };
}

module.exports = { categoryComparison, fillDaily, daysInMonth, getAnalytics, categoryTransactions };
