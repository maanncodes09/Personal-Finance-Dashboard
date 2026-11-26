const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { dayRange } = require('../utils/dateRange');
const { round2 } = require('../utils/money');

const SORT_FIELDS = ['date', 'amount', 'createdAt'];
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Pure: builds a user-scoped Mongo filter from query params.
function buildFilter(userId, q = {}) {
  const filter = { user: userId };
  if (q.type) filter.type = q.type;
  if (q.category) filter.category = q.category;
  if (q.paymentMethod) filter.paymentMethod = q.paymentMethod;
  if (q.search) {
    const rx = new RegExp(escapeRegex(String(q.search).trim()), 'i');
    filter.$or = [{ description: rx }, { category: rx }];
  }
  if (q.from || q.to) {
    const range = dayRange(q.from, q.to);
    if (!range) throw new ApiError(400, 'Invalid date range');
    filter.date = {};
    if (range.start) filter.date.$gte = range.start;
    if (range.end) filter.date.$lt = range.end;
  }
  return filter;
}

function buildSort(q = {}) {
  const field = SORT_FIELDS.includes(q.sortBy) ? q.sortBy : 'date';
  const dir = q.order === 'asc' ? 1 : -1;
  return field === 'date' ? { date: dir, _id: dir } : { [field]: dir, date: -1, _id: -1 };
}

// Totals for everything matching the filter (not just the current page).
async function summarize(filter) {
  if (!filter || !filter.user) throw new Error('summarize requires a user-scoped filter'); // defence in depth
  const rows = await Transaction.aggregate([
    { $match: filter },
    { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  const get = (t) => rows.find((r) => r._id === t) || { total: 0, count: 0 };
  const income = round2(get('income').total);
  const expense = round2(get('expense').total);
  return { totalIncome: income, totalExpense: expense, net: round2(income - expense), count: get('income').count + get('expense').count };
}

async function list(userId, q = {}) {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 10));
  const filter = buildFilter(userId, q);
  const [items, summary] = await Promise.all([
    Transaction.find(filter).sort(buildSort(q)).skip((page - 1) * limit).limit(limit),
    summarize(filter),
  ]);
  return {
    items,
    summary,
    pagination: { page, limit, total: summary.count, pages: Math.max(1, Math.ceil(summary.count / limit)) },
  };
}

async function findOwned(userId, id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  const tx = await Transaction.findOne({ _id: id, user: userId });
  if (!tx) throw new ApiError(404, 'Transaction not found');
  return tx;
}

const FIELDS = ['type', 'amount', 'category', 'description', 'date', 'paymentMethod', 'isRecurring'];
const pick = (src) => FIELDS.reduce((o, k) => (src[k] !== undefined ? { ...o, [k]: src[k] } : o), {});

const create = (userId, body) => Transaction.create({ ...pick(body), user: userId });

async function update(userId, id, body) {
  const tx = await findOwned(userId, id);
  tx.set(pick(body)); // save() runs validators with merged type+category
  return tx.save();
}

async function remove(userId, id) {
  const tx = await findOwned(userId, id);
  await tx.deleteOne();
}

module.exports = { buildFilter, buildSort, summarize, list, findOwned, create, update, remove };
