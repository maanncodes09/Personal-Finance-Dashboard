const mongoose = require('mongoose');
const Goal = require('../models/Goal');
const ApiError = require('../utils/ApiError');
const { round2 } = require('../utils/money');

const MILESTONES = [25, 50, 75, 100];
const DAY = 86400000;

// Pure. `now` injectable for tests.
function goalProgress(goal, now = new Date()) {
  const saved = goal.savedAmount || 0;
  const target = goal.targetAmount;
  const rawPercent = target > 0 ? (saved / target) * 100 : 0;
  const percent = round2(Math.min(100, rawPercent));
  const completed = saved >= target;
  const remaining = round2(Math.max(0, target - saved));
  const daysLeft = Math.ceil((new Date(goal.targetDate) - now) / DAY);
  const overdue = !completed && daysLeft < 0;
  const monthsLeft = Math.max(1, Math.round(daysLeft / 30.4375));
  return {
    percent,
    remaining,
    completed,
    overdue,
    daysLeft,
    // Estimate of the monthly saving needed to finish by the target date.
    requiredMonthly: completed || overdue ? null : round2(remaining / monthsLeft),
    milestones: MILESTONES.map((m) => ({ percent: m, reached: rawPercent >= m })),
  };
}

const present = (g) => ({ ...g.toJSON(), progress: goalProgress(g) });

async function list(userId) {
  const goals = await Goal.find({ user: userId });
  const out = goals.map(present);
  return out.sort((a, b) => Number(a.progress.completed) - Number(b.progress.completed) || new Date(a.targetDate) - new Date(b.targetDate));
}

async function findOwned(userId, id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  const g = await Goal.findOne({ _id: id, user: userId });
  if (!g) throw new ApiError(404, 'Goal not found');
  return g;
}

const FIELDS = ['name', 'targetAmount', 'savedAmount', 'targetDate'];
const pick = (src) => FIELDS.reduce((o, k) => (src[k] !== undefined ? { ...o, [k]: src[k] } : o), {});

const create = async (userId, body) => present(await Goal.create({ ...pick(body), user: userId }));

async function update(userId, id, body) {
  const g = await findOwned(userId, id);
  g.set(pick(body));
  return present(await g.save());
}

async function addContribution(userId, id, { amount, note }) {
  const g = await findOwned(userId, id);
  g.contributions.push({ amount, note });
  g.savedAmount = round2(g.savedAmount + amount);
  return present(await g.save());
}

async function remove(userId, id) {
  await (await findOwned(userId, id)).deleteOne();
}

// ---- Trade-offs (pure; `now` injectable) ----
const addMonthsUTC = (date, n) => {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last)));
};

// Average monthly contribution over the last 90 days; a young goal is averaged over the months it has existed (1-3).
function averageMonthlyContribution(goal, now = new Date()) {
  const since = now.getTime() - 90 * DAY;
  const sum = (goal.contributions || []).filter((c) => { const t = new Date(c.date).getTime(); return t >= since && t <= now.getTime(); }).reduce((s, c) => s + c.amount, 0);
  const monthsActive = Math.min(3, Math.max(1, Math.ceil((now - new Date(goal.createdAt || now)) / (30.4375 * DAY))));
  return round2(sum / monthsActive);
}

function estimateCompletion(remaining, monthly, now = new Date()) {
  if (remaining <= 0) return { completed: true, months: 0, date: null };
  if (!(monthly > 0)) return { completed: false, months: null, date: null };
  const months = Math.ceil(remaining / monthly);
  return { completed: false, months, date: addMonthsUTC(now, months).toISOString().slice(0, 10) };
}

function tradeOff(goal, change = 1000, now = new Date()) {
  const remaining = round2(Math.max(0, goal.targetAmount - (goal.savedAmount || 0)));
  const target = new Date(goal.targetDate);
  const current = averageMonthlyContribution(goal, now);
  const scenario = (label, monthly) => {
    const m = round2(Math.max(0, monthly));
    const est = estimateCompletion(remaining, m, now);
    return { label, monthly: m, months: est.months, date: est.date, daysVsTarget: est.date ? Math.round((Date.parse(`${est.date}T00:00:00Z`) - target.getTime()) / DAY) : null };
  };
  const scenarios = [scenario('At your current pace', current), scenario(`Save ${round2(change)} more a month`, current + change)];
  if (current - change > 0) scenarios.push(scenario(`Save ${round2(change)} less a month`, current - change));
  const required = goalProgress(goal, now).requiredMonthly;
  if (required !== null) scenarios.push(scenario('Needed to hit the target date', required));
  const milestones = MILESTONES.filter((pct) => pct < 100).map((pct) => {
    const needed = round2(goal.targetAmount * (pct / 100) - (goal.savedAmount || 0));
    return { percent: pct, reached: needed <= 0, ...estimateCompletion(needed, current, now) };
  });
  return { completed: remaining === 0, remaining, currentMonthly: current, targetDate: target.toISOString().slice(0, 10), scenarios, milestones, estimate: true };
}

async function getTradeOff(userId, id, change) {
  return tradeOff(await findOwned(userId, id), change);
}

module.exports = { MILESTONES, goalProgress, averageMonthlyContribution, estimateCompletion, tradeOff, getTradeOff, addMonthsUTC, list, create, update, addContribution, remove, findOwned };
