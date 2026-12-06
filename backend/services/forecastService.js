const Transaction = require('../models/Transaction');
const Recurring = require('../models/Recurring');
const { monthRange, monthKeysBack, previousMonthKey } = require('../utils/dateRange');
const { round2 } = require('../utils/money');
const { nextDueDate } = require('./recurringService');
const { buildBaseline } = require('./simulatorService');

const DAY = 86400000;
const keyOf = (d) => new Date(d).toISOString().slice(0, 10);
const nextMonthKey = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); };

// Pure. Recurring dates before today (due but not yet generated) are expected "now", i.e. in the current month.
function recurringOccurrences(item, todayKey, horizonEndKey, cap = 60) {
  const out = [];
  let d = new Date(item.nextDueDate);
  while (keyOf(d) < horizonEndKey && out.length < cap) {
    const raw = keyOf(d);
    out.push(raw < todayKey ? todayKey : raw);
    d = nextDueDate(d, item.frequency, item.anchorDay);
  }
  return out;
}

// Pure. Method:
//  - variable income/expense per month = the larger of the recent average (non-recurring transactions) and what is already known for that month;
//  - recurring items are added from their schedule on top (so they are not in the variable average);
//  - the current month only adds what is still expected after today.
function buildForecast({ todayKey, months = 3, startBalance, baseline, currentActual = { income: 0, expense: 0 }, recurring = [], futureTx = [] }) {
  const currentKey = todayKey.slice(0, 7);
  const keys = [currentKey];
  while (keys.length < months + 1) keys.push(nextMonthKey(keys[keys.length - 1]));
  const horizonEndKey = keyOf(monthRange(keys[keys.length - 1]).end);

  if (baseline.monthsWithData === 0 && recurring.length === 0 && futureTx.length === 0) {
    return { sufficient: false, reason: 'Not enough data to forecast. Record at least one full previous month, or add recurring items.' };
  }

  const recurringByMonth = {};
  recurring.forEach((item) => recurringOccurrences(item, todayKey, horizonEndKey).forEach((date) => {
    const k = date.slice(0, 7);
    recurringByMonth[k] = recurringByMonth[k] || { income: 0, expense: 0 };
    recurringByMonth[k][item.type] = round2(recurringByMonth[k][item.type] + item.amount);
  }));
  const futureByMonth = {};
  futureTx.forEach((t) => {
    const k = keyOf(t.date).slice(0, 7);
    futureByMonth[k] = futureByMonth[k] || { income: 0, expense: 0 };
    futureByMonth[k][t.type] = round2(futureByMonth[k][t.type] + t.amount);
  });

  let balance = round2(startBalance);
  const rows = keys.map((month, i) => {
    const already = i === 0 ? currentActual : { income: 0, expense: 0 }; // already inside startBalance
    const known = {
      income: round2(already.income + (futureByMonth[month]?.income || 0)),
      expense: round2(already.expense + (futureByMonth[month]?.expense || 0)),
    };
    const expectedIncome = round2(Math.max(baseline.income, known.income) - already.income);
    const expectedExpense = round2(Math.max(baseline.expense, known.expense) - already.expense);
    const rec = recurringByMonth[month] || { income: 0, expense: 0 };
    const income = round2(expectedIncome + rec.income);
    const expense = round2(expectedExpense + rec.expense);
    const net = round2(income - expense);
    balance = round2(balance + net);
    return { month, partial: i === 0, income, expense, recurringIncome: rec.income, recurringExpense: rec.expense, net, endBalance: balance };
  });

  const lowest = rows.reduce((a, b) => (b.endBalance < a.endBalance ? b : a));
  return {
    sufficient: true,
    estimate: true,
    startBalance: round2(startBalance),
    basedOnMonths: baseline.monthsWithData,
    months: rows,
    lowest: { month: lowest.month, balance: lowest.endBalance },
    // The warning names the first month the projected balance goes below zero.
    warning: (() => { const first = rows.find((r) => r.endBalance < 0); return first ? { month: first.month, balance: first.endBalance } : null; })(),
  };
}

async function getForecast(userId, { today, months } = {}) {
  const todayKey = today || keyOf(new Date());
  const span = Math.min(12, Math.max(1, Number(months) || 3));
  const tomorrow = new Date(Date.parse(`${todayKey}T00:00:00Z`) + DAY);
  const currentKey = todayKey.slice(0, 7);
  const keys = monthKeysBack(previousMonthKey(currentKey), 3);
  const lastKey = (() => { let k = currentKey; for (let i = 0; i < span; i += 1) k = nextMonthKey(k); return k; })();
  const horizonEnd = monthRange(lastKey).end;
  const variable = { isRecurring: { $ne: true } };

  const [balanceRows, baselineRows, currentRows, futureTx, recurring] = await Promise.all([
    Transaction.aggregate([{ $match: { user: userId, date: { $lt: tomorrow } } }, { $group: { _id: '$type', total: { $sum: '$amount' } } }]),
    Transaction.aggregate([
      { $match: { user: userId, ...variable, date: { $gte: monthRange(keys[0]).start, $lt: monthRange(currentKey).start } } },
      { $group: { _id: { month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } }, type: '$type', category: '$category' }, total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([{ $match: { user: userId, ...variable, date: { $gte: monthRange(currentKey).start, $lt: tomorrow } } }, { $group: { _id: '$type', total: { $sum: '$amount' } } }]),
    Transaction.find({ user: userId, date: { $gte: tomorrow, $lt: horizonEnd } }).select('date type amount').lean(),
    Recurring.find({ user: userId, active: true }).lean(),
  ]);
  const sum = (rows, t) => rows.find((r) => r._id === t)?.total || 0;
  return {
    todayKey,
    ...buildForecast({
      todayKey, months: span,
      startBalance: sum(balanceRows, 'income') - sum(balanceRows, 'expense'),
      baseline: buildBaseline(baselineRows, keys),
      currentActual: { income: round2(sum(currentRows, 'income')), expense: round2(sum(currentRows, 'expense')) },
      recurring, futureTx,
    }),
  };
}

module.exports = { recurringOccurrences, buildForecast, getForecast };
