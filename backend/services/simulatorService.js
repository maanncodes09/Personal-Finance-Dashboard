const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { EXPENSE_CATEGORIES } = require('../utils/constants');
const { monthRange, currentMonthKey, previousMonthKey, monthKeysBack } = require('../utils/dateRange');
const { round2 } = require('../utils/money');

const CHANGE_TYPES = ['reduce_category', 'increase_income', 'add_expense'];

// ---- Pure ----
// rows: [{ _id: { month, type, category }, total }]. Averages are over the months in the window that have any data.
function buildBaseline(rows, keys) {
  const monthsWithData = keys.filter((k) => rows.some((r) => r._id.month === k)).length;
  if (monthsWithData === 0) return { monthsWithData: 0, income: 0, expense: 0, net: 0, categories: {} };
  const avg = (filter) => round2(rows.filter(filter).reduce((s, r) => s + r.total, 0) / monthsWithData);
  // Sum first, divide and round once (rounding each month's share drifts, e.g. 3 x 1666.67 = 5000.01).
  const totals = {};
  rows.filter((r) => r._id.type === 'expense').forEach((r) => { totals[r._id.category] = (totals[r._id.category] || 0) + r.total; });
  const categories = Object.fromEntries(Object.entries(totals).map(([c, t]) => [c, round2(t / monthsWithData)]));
  const income = avg((r) => r._id.type === 'income');
  const expense = avg((r) => r._id.type === 'expense');
  return { monthsWithData, income, expense, net: round2(income - expense), categories };
}

// Pure. All results are estimates built on the baseline averages.
function simulate(baseline, changes, months) {
  if (baseline.monthsWithData === 0) {
    return { sufficient: false, reason: 'Not enough history yet. Record income and expenses for at least one full previous month.' };
  }
  const remaining = { ...baseline.categories }; // so two cuts to one category cannot exceed what is spent
  let income = baseline.income;
  let expense = baseline.expense;
  const applied = changes.map((c) => {
    if (c.type === 'reduce_category') {
      const available = remaining[c.category] || 0;
      const cut = round2(Math.min(c.amount, available));
      remaining[c.category] = round2(available - cut);
      expense = round2(expense - cut);
      return { ...c, applied: cut, capped: cut < c.amount };
    }
    if (c.type === 'increase_income') { income = round2(income + c.amount); return { ...c, applied: c.amount, capped: false }; }
    expense = round2(expense + c.amount);
    return { ...c, applied: c.amount, capped: false };
  });
  const net = round2(income - expense);
  const monthlyImpact = round2(net - baseline.net);
  return {
    sufficient: true,
    estimate: true,
    months,
    basedOnMonths: baseline.monthsWithData,
    baseline: { income: baseline.income, expense: baseline.expense, net: baseline.net },
    scenario: { income, expense, net },
    changes: applied,
    monthlyImpact,
    projection: { baseline: round2(baseline.net * months), scenario: round2(net * months), difference: round2(monthlyImpact * months) },
  };
}

// ---- Data ----
async function getBaseline(userId, now = new Date()) {
  const keys = monthKeysBack(previousMonthKey(currentMonthKey(now)), 3);
  const rows = await Transaction.aggregate([
    { $match: { user: userId, date: { $gte: monthRange(keys[0]).start, $lt: monthRange(currentMonthKey(now)).start } } },
    { $group: { _id: { month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } }, type: '$type', category: '$category' }, total: { $sum: '$amount' } } },
  ]);
  return buildBaseline(rows, keys);
}

async function runSimulation(userId, { changes, months }) {
  changes.forEach((c) => {
    if (!CHANGE_TYPES.includes(c.type)) throw new ApiError(400, 'Unknown change type');
    if (c.type === 'reduce_category' && !EXPENSE_CATEGORIES.includes(c.category)) throw new ApiError(400, 'Choose an expense category to reduce');
  });
  return simulate(await getBaseline(userId), changes, months || 12);
}

module.exports = { CHANGE_TYPES, buildBaseline, simulate, getBaseline, runSimulation };
