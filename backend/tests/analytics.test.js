process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const app = require('../app');
const { categoryComparison, fillDaily, daysInMonth } = require('../services/analyticsService');
const { generateInsights } = require('../services/insightService');

const cmp = (cur, prev) => ({ current: cur, previous: prev, changePercent: prev === 0 ? null : Math.round(((cur - prev) / prev) * 10000) / 100 });
const comparison = (inc, exp, pinc = 0, pexp = 0) => ({ income: cmp(inc, pinc), expense: cmp(exp, pexp), net: cmp(inc - exp, pinc - pexp) });
const cats = (cur, prev = []) => categoryComparison(cur.map(([c, t]) => ({ _id: c, total: t })), prev.map(([c, t]) => ({ _id: c, total: t })));

describe('categoryComparison', () => {
  test('percent, change, ordering and categories only in last month', () => {
    const r = cats([['Food', 3000], ['Bills', 1000]], [['Food', 2000], ['Travel', 500]]);
    expect(r.total).toBe(4000);
    expect(r.items.map((i) => i.category)).toEqual(['Food', 'Bills', 'Travel']);
    expect(r.items[0]).toMatchObject({ percent: 75, previousTotal: 2000, change: 1000, changePercent: 50 });
    expect(r.items[1].changePercent).toBeNull(); // no previous spend
    expect(r.items[2]).toMatchObject({ total: 0, change: -500, changePercent: -100 });
  });
  test('empty', () => expect(cats([])).toEqual({ total: 0, items: [] }));
});

describe('fillDaily / daysInMonth', () => {
  test('month lengths including leap Feb', () => {
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2025-02')).toBe(28);
    expect(daysInMonth('2026-12')).toBe(31);
  });
  test('zero-fills and places totals on the right day', () => {
    const d = fillDaily([{ _id: '2026-04-03', total: 250.5 }], '2026-04');
    expect(d).toHaveLength(30);
    expect(d[2]).toEqual({ date: '2026-04-03', expense: 250.5 });
    expect(d[0].expense).toBe(0);
  });
});

describe('generateInsights', () => {
  test('no data gives no insights', () => expect(generateInsights({ comparison: comparison(0, 0), categories: cats([]) })).toEqual([]));

  test('top category, savings, and category rise are reported with their numbers', () => {
    const out = generateInsights({
      comparison: comparison(50000, 20000, 50000, 15000),
      categories: cats([['Shopping', 8000], ['Food', 6000], ['Bills', 6000]], [['Shopping', 4000], ['Food', 6000], ['Bills', 5800]]),
    });
    const ids = out.map((i) => i.id);
    expect(ids).toContain('top-category');
    expect(out.find((i) => i.id === 'top-category').data).toMatchObject({ category: 'Shopping', percent: 40 });
    expect(ids).toContain('expense-up'); // +33.33%
    expect(ids).toContain('cat-up-Shopping'); // +100%, +4000
    expect(ids).not.toContain('cat-up-Bills'); // only +200 (< minimum amount)
    expect(ids).toContain('savings-good'); // 60%
  });

  test('small swings under the minimum amount are ignored', () => {
    const out = generateInsights({ comparison: comparison(10000, 1500, 10000, 1500), categories: cats([['Food', 400]], [['Food', 100]]) });
    expect(out.map((i) => i.id)).not.toContain('cat-up-Food');
  });

  test('overspending is a danger and sorts first', () => {
    const out = generateInsights({ comparison: comparison(10000, 12000), categories: cats([['Bills', 12000]]) });
    expect(out[0].type).toBe('danger');
    expect(out[0].id).toBe('overspend');
  });

  test('low savings rate is informational and cites the rule of thumb', () => {
    const out = generateInsights({ comparison: comparison(10000, 9000), categories: cats([['Food', 9000]]) });
    const s = out.find((i) => i.id === 'savings-low');
    expect(s.data.rate).toBe(10);
    expect(s.detail).toMatch(/rule of thumb/);
  });

  test('expenses without income prompts to add income', () => {
    const out = generateInsights({ comparison: comparison(0, 3000), categories: cats([['Food', 3000]]) });
    expect(out.map((i) => i.id)).toContain('no-income');
  });

  test('budget exceeded and warning are surfaced', () => {
    const budgets = [
      { category: 'Food', status: 'exceeded', spent: 6000, limit: 5000, overBy: 1000, remaining: -1000, percentUsed: 120 },
      { category: 'Travel', status: 'warning', spent: 4200, limit: 5000, overBy: 0, remaining: 800, percentUsed: 84 },
      { category: 'Bills', status: 'ok', spent: 100, limit: 5000, overBy: 0, remaining: 4900, percentUsed: 2 },
    ];
    const ids = generateInsights({ comparison: comparison(30000, 10000), categories: cats([['Food', 6000]]), budgets }).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['budget-over-Food', 'budget-warn-Travel']));
    expect(ids).not.toContain('budget-warn-Bills');
  });
});

describe('analytics routes require auth', () => {
  test.each(['/api/analytics', '/api/analytics/category/Food', '/api/analytics/insights'])('%s', async (url) => {
    expect((await request(app).get(url)).status).toBe(401);
  });
});

describe('month in progress', () => {
  const dropped = { comparison: comparison(30000, 5000, 30000, 20000), categories: cats([['Food', 1000], ['Shopping', 0]], [['Food', 4000], ['Shopping', 5000]]) };
  test('a finished month reports falls against last month', () => {
    const ids = generateInsights({ ...dropped }).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['expense-down', 'cat-down-Food', 'cat-down-Shopping']));
  });
  test('an unfinished month does not report falls (it is compared with a full month)', () => {
    const ids = generateInsights({ ...dropped, monthInProgress: true }).map((i) => i.id);
    expect(ids.some((id) => id.includes('down'))).toBe(false);
    expect(ids).toContain('savings-good'); // everything else still works
  });
  test('an unfinished month still reports rises, which are a lower bound', () => {
    const ids = generateInsights({ comparison: comparison(30000, 20000, 30000, 10000), categories: cats([['Shopping', 9000]], [['Shopping', 3000]]), monthInProgress: true }).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(['expense-up', 'cat-up-Shopping']));
  });
  test('a category that fell to zero is worded plainly', () => {
    const t = generateInsights({ ...dropped }).find((i) => i.id === 'cat-down-Shopping');
    expect(t.title).toBe('No Shopping spending this month');
    expect(t.detail).toMatch(/Down from ₹5,000 last month/);
  });
});
