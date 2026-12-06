const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { monthRange, currentMonthKey } = require('../utils/dateRange');
const todayUtc = () => new Date().toISOString().slice(0, 10);
const { round2 } = require('../utils/money');
const { fillDaily } = require('./analyticsService');

// Pure. 0 = no spending; 1-4 scale linearly against the month's highest day.
const levelFor = (expense, max) => (expense <= 0 || max <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((expense / max) * 4))));

// Pure. Monday-first weeks; days outside the month are null.
// todayKey: days after it have not happened yet, so they are shown as upcoming and not counted as no-spend days.
function buildCalendar(daily, monthKey, todayKey = '9999-12-31') {
  const max = Math.max(0, ...daily.map((d) => d.expense));
  const offset = (new Date(`${monthKey}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells = [...Array(offset).fill(null), ...daily.map((d) => ({ date: d.date, day: Number(d.date.slice(8)), expense: d.expense, level: levelFor(d.expense, max), future: d.date > todayKey }))];
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const total = round2(daily.reduce((s, d) => s + d.expense, 0));
  const spendDays = daily.filter((d) => d.expense > 0).length;
  const elapsed = daily.filter((d) => d.date <= todayKey).length;
  const peak = daily.find((d) => d.expense === max && max > 0) || null;
  return { weeks, max, total, spendDays, noSpendDays: elapsed - spendDays, peak };
}

async function getHeatmap(userId, month, today = todayUtc()) {
  const key = month || currentMonthKey();
  const range = monthRange(key);
  if (!range) throw new ApiError(400, 'month must be YYYY-MM');
  const rows = await Transaction.aggregate([
    { $match: { user: userId, type: 'expense', date: { $gte: range.start, $lt: range.end } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } }, total: { $sum: '$amount' } } },
  ]);
  return { month: key, ...buildCalendar(fillDaily(rows, key), key, today) };
}

module.exports = { levelFor, buildCalendar, getHeatmap };
