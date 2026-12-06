process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const Challenge = require('../models/Challenge');
const { buildBaseline, simulate } = require('../services/simulatorService');
const { groupSpendByDate, challengeProgress } = require('../services/challengeService');
const { annualCost, upcomingOccurrences } = require('../services/subscriptionService');
const { evaluatePurchase } = require('../services/purchaseService');

const row = (month, type, category, total) => ({ _id: { month, type, category }, total });
const KEYS = ['2026-08', '2026-09', '2026-10'];

describe('baseline and what-if simulator', () => {
  const rows = [
    row('2026-08', 'income', 'Salary', 30000), row('2026-09', 'income', 'Salary', 30000), row('2026-10', 'income', 'Salary', 30000),
    row('2026-08', 'expense', 'Shopping', 3000), row('2026-09', 'expense', 'Shopping', 3000), row('2026-10', 'expense', 'Shopping', 6000),
    row('2026-08', 'expense', 'Food', 5000), row('2026-09', 'expense', 'Food', 5000), row('2026-10', 'expense', 'Food', 5000),
  ];
  const base = buildBaseline(rows, KEYS);

  test('baseline averages over months with data', () => {
    expect(base).toMatchObject({ monthsWithData: 3, income: 30000, expense: 9000, net: 21000 });
    expect(base.categories).toEqual({ Shopping: 4000, Food: 5000 });
  });
  test('baseline divides by months that have data, not by 3', () => {
    const b = buildBaseline([row('2026-10', 'income', 'Salary', 9000), row('2026-10', 'expense', 'Food', 3000)], KEYS);
    expect(b).toMatchObject({ monthsWithData: 1, income: 9000, expense: 3000, net: 6000 });
  });
  test('no history is insufficient', () => {
    expect(buildBaseline([], KEYS).monthsWithData).toBe(0);
    expect(simulate(buildBaseline([], KEYS), [{ type: 'increase_income', amount: 1 }], 12).sufficient).toBe(false);
  });
  test('reducing shopping by 2000 adds 2000 a month and 24000 over 12 months', () => {
    const r = simulate(base, [{ type: 'reduce_category', category: 'Shopping', amount: 2000 }], 12);
    expect(r).toMatchObject({ sufficient: true, estimate: true, monthlyImpact: 2000 });
    expect(r.projection).toEqual({ baseline: 21000 * 12, scenario: 23000 * 12, difference: 24000 });
    expect(r.changes[0].capped).toBe(false);
  });
  test('a cut larger than the category average is capped', () => {
    const r = simulate(base, [{ type: 'reduce_category', category: 'Shopping', amount: 9000 }], 6);
    expect(r.changes[0]).toMatchObject({ applied: 4000, capped: true });
    expect(r.monthlyImpact).toBe(4000);
  });
  test('two cuts to one category share the same ceiling', () => {
    const r = simulate(base, [{ type: 'reduce_category', category: 'Shopping', amount: 3000 }, { type: 'reduce_category', category: 'Shopping', amount: 3000 }], 1);
    expect(r.monthlyImpact).toBe(4000);
  });
  test('income increase and extra expense net out', () => {
    const r = simulate(base, [{ type: 'increase_income', amount: 5000 }, { type: 'add_expense', amount: 1500 }], 12);
    expect(r.monthlyImpact).toBe(3500);
    expect(r.scenario.net).toBe(base.net + 3500);
  });
});

describe('no-spend challenge', () => {
  const spend = { '2026-11-02': 250, '2026-11-05': 100 };
  test('upcoming', () => {
    const p = challengeProgress('2026-12-01', '2026-12-07', {}, '2026-11-20');
    expect(p).toMatchObject({ status: 'upcoming', elapsedDays: 0, totalDays: 7, daysRemaining: 7, succeeded: false });
    expect(p.days.every((d) => d.future)).toBe(true);
  });
  test('active: streaks and counts include today as no-spend so far', () => {
    const p = challengeProgress('2026-11-01', '2026-11-10', spend, '2026-11-07');
    expect(p).toMatchObject({ status: 'active', elapsedDays: 7, spendDays: 2, noSpendDays: 5, spentTotal: 350, currentStreak: 2, longestStreak: 2, successRate: 71.43 });
  });
  test('completed with no spending succeeds', () => {
    const p = challengeProgress('2026-11-01', '2026-11-03', {}, '2026-11-09');
    expect(p).toMatchObject({ status: 'completed', elapsedDays: 3, succeeded: true, longestStreak: 3, successRate: 100 });
  });
  test('completed with a slip does not succeed', () => {
    expect(challengeProgress('2026-11-01', '2026-11-03', { '2026-11-02': 50 }, '2026-11-09').succeeded).toBe(false);
  });
  test('single-day challenge on its own day', () => {
    expect(challengeProgress('2026-11-07', '2026-11-07', {}, '2026-11-07')).toMatchObject({ status: 'active', totalDays: 1, elapsedDays: 1, currentStreak: 1 });
  });
  test('groupSpendByDate filters by category and sums per day', () => {
    const txs = [{ date: '2026-11-02T00:00:00Z', category: 'Food', amount: 100 }, { date: '2026-11-02T00:00:00Z', category: 'Shopping', amount: 50.5 }];
    expect(groupSpendByDate(txs, '')).toEqual({ '2026-11-02': 150.5 });
    expect(groupSpendByDate(txs, 'Food')).toEqual({ '2026-11-02': 100 });
  });
  test('model: end before start and over-long challenges are rejected', async () => {
    const base = { user: new mongoose.Types.ObjectId(), title: 'Dry month', startDate: new Date('2026-11-01'), endDate: new Date('2026-11-30') };
    await expect(new Challenge(base).validate()).resolves.toBeUndefined();
    await expect(new Challenge({ ...base, endDate: new Date('2026-10-01') }).validate()).rejects.toThrow(/on or after/);
    await expect(new Challenge({ ...base, endDate: new Date('2028-01-01') }).validate()).rejects.toThrow(/366/);
    await expect(new Challenge({ ...base, category: 'Salary' }).validate()).rejects.toThrow();
  });
});

describe('subscriptions', () => {
  test('annual cost by frequency', () => {
    expect(annualCost(199, 'monthly')).toBe(2388);
    expect(annualCost(10, 'weekly')).toBe(520);
    expect(annualCost(1200, 'yearly')).toBe(1200);
  });
  test('upcoming occurrences within the window, monthly', () => {
    const o = upcomingOccurrences({ nextDueDate: new Date('2026-11-25T00:00:00Z'), frequency: 'monthly', anchorDay: 25 }, '2026-11-22', 30);
    expect(o.map((x) => x.date)).toEqual(['2026-11-25']); // next one (25 Dec) is beyond the 30-day window
    expect(o[0]).toMatchObject({ overdue: false, daysUntilDue: 3 });
  });
  test('weekly produces several occurrences and overdue is flagged', () => {
    const o = upcomingOccurrences({ nextDueDate: new Date('2026-11-20T00:00:00Z'), frequency: 'weekly', anchorDay: 20 }, '2026-11-22', 14);
    expect(o.map((x) => x.date)).toEqual(['2026-11-20', '2026-11-27', '2026-12-04']);
    expect(o[0]).toMatchObject({ overdue: true, daysUntilDue: -2 });
  });
});

describe('purchase evaluation', () => {
  const budget = { spent: 3000, limit: 5000, remaining: 2000 };
  const goal = { name: 'Laptop', progress: { completed: false, remaining: 30000 } };
  test('comfortable when it fits the budget and is small versus surplus', () => {
    const r = evaluatePurchase({ price: 500, category: 'Shopping', budget, avgMonthlySurplus: 10000, hasHistory: true });
    expect(r.verdict).toBe('comfortable'); // 3500 of 5000 = 70%
    expect(r.impacts.find((i) => i.key === 'budget').data.after.status).toBe('ok');
  });
  test('exactly 80% of a budget is a caution, so the verdict is review', () => {
    const r = evaluatePurchase({ price: 1000, category: 'Shopping', budget, avgMonthlySurplus: 10000, hasHistory: true });
    expect(r.impacts.find((i) => i.key === 'budget').level).toBe('caution');
    expect(r.verdict).toBe('review');
  });
  test('exceeding the budget is a stretch with the numbers in the text', () => {
    const r = evaluatePurchase({ price: 4000, category: 'Shopping', budget, avgMonthlySurplus: 10000, hasHistory: true });
    expect(r.verdict).toBe('stretch');
    expect(r.impacts.find((i) => i.key === 'budget').text).toMatch(/₹2,000 over/);
  });
  test('price above monthly surplus is a caution and can delay the goal', () => {
    const r = evaluatePurchase({ price: 15000, category: 'Shopping', budget: null, avgMonthlySurplus: 10000, hasHistory: true, goal });
    expect(r.verdict).toBe('review');
    expect(r.impacts.find((i) => i.key === 'goal').data.delayMonths).toBe(1.5);
  });
  test('no surplus is a concern', () => {
    expect(evaluatePurchase({ price: 500, category: 'Food', avgMonthlySurplus: -200, hasHistory: true }).verdict).toBe('stretch');
  });
  test('no history gives informational notes only', () => {
    const r = evaluatePurchase({ price: 500, category: 'Food', hasHistory: false });
    expect(r.verdict).toBe('comfortable');
    expect(r.impacts.every((i) => i.level === 'info')).toBe(true);
  });
  test('always carries the estimate/advice note', () => expect(evaluatePurchase({ price: 1, category: 'Food' }).note).toMatch(/not financial advice/));
});

describe('tools routes: auth and validation', () => {
  test.each([['post', '/api/tools/what-if'], ['get', '/api/tools/challenges'], ['post', '/api/tools/challenges'], ['get', '/api/tools/subscriptions'], ['post', '/api/tools/purchase-check'],
    ['delete', '/api/tools/challenges/507f1f77bcf86cd799439011']])('%s %s requires auth', async (m, url) => {
    expect((await request(app)[m](url)).status).toBe(401);
  });
});
