const ApiError = require('../utils/ApiError');
const { EXPENSE_CATEGORIES } = require('../utils/constants');
const { currentMonthKey } = require('../utils/dateRange');
const { round2 } = require('../utils/money');
const { budgetStatus, getBudgetOverview } = require('./budgetService');
const goalService = require('./goalService');
const { getBaseline } = require('./simulatorService');

// Pure. Reports facts and the effect on budgets and goals; it does not tell the user whether to buy.
function evaluatePurchase({ price, category, budget = null, avgMonthlySurplus = 0, hasHistory = false, goal = null }) {
  const impacts = [];
  const add = (key, level, text, data) => impacts.push({ key, level, text, data });
  const inr = (n) => `₹${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;

  if (budget) {
    const after = budgetStatus(budget.spent + price, budget.limit);
    const text = after.status === 'exceeded'
      ? `This would put ${category} ${inr(after.overBy)} over its ${inr(budget.limit)} budget (${after.percentUsed}% used).`
      : after.status === 'warning'
        ? `This would bring ${category} to ${after.percentUsed}% of its budget, leaving ${inr(after.remaining)}.`
        : `${category} budget would be ${after.percentUsed}% used, leaving ${inr(after.remaining)}.`;
    add('budget', after.status === 'exceeded' ? 'concern' : after.status === 'warning' ? 'caution' : 'ok', text, { before: { spent: budget.spent, remaining: budget.remaining }, after });
  } else {
    add('budget', 'info', `You have no ${category} budget this month, so there is no limit to compare against.`, null);
  }

  if (hasHistory) {
    if (avgMonthlySurplus > 0) {
      const months = round2(price / avgMonthlySurplus);
      add('surplus', months > 1 ? 'caution' : 'ok',
        `Your average monthly surplus is ${inr(avgMonthlySurplus)}; this costs ${months} month${months === 1 ? '' : 's'} of it.`, { avgMonthlySurplus, months });
    } else {
      add('surplus', 'concern', 'Your recent months show no surplus (spending was at or above income), so this would come from savings or debt.', { avgMonthlySurplus });
    }
  } else {
    add('surplus', 'info', 'There is not enough history yet to compare this with your usual monthly surplus.', null);
  }

  if (goal && !goal.progress.completed) {
    const delay = avgMonthlySurplus > 0 ? round2(price / avgMonthlySurplus) : null;
    add('goal', delay !== null && delay > 1 ? 'caution' : 'info',
      delay !== null
        ? `If paid from money that would have gone to "${goal.name}", it could be delayed by roughly ${delay} month${delay === 1 ? '' : 's'}. ${inr(goal.progress.remaining)} is still to go.`
        : `"${goal.name}" still needs ${inr(goal.progress.remaining)}; without a monthly surplus this purchase would not help.`,
      { goal: goal.name, remaining: goal.progress.remaining, delayMonths: delay });
  }

  const verdict = impacts.some((i) => i.level === 'concern') ? 'stretch' : impacts.some((i) => i.level === 'caution') ? 'review' : 'comfortable';
  return { price, category, verdict, impacts, note: 'Estimates from your recorded data, not financial advice.' };
}

async function checkPurchase(userId, { price, category }) {
  if (!EXPENSE_CATEGORIES.includes(category)) throw new ApiError(400, 'Choose an expense category');
  const month = currentMonthKey();
  const [overview, baseline, goals] = await Promise.all([getBudgetOverview(userId, month), getBaseline(userId), goalService.list(userId)]);
  return evaluatePurchase({
    price, category,
    budget: overview.items.find((i) => i.category === category) || null,
    avgMonthlySurplus: baseline.net,
    hasHistory: baseline.monthsWithData > 0,
    goal: goals.find((g) => !g.progress.completed) || null, // list() is ordered by completion then target date
  });
}

module.exports = { evaluatePurchase, checkPurchase };
