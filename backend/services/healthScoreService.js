const Transaction = require('../models/Transaction');
const { monthRange, currentMonthKey, isMonthInProgress } = require('../utils/dateRange');
const { round2 } = require('../utils/money');
const { getAnalytics } = require('./analyticsService');
const { getBudgetOverview } = require('./budgetService');
const goalService = require('./goalService');

// Transparent weights (sum = 100). Components without data are excluded and the score is re-normalised.
const WEIGHTS = { savings: 30, budget: 25, incomeExpense: 20, pattern: 10, goals: 15 };
const MIN_TRANSACTIONS = 5;
const DISCLAIMER = 'An educational indicator based on your recorded data. It is not professional financial advice.';
const clamp01 = (x) => Math.max(0, Math.min(1, x));

const band = (score) => (score >= 80 ? 'Strong' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Needs attention');

// Pure. See TECHNICAL_DOCUMENTATION.md for the rules.
function computeHealthScore({ income = 0, expense = 0, transactionCount = 0, budgets = [], goals = [], topCategoryPercent = null, previousExpense = 0, monthInProgress = false }) {
  const components = [];
  const add = (key, label, available, fraction, explanation) =>
    components.push({ key, label, max: WEIGHTS[key], available, points: available ? round2(clamp01(fraction) * WEIGHTS[key]) : 0, explanation });

  // 1. Savings rate: 20% or more earns full marks.
  if (income > 0) {
    const rate = ((income - expense) / income) * 100;
    add('savings', 'Savings rate', true, rate / 20, `You saved ${round2(rate)}% of income. 20% or more earns full points.`);
  } else add('savings', 'Savings rate', false, 0, 'Not counted: no income recorded this month.');

  // 2. Budget adherence: within budget = 1, nearing limit = 0.75, exceeded = 0.
  if (budgets.length > 0) {
    const val = { ok: 1, warning: 0.75, exceeded: 0 };
    const frac = budgets.reduce((s, b) => s + val[b.status], 0) / budgets.length;
    const over = budgets.filter((b) => b.status === 'exceeded').length;
    add('budget', 'Budget adherence', true, frac, `${budgets.length - over} of ${budgets.length} budgets within limit.`);
  } else add('budget', 'Budget adherence', false, 0, 'Not counted: no budgets set for this month.');

  // 3. Income-to-expense: spending at or below 50% of income is full marks; at or above 100% is zero.
  if (income > 0) {
    const ratio = expense / income;
    add('incomeExpense', 'Income vs expenses', true, (1 - ratio) / 0.5, `You spent ${round2(ratio * 100)}% of what you earned. 50% or less earns full points.`);
  } else add('incomeExpense', 'Income vs expenses', false, 0, 'Not counted: no income recorded this month.');

  // 4. Spending pattern: category concentration and change from last month (average of available checks).
  const subs = [];
  const notes = [];
  if (expense > 0 && topCategoryPercent !== null) {
    subs.push(clamp01((80 - topCategoryPercent) / 30));
    notes.push(`top category is ${topCategoryPercent}% of spending (50% or less is best)`);
  }
  // An unfinished month would look better than it is when compared with last month's full total, so skip that check.
  if (expense > 0 && previousExpense > 0 && !monthInProgress) {
    const change = ((expense - previousExpense) / previousExpense) * 100;
    subs.push(clamp01(1 - change / 50));
    notes.push(`spending ${change >= 0 ? 'up' : 'down'} ${Math.abs(round2(change))}% on last month`);
  }
  if (subs.length) add('pattern', 'Spending pattern', true, subs.reduce((a, b) => a + b, 0) / subs.length, `${notes.join('; ')}.`);
  else add('pattern', 'Spending pattern', false, 0, 'Not counted: not enough spending history yet.');

  // 5. Goal progress: average progress across goals.
  if (goals.length > 0) {
    const avg = goals.reduce((s, g) => s + Math.min(100, g.progress.percent), 0) / goals.length;
    add('goals', 'Savings goal progress', true, avg / 100, `Average progress across ${goals.length} goal${goals.length === 1 ? '' : 's'} is ${round2(avg)}%.`);
  } else add('goals', 'Savings goal progress', false, 0, 'Not counted: no savings goals yet.');

  const available = components.filter((c) => c.available);
  if ((income === 0 && transactionCount < MIN_TRANSACTIONS) || available.length < 2) {
    return { sufficient: false, score: null, band: null, components, disclaimer: DISCLAIMER,
      reason: 'Not enough data yet. Record income and a few transactions for this month to see your score.' };
  }
  const score = Math.round((available.reduce((s, c) => s + c.points, 0) / available.reduce((s, c) => s + c.max, 0)) * 100);
  return { sufficient: true, score, band: band(score), components, disclaimer: DISCLAIMER };
}

async function getHealthScore(userId, month) {
  const key = month || currentMonthKey();
  const range = monthRange(key);
  const [analytics, budgetOverview, goals, count] = await Promise.all([
    getAnalytics(userId, { month: key, months: 3 }),
    getBudgetOverview(userId, key),
    goalService.list(userId),
    Transaction.countDocuments({ user: userId, date: { $gte: range.start, $lt: range.end } }),
  ]);
  const top = analytics.categories.items[0];
  const result = computeHealthScore({
    income: analytics.comparison.income.current,
    expense: analytics.comparison.expense.current,
    previousExpense: analytics.comparison.expense.previous,
    transactionCount: count,
    budgets: budgetOverview.items,
    goals,
    topCategoryPercent: top && top.total > 0 ? top.percent : null,
    monthInProgress: isMonthInProgress(key),
  });
  return { month: key, ...result };
}

module.exports = { WEIGHTS, computeHealthScore, getHealthScore };
