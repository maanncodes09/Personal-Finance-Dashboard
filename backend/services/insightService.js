const { getAnalytics } = require('./analyticsService');
const { getBudgetOverview } = require('./budgetService');
const { round2 } = require('../utils/money');
const { isMonthInProgress } = require('../utils/dateRange');

// Rule thresholds (documented in TECHNICAL_DOCUMENTATION.md)
const CATEGORY_CHANGE_PCT = 20;
const MIN_CATEGORY_DIFF = 500; // rupees; ignore small swings
const OVERALL_CHANGE_PCT = 10;
const SAVINGS_TARGET_PCT = 20; // common rule of thumb, not advice
const MAX_INSIGHTS = 8;

const inr = (n) => `₹${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;
const ORDER = { danger: 0, warning: 1, positive: 2, info: 3 };

// Pure. Every insight carries the numbers it is based on in `data`.
// monthInProgress: the month is not over, so a fall against last month's full total says nothing; only rises are reported.
function generateInsights({ comparison, categories, budgets = [], monthInProgress = false }) {
  const income = comparison.income.current;
  const expense = comparison.expense.current;
  if (income === 0 && expense === 0) return [];

  const out = [];
  const add = (id, type, title, detail, data) => out.push({ id, type, title, detail, data });

  // Highest-spending category
  const top = categories.items[0];
  if (expense > 0 && top && top.total > 0) {
    add('top-category', 'info', `${top.category} is your biggest expense`,
      `${inr(top.total)}, which is ${top.percent}% of this month's spending.`, { category: top.category, total: top.total, percent: top.percent });
  }

  // Overall spending change
  const ec = comparison.expense;
  if (ec.previous > 0 && ec.changePercent !== null) {
    if (ec.changePercent >= OVERALL_CHANGE_PCT) {
      add('expense-up', 'warning', `Spending is up ${ec.changePercent}% on last month`, `${inr(ec.current)} versus ${inr(ec.previous)}.`, ec);
    } else if (!monthInProgress && ec.changePercent <= -OVERALL_CHANGE_PCT) {
      add('expense-down', 'positive', `Spending is down ${Math.abs(ec.changePercent)}% on last month`, `${inr(ec.current)} versus ${inr(ec.previous)}.`, ec);
    }
  }

  // Category swings (largest absolute change first, at most 2 each way)
  const swings = categories.items.filter((c) => Math.abs(c.change) >= MIN_CATEGORY_DIFF);
  swings.filter((c) => c.previousTotal > 0 && c.changePercent >= CATEGORY_CHANGE_PCT)
    .sort((a, b) => b.change - a.change).slice(0, 2)
    .forEach((c) => add(`cat-up-${c.category}`, 'warning', `${c.category} spending rose ${c.changePercent}%`,
      `Up ${inr(c.change)} to ${inr(c.total)} from ${inr(c.previousTotal)}.`, c));
  swings.filter((c) => c.previousTotal === 0 && c.total > 0)
    .sort((a, b) => b.total - a.total).slice(0, 1)
    .forEach((c) => add(`cat-new-${c.category}`, 'info', `New spending on ${c.category}`, `${inr(c.total)} this month, nothing last month.`, c));
  if (!monthInProgress) {
    swings.filter((c) => c.previousTotal > 0 && c.changePercent <= -CATEGORY_CHANGE_PCT)
      .sort((a, b) => a.change - b.change).slice(0, 2)
      .forEach((c) => (c.total === 0
        ? add(`cat-down-${c.category}`, 'positive', `No ${c.category} spending this month`, `Down from ${inr(c.previousTotal)} last month.`, c)
        : add(`cat-down-${c.category}`, 'positive', `${c.category} spending fell ${Math.abs(c.changePercent)}%`,
          `Down ${inr(c.change)} to ${inr(c.total)} from ${inr(c.previousTotal)}.`, c)));
  }

  // Budgets
  budgets.filter((b) => b.status === 'exceeded').forEach((b) =>
    add(`budget-over-${b.category}`, 'danger', `${b.category} is over budget`, `${inr(b.spent)} spent against a ${inr(b.limit)} limit, ${inr(b.overBy)} over.`, b));
  budgets.filter((b) => b.status === 'warning').forEach((b) =>
    add(`budget-warn-${b.category}`, 'warning', `${b.category} budget is ${b.percentUsed}% used`, `${inr(b.remaining)} left of ${inr(b.limit)}.`, b));

  // Savings
  const net = round2(income - expense);
  if (income > 0) {
    const rate = round2((net / income) * 100);
    if (net < 0) {
      add('overspend', 'danger', 'You spent more than you earned', `Expenses exceeded income by ${inr(net)} this month.`, { income, expense, net });
    } else if (rate >= SAVINGS_TARGET_PCT) {
      add('savings-good', 'positive', `You saved ${rate}% of your income`, `${inr(net)} set aside. A common rule of thumb is ${SAVINGS_TARGET_PCT}% or more.`, { income, net, rate });
    } else {
      add('savings-low', 'info', `Your savings rate is ${rate}%`, `${inr(net)} saved. A common rule of thumb is ${SAVINGS_TARGET_PCT}% or more.`, { income, net, rate });
    }
  } else {
    add('no-income', 'info', 'No income recorded this month', 'Add your income to see your savings rate.', { expense });
  }

  return out.sort((a, b) => ORDER[a.type] - ORDER[b.type]).slice(0, MAX_INSIGHTS);
}

async function getInsights(userId, month) {
  const [analytics, budgetOverview] = await Promise.all([getAnalytics(userId, { month, months: 3 }), getBudgetOverview(userId, month)]);
  const insights = generateInsights({ comparison: analytics.comparison, categories: analytics.categories, budgets: budgetOverview.items, monthInProgress: isMonthInProgress(analytics.month) });
  return { month: analytics.month, sufficient: insights.length > 0, insights };
}

module.exports = { generateInsights, getInsights, CATEGORY_CHANGE_PCT, MIN_CATEGORY_DIFF, OVERALL_CHANGE_PCT, SAVINGS_TARGET_PCT };
