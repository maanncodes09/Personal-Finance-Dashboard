const mongoose = require('mongoose');
const Recurring = require('../models/Recurring');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { daysInMonth } = require('./analyticsService');
const { round2 } = require('../utils/money');

const DAY = 86400000;
const MAX_CATCH_UP = 24; // occurrences generated per item per run

// Pure, UTC. Month/year steps clamp to the month's last day but keep the anchor day for later months.
function nextDueDate(current, frequency, anchorDay) {
  const d = new Date(current);
  if (frequency === 'weekly') return new Date(d.getTime() + 7 * DAY);
  const y = d.getUTCFullYear() + (frequency === 'yearly' ? 1 : 0);
  const m = frequency === 'yearly' ? d.getUTCMonth() : d.getUTCMonth() + 1;
  const norm = new Date(Date.UTC(y, m, 1));
  const key = `${norm.getUTCFullYear()}-${String(norm.getUTCMonth() + 1).padStart(2, '0')}`;
  return new Date(Date.UTC(norm.getUTCFullYear(), norm.getUTCMonth(), Math.min(anchorDay, daysInMonth(key))));
}

// Cost normalised to a month (weekly uses 52 weeks / 12).
const monthlyEquivalent = (amount, frequency) =>
  round2(frequency === 'weekly' ? (amount * 52) / 12 : frequency === 'yearly' ? amount / 12 : amount);

const endOfUtcDay = (now) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));

const present = (r, now = new Date()) => ({
  ...r.toJSON(),
  monthlyCost: monthlyEquivalent(r.amount, r.frequency),
  daysUntilDue: Math.ceil((r.nextDueDate - new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))) / DAY),
  due: r.active && r.nextDueDate <= endOfUtcDay(now),
});

async function list(userId) {
  const items = (await Recurring.find({ user: userId }).sort({ active: -1, nextDueDate: 1 })).map((r) => present(r));
  const active = items.filter((i) => i.active);
  const sum = (t) => round2(active.filter((i) => i.type === t).reduce((s, i) => s + i.monthlyCost, 0));
  return { items, summary: { monthlyExpense: sum('expense'), monthlyIncome: sum('income'), dueCount: items.filter((i) => i.due).length } };
}

async function findOwned(userId, id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  const r = await Recurring.findOne({ _id: id, user: userId });
  if (!r) throw new ApiError(404, 'Recurring item not found');
  return r;
}

async function create(userId, body) {
  const due = new Date(body.nextDueDate);
  return present(await Recurring.create({
    user: userId, title: body.title, type: body.type || 'expense', amount: body.amount, category: body.category,
    paymentMethod: body.paymentMethod, frequency: body.frequency, nextDueDate: due, anchorDay: due.getUTCDate(),
  }));
}

async function update(userId, id, body) {
  const r = await findOwned(userId, id);
  ['title', 'type', 'amount', 'category', 'paymentMethod', 'frequency', 'active'].forEach((k) => body[k] !== undefined && (r[k] = body[k]));
  if (body.nextDueDate !== undefined) { r.nextDueDate = new Date(body.nextDueDate); r.anchorDay = r.nextDueDate.getUTCDate(); }
  return present(await r.save());
}

async function remove(userId, id) {
  await (await findOwned(userId, id)).deleteOne();
}

// Creates real transactions for occurrences due on or before today (UTC) and advances nextDueDate.
// Each occurrence is claimed atomically (compare-and-set on nextDueDate) so repeated or concurrent runs never duplicate.
async function generateDue(userId, now = new Date()) {
  const cutoff = endOfUtcDay(now);
  const items = await Recurring.find({ user: userId, active: true, nextDueDate: { $lte: cutoff } });
  let created = 0;
  for (const item of items) {
    let current = item.nextDueDate;
    for (let i = 0; i < MAX_CATCH_UP && current <= cutoff; i += 1) {
      const next = nextDueDate(current, item.frequency, item.anchorDay);
      const claimed = await Recurring.findOneAndUpdate(
        { _id: item._id, user: userId, active: true, nextDueDate: current },
        { nextDueDate: next, lastGeneratedAt: now }
      );
      if (!claimed) break; // another run got it
      try {
        await Transaction.create({
          user: userId, type: item.type, amount: item.amount, category: item.category, date: current,
          description: item.title, paymentMethod: item.paymentMethod, isRecurring: true,
        });
        created += 1;
      } catch (e) {
        await Recurring.updateOne({ _id: item._id, user: userId, nextDueDate: next }, { $set: { nextDueDate: current } }); // safe rollback
        throw e;
      }
      current = next;
    }
  }
  return { created };
}

module.exports = { nextDueDate, monthlyEquivalent, endOfUtcDay, list, create, update, remove, generateDue, findOwned };

