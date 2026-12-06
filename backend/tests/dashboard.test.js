process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const app = require('../app');
const { pctChange, savingsRate, buildSeries, withPercent } = require('../services/dashboardService');
const { monthKeysBack } = require('../utils/dateRange');

describe('dashboard calculations', () => {
  test('monthKeysBack is oldest-first and crosses year boundaries', () => {
    expect(monthKeysBack('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(monthKeysBack('2026-06', 3)).toEqual(['2026-04', '2026-05', '2026-06']);
  });
  test('pctChange handles zero previous, decreases and rounding', () => {
    expect(pctChange(100, 0)).toBeNull();
    expect(pctChange(0, 0)).toBeNull();
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(100, 300)).toBe(-66.67);
  });
  test('savingsRate: zero income, positive and negative', () => {
    expect(savingsRate(0, -500)).toBe(0);
    expect(savingsRate(10000, 2500)).toBe(25);
    expect(savingsRate(10000, -2000)).toBe(-20);
  });
  test('buildSeries accumulates balance from an opening balance, including negatives', () => {
    const rows = [
      { _id: { month: '2026-01', type: 'income' }, total: 1000 },
      { _id: { month: '2026-01', type: 'expense' }, total: 400 },
      { _id: { month: '2026-03', type: 'expense' }, total: 1500 },
    ];
    const s = buildSeries(rows, ['2026-01', '2026-02', '2026-03'], 200);
    expect(s.map((x) => x.balance)).toEqual([800, 800, -700]);
    expect(s[1]).toEqual({ month: '2026-02', income: 0, expense: 0, net: 0, balance: 800 });
    expect(s[2].net).toBe(-1500);
  });
  test('withPercent sorts descending and percentages add to ~100', () => {
    const r = withPercent([{ _id: 'Food', total: 300 }, { _id: 'Bills', total: 600 }, { _id: 'Travel', total: 100 }]);
    expect(r.total).toBe(1000);
    expect(r.items.map((i) => i.category)).toEqual(['Bills', 'Food', 'Travel']);
    expect(r.items.map((i) => i.percent)).toEqual([60, 30, 10]);
  });
  test('withPercent on no data', () => expect(withPercent([])).toEqual({ total: 0, items: [] }));
  test('dashboard route requires auth', async () => {
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
  });
});
