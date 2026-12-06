process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const Budget = require('../models/Budget');
const Goal = require('../models/Goal');
const { budgetStatus } = require('../services/budgetService');
const { goalProgress } = require('../services/goalService');

const uid = new mongoose.Types.ObjectId();

describe('budgetStatus', () => {
  test('ok below 80%', () => expect(budgetStatus(7999, 10000).status).toBe('ok'));
  test('warning at exactly 80%', () => expect(budgetStatus(8000, 10000)).toMatchObject({ status: 'warning', percentUsed: 80, remaining: 2000 }));
  test('exactly 100% is warning, not exceeded', () => expect(budgetStatus(10000, 10000).status).toBe('warning'));
  test('exceeded just over 100% with overBy', () => {
    const r = budgetStatus(10000.01, 10000);
    expect(r.status).toBe('exceeded');
    expect(r.overBy).toBe(0.01);
    expect(r.remaining).toBe(-0.01);
  });
  test('no spend', () => expect(budgetStatus(0, 500)).toMatchObject({ status: 'ok', percentUsed: 0, remaining: 500, overBy: 0 }));
  test('decimal amounts hit the 80% boundary exactly', () => expect(budgetStatus(240, 300).status).toBe('warning'));
});

describe('goalProgress', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const g = (o) => ({ targetAmount: 12000, savedAmount: 0, targetDate: '2026-07-01T00:00:00Z', ...o });
  test('zero saved', () => {
    const p = goalProgress(g(), now);
    expect(p).toMatchObject({ percent: 0, remaining: 12000, completed: false, overdue: false });
    expect(p.milestones.every((m) => !m.reached)).toBe(true);
    expect(p.requiredMonthly).toBe(2000);
  });
  test('milestones reached at 25/50 but not 75', () => {
    const p = goalProgress(g({ savedAmount: 6000 }), now);
    expect(p.percent).toBe(50);
    expect(p.milestones.map((m) => m.reached)).toEqual([true, true, false, false]);
  });
  test('over-saved caps percent at 100 and is completed', () => {
    const p = goalProgress(g({ savedAmount: 15000 }), now);
    expect(p).toMatchObject({ percent: 100, remaining: 0, completed: true, requiredMonthly: null });
    expect(p.milestones.every((m) => m.reached)).toBe(true);
  });
  test('past target date and incomplete is overdue', () => {
    const p = goalProgress(g({ targetDate: '2025-12-01T00:00:00Z', savedAmount: 100 }), now);
    expect(p.overdue).toBe(true);
    expect(p.requiredMonthly).toBeNull();
  });
});

describe('models', () => {
  test('budget rejects income category, bad month, zero limit', async () => {
    const base = { user: uid, category: 'Food', month: '2026-03', limit: 5000 };
    await expect(new Budget(base).validate()).resolves.toBeUndefined();
    await expect(new Budget({ ...base, category: 'Salary' }).validate()).rejects.toThrow();
    await expect(new Budget({ ...base, month: '2026-13' }).validate()).rejects.toThrow();
    await expect(new Budget({ ...base, limit: 0 }).validate()).rejects.toThrow();
  });
  test('goal requires positive target and a date', async () => {
    const base = { user: uid, name: 'Laptop', targetAmount: 60000, targetDate: new Date() };
    await expect(new Goal(base).validate()).resolves.toBeUndefined();
    await expect(new Goal({ ...base, targetAmount: 0 }).validate()).rejects.toThrow();
    await expect(new Goal({ ...base, targetDate: undefined }).validate()).rejects.toThrow();
    await expect(new Goal({ ...base, savedAmount: -1 }).validate()).rejects.toThrow();
  });
});

describe('routes require auth', () => {
  test.each([['get', '/api/budgets'], ['post', '/api/budgets'], ['get', '/api/goals'], ['post', '/api/goals'],
    ['post', '/api/goals/507f1f77bcf86cd799439011/contributions'], ['delete', '/api/budgets/507f1f77bcf86cd799439011']])(
    '%s %s', async (m, url) => { expect((await request(app)[m](url)).status).toBe(401); });
});
