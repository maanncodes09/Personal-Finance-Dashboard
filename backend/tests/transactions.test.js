process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const Transaction = require('../models/Transaction');
const { buildFilter, buildSort, summarize } = require('../services/transactionService');
const { monthRange, previousMonthKey, dayRange, currentMonthKey } = require('../utils/dateRange');
const { round2 } = require('../utils/money');

const uid = new mongoose.Types.ObjectId();

describe('dateRange', () => {
  test('monthRange is start-inclusive, end-exclusive (leap year Feb)', () => {
    const r = monthRange('2024-02');
    expect(r.start.toISOString()).toBe('2024-02-01T00:00:00.000Z');
    expect(r.end.toISOString()).toBe('2024-03-01T00:00:00.000Z');
  });
  test('monthRange handles December rollover and rejects bad input', () => {
    expect(monthRange('2025-12').end.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(monthRange('2025-13')).toBeNull();
    expect(monthRange('nope')).toBeNull();
  });
  test('previousMonthKey crosses year boundary', () => {
    expect(previousMonthKey('2026-01')).toBe('2025-12');
    expect(previousMonthKey('2026-03')).toBe('2026-02');
  });
  test('dayRange includes the whole "to" day', () => {
    const r = dayRange('2026-01-10', '2026-01-10');
    expect(r.end - r.start).toBe(86400000);
  });
  test('dayRange rejects impossible/reversed dates', () => {
    expect(dayRange('2026-02-30')).toBeNull();
    expect(dayRange('2026-02-10', '2026-02-01')).toBeNull();
  });
  test('currentMonthKey format', () => expect(currentMonthKey(new Date('2026-11-22T10:00:00Z'))).toBe('2026-11'));
});

describe('money', () => {
  test('round2', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
});

describe('buildFilter / buildSort', () => {
  test('always scopes to the user', () => expect(buildFilter(uid, {}).user).toBe(uid));
  test('combines type, category, dates', () => {
    const f = buildFilter(uid, { type: 'expense', category: 'Food', from: '2026-01-01', to: '2026-01-31' });
    expect(f.type).toBe('expense');
    expect(f.category).toBe('Food');
    expect(f.date.$gte.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(f.date.$lt.toISOString()).toBe('2026-02-01T00:00:00.000Z');
  });
  test('search escapes regex characters', () => {
    const f = buildFilter(uid, { search: 'a.b(c' });
    expect(f.$or[0].description.test('xa.b(cx')).toBe(true);
    expect(f.$or[0].description.test('aXb(c')).toBe(false);
  });
  test('invalid date range throws 400', () => {
    expect(() => buildFilter(uid, { from: '2026-13-01' })).toThrow('Invalid date range');
  });
  test('sort defaults to newest first and whitelists fields', () => {
    expect(buildSort({})).toEqual({ date: -1, _id: -1 });
    expect(buildSort({ sortBy: 'amount', order: 'asc' }).amount).toBe(1);
    expect(buildSort({ sortBy: '$where' })).toEqual({ date: -1, _id: -1 });
  });
});

describe('summarize', () => {
  test('refuses a filter that is not scoped to a user', async () => {
    await expect(summarize({})).rejects.toThrow(/user-scoped/);
    await expect(summarize({ type: 'expense' })).rejects.toThrow(/user-scoped/);
  });
});

describe('Transaction model validation', () => {
  const base = { user: uid, type: 'expense', amount: 250, category: 'Food' };
  test('accepts a valid expense', async () => { await expect(new Transaction(base).validate()).resolves.toBeUndefined(); });
  test('rejects zero/negative amount', async () => {
    await expect(new Transaction({ ...base, amount: 0 }).validate()).rejects.toThrow();
    await expect(new Transaction({ ...base, amount: -5 }).validate()).rejects.toThrow();
  });
  test('rejects income category on an expense', async () => {
    await expect(new Transaction({ ...base, category: 'Salary' }).validate()).rejects.toThrow(/not a valid category/);
  });
  test('accepts income with income category', async () => {
    await expect(new Transaction({ ...base, type: 'income', category: 'Salary' }).validate()).resolves.toBeUndefined();
  });
});

describe('transaction routes (auth + validation, no DB)', () => {
  test.each([['get', '/api/transactions'], ['post', '/api/transactions'], ['get', '/api/transactions/meta/categories'],
    ['put', '/api/transactions/507f1f77bcf86cd799439011'], ['delete', '/api/transactions/507f1f77bcf86cd799439011']])(
    '%s %s requires auth', async (m, url) => {
      expect((await request(app)[m](url)).status).toBe(401);
    });
});
