const mongoose = require('mongoose');
const Challenge = require('../models/Challenge');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { round2 } = require('../utils/money');

const DAY = 86400000;
const dayMs = (key) => Date.parse(`${key}T00:00:00Z`);
const keyOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const todayKey = () => new Date().toISOString().slice(0, 10);

// Pure. txs: [{ date, category, amount }] (expenses). Category '' counts all spending.
function groupSpendByDate(txs, category = '') {
  const out = {};
  txs.filter((t) => !category || t.category === category).forEach((t) => {
    const k = new Date(t.date).toISOString().slice(0, 10);
    out[k] = round2((out[k] || 0) + t.amount);
  });
  return out;
}

// Pure. Dates are 'YYYY-MM-DD' strings; today is injected.
function challengeProgress(startKey, endKey, spendByDate, today) {
  const totalDays = Math.round((dayMs(endKey) - dayMs(startKey)) / DAY) + 1;
  const status = today < startKey ? 'upcoming' : today > endKey ? 'completed' : 'active';
  const elapsed = status === 'upcoming' ? 0 : Math.min(totalDays, Math.round((dayMs(today) - dayMs(startKey)) / DAY) + 1);

  const days = [];
  let spentTotal = 0, spendDays = 0, longest = 0, run = 0;
  for (let i = 0; i < totalDays; i += 1) {
    const date = keyOf(dayMs(startKey) + i * DAY);
    if (i >= elapsed) { days.push({ date, future: true, spent: 0, noSpend: false }); continue; }
    const spent = spendByDate[date] || 0;
    const noSpend = spent === 0;
    spentTotal = round2(spentTotal + spent);
    if (noSpend) { run += 1; longest = Math.max(longest, run); } else { spendDays += 1; run = 0; }
    days.push({ date, future: false, spent, noSpend });
  }
  return {
    status, totalDays, elapsedDays: elapsed, daysRemaining: totalDays - elapsed,
    noSpendDays: elapsed - spendDays, spendDays, spentTotal,
    currentStreak: run, longestStreak: longest,
    successRate: elapsed > 0 ? round2(((elapsed - spendDays) / elapsed) * 100) : 0,
    succeeded: status === 'completed' && spendDays === 0,
    days,
  };
}

const iso = (d) => d.toISOString().slice(0, 10);

async function list(userId, today = todayKey()) {
  const challenges = await Challenge.find({ user: userId }).sort({ startDate: -1 });
  if (!challenges.length) return [];
  const minStart = new Date(Math.min(...challenges.map((c) => c.startDate)));
  const maxEnd = new Date(Math.max(...challenges.map((c) => c.endDate)) + DAY);
  const txs = await Transaction.find({ user: userId, type: 'expense', date: { $gte: minStart, $lt: maxEnd } }).select('date category amount').lean();
  return challenges.map((c) => ({ ...c.toJSON(), progress: challengeProgress(iso(c.startDate), iso(c.endDate), groupSpendByDate(txs, c.category), today) }));
}

async function findOwned(userId, id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  const c = await Challenge.findOne({ _id: id, user: userId });
  if (!c) throw new ApiError(404, 'Challenge not found');
  return c;
}

const FIELDS = ['title', 'category', 'startDate', 'endDate'];
const pick = (b) => FIELDS.reduce((o, k) => (b[k] !== undefined ? { ...o, [k]: b[k] } : o), {});

const create = (userId, body) => Challenge.create({ ...pick(body), user: userId });
async function update(userId, id, body) { const c = await findOwned(userId, id); c.set(pick(body)); return c.save(); }
async function remove(userId, id) { await (await findOwned(userId, id)).deleteOne(); }

module.exports = { groupSpendByDate, challengeProgress, list, create, update, remove };
