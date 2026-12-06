process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
const request = require('supertest');
const app = require('../app');
const { buildForecast, recurringOccurrences } = require('../services/forecastService');
const { levelFor, buildCalendar } = require('../services/heatmapService');
const { tradeOff, estimateCompletion, averageMonthlyContribution, addMonthsUTC } = require('../services/goalService');

const iso = (x) => x.toISOString().slice(0, 10);
const base = (income, expense, n = 3) => ({ monthsWithData: n, income, expense, net: income - expense });
const rent = { type: 'expense', amount: 8000, frequency: 'monthly', anchorDay: 1, nextDueDate: new Date('2026-12-01T00:00:00Z') };

describe('forecast', () => {
  test('current month adds only what is still expected; recurring is added on schedule', () => {
    const f = buildForecast({ todayKey: '2026-11-22', months: 2, startBalance: 10000, baseline: base(30000, 20000),
      currentActual: { income: 30000, expense: 12000 }, recurring: [rent] });
    expect(f).toMatchObject({ sufficient: true, estimate: true, startBalance: 10000, warning: null });
    expect(f.months.map((m) => m.month)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(f.months.map((m) => m.net)).toEqual([-8000, 2000, 2000]);
    expect(f.months.map((m) => m.endBalance)).toEqual([2000, 4000, 6000]);
    expect(f.months[0].partial).toBe(true);
    expect(f.months[1]).toMatchObject({ recurringExpense: 8000, income: 30000, expense: 28000 });
  });
  test('negative balance produces a warning with the month', () => {
    const f = buildForecast({ todayKey: '2026-11-22', months: 3, startBalance: 1000, baseline: base(20000, 25000), currentActual: { income: 0, expense: 0 } });
    expect(f.warning).toMatchObject({ month: '2026-11' });
    expect(f.warning.balance).toBeLessThan(0);
    expect(f.lowest.balance).toBe(f.months[f.months.length - 1].endBalance); // lowest is the last month here
    expect(f.warning.month).not.toBe(f.lowest.month); // warning = first negative month, not the lowest
  });
  test('known future transactions count toward the month, not on top of the average', () => {
    const f = buildForecast({ todayKey: '2026-11-22', months: 1, startBalance: 0, baseline: base(10000, 5000), currentActual: { income: 0, expense: 0 },
      futureTx: [{ date: '2026-12-10T00:00:00Z', type: 'expense', amount: 2000 }, { date: '2026-12-11T00:00:00Z', type: 'expense', amount: 9000 }] });
    expect(f.months[1].expense).toBe(11000); // known 11000 exceeds the 5000 average, so it replaces it
  });
  test('over-spending already this month does not create negative expectations', () => {
    const f = buildForecast({ todayKey: '2026-11-22', months: 1, startBalance: 500, baseline: base(10000, 5000), currentActual: { income: 12000, expense: 7000 } });
    expect(f.months[0]).toMatchObject({ income: 0, expense: 0, net: 0, endBalance: 500 });
  });
  test('no history, no recurring items: insufficient', () => {
    expect(buildForecast({ todayKey: '2026-11-22', startBalance: 0, baseline: base(0, 0, 0) })).toMatchObject({ sufficient: false });
  });
  test('only recurring items is still forecastable', () => {
    expect(buildForecast({ todayKey: '2026-11-22', months: 1, startBalance: 20000, baseline: base(0, 0, 0), recurring: [rent] }).months[1].endBalance).toBe(12000);
  });
  test('overdue recurring items land in the current month; weekly repeats', () => {
    expect(recurringOccurrences({ ...rent, nextDueDate: new Date('2026-11-10T00:00:00Z') }, '2026-11-22', '2027-02-01')).toEqual(['2026-11-22', '2026-12-01', '2027-01-01']);
    expect(recurringOccurrences({ type: 'expense', amount: 1, frequency: 'weekly', anchorDay: 1, nextDueDate: new Date('2026-11-25T00:00:00Z') }, '2026-11-22', '2026-12-10')).toEqual(['2026-11-25', '2026-12-02', '2026-12-09']);
  });
});

describe('heatmap', () => {
  test('levels scale against the busiest day', () => {
    expect([0, 1, 250, 500, 750, 1000].map((v) => levelFor(v, 1000))).toEqual([0, 1, 1, 2, 3, 4]);
    expect(levelFor(100, 0)).toBe(0);
  });
  test('Monday-first calendar with null padding (Nov 2026 starts on a Sunday, so it needs 6 weeks)', () => {
    const daily = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, expense: i === 4 ? 400 : 0 }));
    const c = buildCalendar(daily, '2026-11');
    expect(c.weeks[0].slice(0, 6).every((x) => x === null)).toBe(true);
    expect(c.weeks[0][6]).toMatchObject({ day: 1 });
    expect(c.weeks.every((w) => w.length === 7)).toBe(true);
    expect(c.weeks).toHaveLength(6);
    expect(c).toMatchObject({ max: 400, total: 400, spendDays: 1, noSpendDays: 29 });
    expect(c.peak.date).toBe('2026-11-05');
  });
  test('month starting on Monday needs no leading padding; empty month has no peak', () => {
    const daily = Array.from({ length: 28 }, (_, i) => ({ date: `2027-02-${String(i + 1).padStart(2, '0')}`, expense: 0 }));
    const c = buildCalendar(daily, '2027-02');
    expect(c.weeks[0][0]).toMatchObject({ day: 1 });
    expect(c.weeks).toHaveLength(4);
    expect(c.peak).toBeNull();
  });
});

describe('goal trade-offs', () => {
  const now = new Date('2026-11-22T00:00:00Z');
  const goal = (o = {}) => ({
    targetAmount: 60000, savedAmount: 15000, targetDate: '2027-05-22T00:00:00Z', createdAt: '2026-06-01T00:00:00Z',
    contributions: [{ amount: 3000, date: '2026-09-15T00:00:00Z' }, { amount: 3000, date: '2026-10-15T00:00:00Z' }, { amount: 3000, date: '2026-11-15T00:00:00Z' }, { amount: 9999, date: '2026-01-01T00:00:00Z' }], ...o });

  test('addMonthsUTC clamps to month end', () => expect(iso(addMonthsUTC(new Date('2026-01-31T00:00:00Z'), 1))).toBe('2026-02-28'));
  test('average uses the last 90 days only', () => expect(averageMonthlyContribution(goal(), now)).toBe(3000));
  test('a young goal is averaged over its life, not 3 months', () => {
    expect(averageMonthlyContribution(goal({ createdAt: '2026-11-10T00:00:00Z', contributions: [{ amount: 3000, date: '2026-11-15T00:00:00Z' }] }), now)).toBe(3000);
  });
  test('estimateCompletion', () => {
    expect(estimateCompletion(0, 100, now)).toMatchObject({ completed: true });
    expect(estimateCompletion(500, 0, now)).toEqual({ completed: false, months: null, date: null });
    expect(estimateCompletion(45000, 3000, now)).toMatchObject({ months: 15, date: '2028-02-22' });
  });
  test('scenarios compare pace, +/- change and the date target', () => {
    const t = tradeOff(goal(), 1000, now);
    expect(t).toMatchObject({ remaining: 45000, currentMonthly: 3000, estimate: true, completed: false });
    const by = Object.fromEntries(t.scenarios.map((s) => [s.label, s]));
    expect(by['At your current pace']).toMatchObject({ months: 15 });
    expect(by['At your current pace'].daysVsTarget).toBeGreaterThan(0); // finishes after the target date
    expect(by['Save 1000 more a month']).toMatchObject({ monthly: 4000, months: 12 });
    expect(by['Save 1000 less a month']).toMatchObject({ monthly: 2000, months: 23 });
    expect(by['Needed to hit the target date'].monthly).toBe(7500);
    expect(by['Needed to hit the target date'].daysVsTarget).toBeLessThanOrEqual(0);
  });
  test('no contributions means no completion date; "less" scenario is skipped when it would go to zero', () => {
    const t = tradeOff(goal({ contributions: [] }), 1000, now);
    expect(t.currentMonthly).toBe(0);
    expect(t.scenarios[0]).toMatchObject({ months: null, date: null });
    expect(t.scenarios.some((s) => s.label.includes('less'))).toBe(false);
  });
  test('milestone dates: reached ones are flagged, others estimated', () => {
    const t = tradeOff(goal(), 1000, now); // saved 15000 of 60000 = 25%
    expect(t.milestones.map((m) => [m.percent, m.reached])).toEqual([[25, true], [50, false], [75, false]]);
    expect(t.milestones[1]).toMatchObject({ months: 5, date: '2027-04-22' }); // needs 15000 more at 3000/month
  });
  test('completed goal', () => expect(tradeOff(goal({ savedAmount: 60000 }), 1000, now)).toMatchObject({ completed: true, remaining: 0 }));
});

describe('new routes require auth', () => {
  test.each([['get', '/api/tools/forecast'], ['get', '/api/tools/heatmap'], ['get', '/api/goals/507f1f77bcf86cd799439011/tradeoff']])('%s %s', async (m, url) => {
    expect((await request(app)[m](url)).status).toBe(401);
  });
});

describe('heatmap with upcoming days', () => {
  const daily = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, expense: i === 4 ? 400 : 0 }));
  test('days after today are upcoming and are not counted as no-spend days', () => {
    const c = buildCalendar(daily, '2026-11', '2026-11-23');
    expect(c).toMatchObject({ spendDays: 1, noSpendDays: 22 }); // 23 days elapsed, 1 with spending
    const cells = c.weeks.flat().filter(Boolean);
    expect(cells.filter((x) => x.future)).toHaveLength(7);
    expect(cells.find((x) => x.date === '2026-11-23').future).toBe(false);
    expect(cells.find((x) => x.date === '2026-11-24').future).toBe(true);
  });
  test('a finished month has no upcoming days', () => {
    expect(buildCalendar(daily, '2026-11', '2026-12-31').weeks.flat().filter((x) => x && x.future)).toHaveLength(0);
  });
});
