process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const Recurring = require('../models/Recurring');
const { computeHealthScore, WEIGHTS } = require('../services/healthScoreService');
const { nextDueDate, monthlyEquivalent } = require('../services/recurringService');
const { csvCell, toCsv } = require('../utils/csv');

const d = (s) => new Date(`${s}T00:00:00Z`);
const iso = (x) => x.toISOString().slice(0, 10);

describe('health score', () => {
  test('weights sum to 100', () => expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100));

  test('50% savings and 50% spend with nothing else available scores 100', () => {
    const r = computeHealthScore({ income: 10000, expense: 5000, transactionCount: 6 });
    expect(r).toMatchObject({ sufficient: true, score: 100, band: 'Strong' });
    expect(r.components.filter((c) => c.available).map((c) => c.key)).toEqual(['savings', 'incomeExpense']);
  });

  test('10% savings rate gives partial points', () => {
    const r = computeHealthScore({ income: 10000, expense: 9000, transactionCount: 6 });
    expect(r.components.find((c) => c.key === 'savings').points).toBe(15);
    expect(r.components.find((c) => c.key === 'incomeExpense').points).toBe(4);
    expect(r.score).toBe(38);
    expect(r.band).toBe('Needs attention');
  });

  test('spending more than earning scores 0', () => {
    expect(computeHealthScore({ income: 10000, expense: 15000, transactionCount: 10 }).score).toBe(0);
  });

  test('insufficient data: no income and few transactions', () => {
    const r = computeHealthScore({ income: 0, expense: 500, transactionCount: 2 });
    expect(r).toMatchObject({ sufficient: false, score: null });
    expect(r.reason).toMatch(/Not enough data/);
  });

  test('budgets, goals and pattern are included when present and re-normalised', () => {
    const r = computeHealthScore({
      income: 10000, expense: 5000, transactionCount: 10, previousExpense: 5000, topCategoryPercent: 40,
      budgets: [{ status: 'ok' }, { status: 'exceeded' }],
      goals: [{ progress: { percent: 50 } }],
    });
    expect(r.components.every((c) => c.available)).toBe(true);
    expect(r.components.find((c) => c.key === 'budget').points).toBe(12.5);
    expect(r.components.find((c) => c.key === 'goals').points).toBe(7.5);
    expect(r.components.find((c) => c.key === 'pattern').points).toBe(10);
    expect(r.score).toBe(Math.round(((30 + 12.5 + 20 + 10 + 7.5) / 100) * 100));
  });

  test('always includes the disclaimer', () => expect(computeHealthScore({}).disclaimer).toMatch(/not professional financial advice/));
});

describe('nextDueDate', () => {
  test('weekly adds 7 days', () => expect(iso(nextDueDate(d('2026-01-30'), 'weekly', 30))).toBe('2026-02-06'));
  test('monthly clamps to month end and restores the anchor day', () => {
    const feb = nextDueDate(d('2026-01-31'), 'monthly', 31);
    expect(iso(feb)).toBe('2026-02-28');
    expect(iso(nextDueDate(feb, 'monthly', 31))).toBe('2026-03-31');
    expect(iso(nextDueDate(d('2026-03-31'), 'monthly', 31))).toBe('2026-04-30');
  });
  test('monthly leap-year February', () => expect(iso(nextDueDate(d('2024-01-31'), 'monthly', 31))).toBe('2024-02-29'));
  test('monthly December rolls into the next year', () => expect(iso(nextDueDate(d('2026-12-15'), 'monthly', 15))).toBe('2027-01-15'));
  test('yearly handles Feb 29 anchor', () => {
    expect(iso(nextDueDate(d('2024-02-29'), 'yearly', 29))).toBe('2025-02-28');
    expect(iso(nextDueDate(d('2027-02-28'), 'yearly', 29))).toBe('2028-02-29');
  });
  test('monthlyEquivalent', () => {
    expect(monthlyEquivalent(1200, 'yearly')).toBe(100);
    expect(monthlyEquivalent(100, 'monthly')).toBe(100);
    expect(monthlyEquivalent(120, 'weekly')).toBe(520);
  });
});

describe('csv', () => {
  test('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });
  test('neutralises formula injection in text but leaves numbers alone', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('-5 rupees')).toBe("'-5 rupees");
    expect(csvCell(-250.5)).toBe('-250.5');
  });
  test('toCsv builds rows with CRLF and BOM', () => {
    const out = toCsv(['A', 'B'], [[1, 'x,y']]);
    expect(out).toBe('\uFEFFA,B\r\n1,"x,y"\r\n');
  });
});

describe('Recurring model', () => {
  const base = { user: new mongoose.Types.ObjectId(), title: 'Rent', type: 'expense', amount: 12000, category: 'Bills', frequency: 'monthly', nextDueDate: new Date(), anchorDay: 1 };
  test('valid', async () => { await expect(new Recurring(base).validate()).resolves.toBeUndefined(); });
  test('rejects bad frequency, zero amount, wrong category for type', async () => {
    await expect(new Recurring({ ...base, frequency: 'daily' }).validate()).rejects.toThrow();
    await expect(new Recurring({ ...base, amount: 0 }).validate()).rejects.toThrow();
    await expect(new Recurring({ ...base, category: 'Salary' }).validate()).rejects.toThrow(/not a valid category/);
  });
});

describe('routes require auth', () => {
  test.each([['get', '/api/health-score'], ['get', '/api/reports/monthly'], ['get', '/api/reports/monthly.csv'],
    ['get', '/api/recurring'], ['post', '/api/recurring'], ['post', '/api/recurring/generate-due'], ['delete', '/api/recurring/507f1f77bcf86cd799439011']])(
    '%s %s', async (m, url) => { expect((await request(app)[m](url)).status).toBe(401); });
});

describe('health score in an unfinished month', () => {
  const input = { income: 30000, expense: 3000, transactionCount: 10, previousExpense: 20000, topCategoryPercent: 40 };
  test('spending far below last month earns the change credit only once the month is over', () => {
    const done = computeHealthScore(input).components.find((c) => c.key === 'pattern');
    const live = computeHealthScore({ ...input, monthInProgress: true }).components.find((c) => c.key === 'pattern');
    expect(done.explanation).toMatch(/spending down/);
    expect(live.explanation).not.toMatch(/last month/);
    expect(live.available).toBe(true); // category concentration still counts
  });
  test('with no other pattern data the component is left out rather than guessed', () => {
    const r = computeHealthScore({ income: 30000, expense: 3000, transactionCount: 10, previousExpense: 20000, monthInProgress: true });
    expect(r.components.find((c) => c.key === 'pattern').available).toBe(false);
  });
});
