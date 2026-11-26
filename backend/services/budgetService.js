const mongoose = require('mongoose');
const Budget = require('../models/Budget');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { monthRange, currentMonthKey } = require('../utils/dateRange');
const { round2 } = require('../utils/money');

const WARNING_AT = 80; // percent

// Pure. Compares in whole paise so 80% / 100% boundaries are exact.
function budgetStatus(spent, limit) {
  const sp = Math.round(spent * 100);
  const lim = Math.round(limit * 100);
  const percentUsed = lim > 0 ? round2((sp / lim) * 100) : 0;
  const status = sp > lim ? 'exceeded' : sp * 100 >= lim * WARNING_AT ? 'warning' : 'ok';
  return { percentUsed, remaining: round2(limit - spent), overBy: round2(Math.max(0, spent - limit)), status };
}

async function getBudgetOverview(userId, month) {
  const key = month || currentMonthKey();
  const range = monthRange(key);
  if (!range) throw new ApiError(400, 'month must be YYYY-MM');
  const [budgets, spentRows] = await Promise.all([
    Budget.find({ user: userId, month: key }).sort({ category: 1 }),
    Transaction.aggregate([
      { $match: { user: userId, type: 'expense', date: { $gte: range.start, $lt: range.end } } },
      { $group: { _id: '$category', total: { $sum: '$amount' } } },
    ]),
  ]);
  const items = budgets.map((b) => {
    const spent = round2(spentRows.find((r) => r._id === b.category)?.total || 0);
    return { _id: b._id, category: b.category, month: b.month, limit: b.limit, spent, ...budgetStatus(spent, b.limit) };
  });
  const budgeted = round2(items.reduce((s, i) => s + i.limit, 0));
  const spent = round2(items.reduce((s, i) => s + i.spent, 0));
  return {
    month: key,
    items,
    totals: { budgeted, spent, remaining: round2(budgeted - spent), percentUsed: budgeted > 0 ? round2((spent / budgeted) * 100) : 0 },
    alerts: { warning: items.filter((i) => i.status === 'warning').length, exceeded: items.filter((i) => i.status === 'exceeded').length },
  };
}

const duplicate = () => new ApiError(409, 'A budget for this category already exists for that month');

async function create(userId, { category, month, limit }) {
  try {
    return await Budget.create({ user: userId, category, month, limit });
  } catch (e) {
    throw e.code === 11000 ? duplicate() : e;
  }
}

async function findOwned(userId, id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  const b = await Budget.findOne({ _id: id, user: userId });
  if (!b) throw new ApiError(404, 'Budget not found');
  return b;
}

async function update(userId, id, body) {
  const b = await findOwned(userId, id);
  ['category', 'month', 'limit'].forEach((k) => body[k] !== undefined && (b[k] = body[k]));
  try {
    return await b.save();
  } catch (e) {
    throw e.code === 11000 ? duplicate() : e;
  }
}

async function remove(userId, id) {
  await (await findOwned(userId, id)).deleteOne();
}

module.exports = { WARNING_AT, budgetStatus, getBudgetOverview, create, update, remove, findOwned };
