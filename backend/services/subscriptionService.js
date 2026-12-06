const Recurring = require('../models/Recurring');
const { nextDueDate } = require('./recurringService');
const { round2 } = require('../utils/money');

const DAY = 86400000;
const dayMs = (key) => Date.parse(`${key}T00:00:00Z`);
const keyOf = (d) => new Date(d).toISOString().slice(0, 10);

// Pure.
const annualCost = (amount, frequency) => round2(frequency === 'weekly' ? amount * 52 : frequency === 'monthly' ? amount * 12 : amount);

// Pure. Occurrences from the item's next due date up to `days` after `today`; earlier ones are flagged overdue.
function upcomingOccurrences(item, today, days, cap = 20) {
  const limit = dayMs(today) + days * DAY;
  const out = [];
  let d = new Date(item.nextDueDate);
  while (d.getTime() <= limit && out.length < cap) {
    const date = keyOf(d);
    out.push({ date, overdue: date < today, daysUntilDue: Math.round((dayMs(date) - dayMs(today)) / DAY) });
    d = nextDueDate(d, item.frequency, item.anchorDay);
  }
  return out;
}

async function getSubscriptions(userId, { today = keyOf(new Date()), days = 30 } = {}) {
  const items = await Recurring.find({ user: userId, type: 'expense' }).sort({ nextDueDate: 1 });
  const active = items.filter((i) => i.active);
  const upcoming = [];
  active.forEach((i) => upcomingOccurrences(i, today, days).forEach((o) =>
    upcoming.push({ itemId: i._id, title: i.title, category: i.category, amount: i.amount, frequency: i.frequency, ...o })));
  upcoming.sort((a, b) => a.date.localeCompare(b.date));

  const rows = items.map((i) => ({ _id: i._id, title: i.title, category: i.category, amount: i.amount, frequency: i.frequency, nextDueDate: i.nextDueDate, active: i.active, annualCost: annualCost(i.amount, i.frequency) }))
    .sort((a, b) => Number(b.active) - Number(a.active) || b.annualCost - a.annualCost);
  const annual = round2(active.reduce((s, i) => s + annualCost(i.amount, i.frequency), 0));
  return {
    today, days,
    summary: { activeCount: active.length, monthlyCost: round2(annual / 12), annualCost: annual, upcomingTotal: round2(upcoming.reduce((s, u) => s + u.amount, 0)), overdueCount: upcoming.filter((u) => u.overdue).length },
    upcoming,
    items: rows,
  };
}

module.exports = { annualCost, upcomingOccurrences, getSubscriptions };
