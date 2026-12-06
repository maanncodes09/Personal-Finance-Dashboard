// Database-backed integration tests. They only run when MONGODB_TEST_URI is set, e.g.
//   MONGODB_TEST_URI=mongodb://127.0.0.1:27017/finance_test npm test
// WARNING: the database named in that URI is DROPPED at the start of the run. Use a throwaway database.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration-test-secret';

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../app');
const User = require('../../models/User');
const Transaction = require('../../models/Transaction');
const { currentMonthKey, previousMonthKey } = require('../../utils/dateRange');

const URI = process.env.MONGODB_TEST_URI;
const suite = URI ? describe : describe.skip;
if (!URI) console.warn('Skipping integration tests: set MONGODB_TEST_URI to run them against a throwaway MongoDB.');

jest.setTimeout(60000);

const PASSWORD = 'correct-horse-1';
const as = (token) => ({
  get: (u) => request(app).get(u).set('Authorization', `Bearer ${token}`),
  post: (u, b) => request(app).post(u).set('Authorization', `Bearer ${token}`).send(b),
  put: (u, b) => request(app).put(u).set('Authorization', `Bearer ${token}`).send(b),
  del: (u) => request(app).delete(u).set('Authorization', `Bearer ${token}`),
});
async function signUp(name, email) {
  const res = await request(app).post('/api/auth/register').send({ name, email, password: PASSWORD });
  expect(res.status).toBe(201);
  return { token: res.body.data.token, id: res.body.data.user._id };
}
const tx = (type, category, amount, date, description = '') => ({ type, category, amount, date, description, paymentMethod: 'UPI' });

suite('integration (real MongoDB)', () => {
  let A, B, C;

  beforeAll(async () => {
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // build unique indexes
  });
  afterAll(async () => { await mongoose.disconnect(); });

  describe('authentication', () => {
    test('register, hashing, duplicate email, login, me, logout', async () => {
      const res = await request(app).post('/api/auth/register').send({ name: 'Asha Rao', email: 'Asha@Example.com', password: PASSWORD });
      expect(res.status).toBe(201);
      expect(res.body.data.user.email).toBe('asha@example.com');
      expect(res.body.data.user.password).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain(PASSWORD);
      A = { token: res.body.data.token, id: res.body.data.user._id };

      const stored = await User.findById(A.id).select('+password');
      expect(stored.password).not.toBe(PASSWORD);
      expect(stored.password).toMatch(/^\$2[aby]\$/);

      const dup = await request(app).post('/api/auth/register').send({ name: 'Other', email: 'asha@example.com', password: PASSWORD });
      expect(dup.status).toBe(409);

      expect((await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: PASSWORD })).status).toBe(200);
      const wrong = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'wrong-password' });
      const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: PASSWORD });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body.message).toBe(unknown.body.message); // no account enumeration

      expect((await as(A.token).get('/api/auth/me')).body.data.user.name).toBe('Asha Rao');
      expect((await as(A.token).post('/api/auth/logout')).status).toBe(200);
      expect((await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.token')).status).toBe(401);

      B = await signUp('Bala', 'bala@example.com');
      C = await signUp('Chitra', 'chitra@example.com');
    });

    test('a token for a deleted user is rejected', async () => {
      const ghost = await signUp('Ghost', 'ghost@example.com');
      await User.findByIdAndDelete(ghost.id);
      expect((await as(ghost.token).get('/api/auth/me')).status).toBe(401);
    });

    test('operator injection is rejected', async () => {
      expect((await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } })).status).toBe(400);
    });
  });

  describe('transactions', () => {
    let foodId;
    test('create, validate, read, update, delete', async () => {
      const bad = await as(A.token).post('/api/transactions', { ...tx('expense', 'Salary', 100, '2026-03-05') });
      expect(bad.status).toBe(400);
      expect((await as(A.token).post('/api/transactions', { ...tx('expense', 'Food', 0, '2026-03-05') })).status).toBe(400);
      expect((await as(A.token).post('/api/transactions', { ...tx('expense', 'Food', { $gt: 0 }, '2026-03-05') })).status).toBe(400);

      const created = await as(A.token).post('/api/transactions', tx('expense', 'Food', 3000, '2026-03-05', 'Groceries'));
      expect(created.status).toBe(201);
      foodId = created.body.data.transaction._id;
      expect(created.body.data.transaction.user).toBe(A.id);

      expect((await as(A.token).get(`/api/transactions/${foodId}`)).body.data.transaction.description).toBe('Groceries');
      expect((await as(A.token).get('/api/transactions/not-an-id')).status).toBe(400);

      const upd = await as(A.token).put(`/api/transactions/${foodId}`, { amount: 3100, description: 'Groceries and fruit' });
      expect(upd.body.data.transaction.amount).toBe(3100);
      // switching type without fixing the category must fail validation
      expect((await as(A.token).put(`/api/transactions/${foodId}`, { type: 'income' })).status).toBe(400);
      expect((await as(A.token).put(`/api/transactions/${foodId}`, { amount: 3000 })).status).toBe(200);
    });

    test('list: filters, search, sort, pagination and totals over all matches', async () => {
      const rows = [
        tx('income', 'Salary', 50000, '2026-03-01', 'March salary'),
        tx('expense', 'Shopping', 7000, '2026-03-09', 'Shoes'),
        tx('income', 'Salary', 40000, '2026-02-01', 'Feb salary'),
        tx('expense', 'Food', 10000, '2026-02-10', 'Feb food'),
        tx('income', 'Freelancing', 5000, '2026-01-15', 'Gig'),
      ];
      for (const r of rows) expect((await as(A.token).post('/api/transactions', r)).status).toBe(201);

      const all = (await as(A.token).get('/api/transactions?limit=100')).body.data;
      expect(all.summary).toMatchObject({ totalIncome: 95000, totalExpense: 20000, net: 75000, count: 6 });

      const expenses = (await as(A.token).get('/api/transactions?type=expense&sortBy=amount&order=asc')).body.data;
      expect(expenses.items.map((t) => t.amount)).toEqual([3000, 7000, 10000]);

      const range = (await as(A.token).get('/api/transactions?from=2026-03-01&to=2026-03-09')).body.data; // inclusive of the 9th
      expect(range.summary.count).toBe(3);
      expect((await as(A.token).get('/api/transactions?from=2026-03-10&to=2026-03-01')).status).toBe(400);

      expect((await as(A.token).get('/api/transactions?search=SHOES')).body.data.items).toHaveLength(1);
      expect((await as(A.token).get('/api/transactions?category=Food')).body.data.summary.count).toBe(2);

      const p1 = (await as(A.token).get('/api/transactions?limit=4&page=1')).body.data;
      const p2 = (await as(A.token).get('/api/transactions?limit=4&page=2')).body.data;
      expect(p1.pagination).toMatchObject({ page: 1, limit: 4, total: 6, pages: 2 });
      expect(p1.items).toHaveLength(4);
      expect(p2.items).toHaveLength(2);
      expect(new Set([...p1.items, ...p2.items].map((t) => t._id)).size).toBe(6);
      expect((await as(A.token).get('/api/transactions?limit=1000')).status).toBe(400);
    });

    test('delete removes it and later reads are 404', async () => {
      const t = await as(A.token).post('/api/transactions', tx('expense', 'Others', 10, '2026-03-20'));
      const id = t.body.data.transaction._id;
      expect((await as(A.token).del(`/api/transactions/${id}`)).status).toBe(200);
      expect((await as(A.token).get(`/api/transactions/${id}`)).status).toBe(404);
      expect((await as(A.token).del(`/api/transactions/${id}`)).status).toBe(404);
    });
  });

  describe('dashboard and analytics numbers (March 2026)', () => {
    test('dashboard', async () => {
      const d = (await as(A.token).get('/api/dashboard?month=2026-03&months=3')).body.data;
      expect(d.hasData).toBe(true);
      expect(d.series.map((s) => [s.month, s.balance])).toEqual([['2026-01', 5000], ['2026-02', 35000], ['2026-03', 75000]]);
      expect(d.balance).toMatchObject({ current: 75000, previous: 35000, change: 40000 });
      expect(d.totals).toMatchObject({ income: 50000, expense: 10000, net: 40000, savingsRate: 80 });
      expect(d.changes).toMatchObject({ income: 25, expense: 0 });
      expect(d.categoryBreakdown.items.map((i) => [i.category, i.percent])).toEqual([['Shopping', 70], ['Food', 30]]);
      expect(d.recent.length).toBeLessThanOrEqual(5);
    });

    test('dashboard for a user with no data and bad parameters', async () => {
      const d = (await as(B.token).get('/api/dashboard?month=2026-03')).body.data;
      expect(d.hasData).toBe(false);
      expect(d.balance.current).toBe(0);
      expect((await as(B.token).get('/api/dashboard?month=2026-13')).status).toBe(400);
      expect((await as(B.token).get('/api/dashboard?months=5')).status).toBe(400);
    });

    test('analytics, category drill-down, insights, health score', async () => {
      const a = (await as(A.token).get('/api/analytics?month=2026-03')).body.data;
      expect(a.highestCategory).toMatchObject({ category: 'Shopping', total: 7000, percent: 70 });
      expect(a.comparison.expense).toMatchObject({ current: 10000, previous: 10000, changePercent: 0 });
      expect(a.daily).toHaveLength(31);
      expect(a.daily.find((x) => x.date === '2026-03-09').expense).toBe(7000);

      const cat = (await as(A.token).get('/api/analytics/category/Shopping?month=2026-03')).body.data;
      expect(cat).toMatchObject({ total: 7000, count: 1 });
      expect((await as(A.token).get('/api/analytics/category/Salary?month=2026-03')).status).toBe(400);

      const ins = (await as(A.token).get('/api/analytics/insights?month=2026-03')).body.data;
      expect(ins.sufficient).toBe(true);
      expect(ins.insights.map((i) => i.id)).toEqual(expect.arrayContaining(['top-category', 'savings-good']));

      const hs = (await as(A.token).get('/api/health-score?month=2026-03')).body.data;
      expect(hs.sufficient).toBe(true);
      expect(hs.disclaimer).toMatch(/not professional financial advice/);
      expect(hs.score).toBeGreaterThan(0);
      expect((await as(B.token).get('/api/health-score?month=2026-03')).body.data.sufficient).toBe(false);
    });
  });

  describe('budgets', () => {
    test('spent, status thresholds, duplicates, edit, delete', async () => {
      const food = await as(A.token).post('/api/budgets', { category: 'Food', month: '2026-03', limit: 4000 });
      const shop = await as(A.token).post('/api/budgets', { category: 'Shopping', month: '2026-03', limit: 6000 });
      expect([food.status, shop.status]).toEqual([201, 201]);
      expect((await as(A.token).post('/api/budgets', { category: 'Food', month: '2026-03', limit: 100 })).status).toBe(409);
      expect((await as(A.token).post('/api/budgets', { category: 'Salary', month: '2026-03', limit: 100 })).status).toBe(400);

      let o = (await as(A.token).get('/api/budgets?month=2026-03')).body.data;
      const by = Object.fromEntries(o.items.map((i) => [i.category, i]));
      expect(by.Food).toMatchObject({ spent: 3000, percentUsed: 75, status: 'ok', remaining: 1000 });
      expect(by.Shopping).toMatchObject({ spent: 7000, status: 'exceeded', overBy: 1000 });
      expect(o.alerts).toEqual({ warning: 0, exceeded: 1 });

      const upd = await as(A.token).put(`/api/budgets/${by.Food._id}`, { limit: 3750 }); // exactly 80%
      expect(upd.status).toBe(200);
      o = (await as(A.token).get('/api/budgets?month=2026-03')).body.data;
      expect(o.items.find((i) => i.category === 'Food').status).toBe('warning');
      expect(o.totals).toMatchObject({ budgeted: 9750, spent: 10000 });

      expect((await as(A.token).del(`/api/budgets/${by.Shopping._id}`)).status).toBe(200);
      expect((await as(A.token).get('/api/budgets?month=2026-03')).body.data.items).toHaveLength(1);
    });
  });

  describe('savings goals', () => {
    test('create, contribute, milestones, trade-off, edit, delete', async () => {
      const created = await as(A.token).post('/api/goals', { name: 'Laptop', targetAmount: 12000, targetDate: '2027-06-01' });
      expect(created.status).toBe(201);
      const id = created.body.data.goal._id;
      expect(created.body.data.goal.progress).toMatchObject({ percent: 0, remaining: 12000, completed: false });

      const c1 = (await as(A.token).post(`/api/goals/${id}/contributions`, { amount: 3000, note: 'first' })).body.data.goal;
      expect(c1).toMatchObject({ savedAmount: 3000 });
      expect(c1.progress.percent).toBe(25);
      expect(c1.progress.milestones[0].reached).toBe(true);
      expect(c1.contributions).toHaveLength(1);
      expect((await as(A.token).post(`/api/goals/${id}/contributions`, { amount: 0 })).status).toBe(400);

      const t = (await as(A.token).get(`/api/goals/${id}/tradeoff?change=500`)).body.data;
      expect(t.estimate).toBe(true);
      expect(t.remaining).toBe(9000);
      expect(t.scenarios.length).toBeGreaterThanOrEqual(2);

      const done = (await as(A.token).post(`/api/goals/${id}/contributions`, { amount: 9000 })).body.data.goal;
      expect(done.progress).toMatchObject({ completed: true, percent: 100, remaining: 0 });
      expect((await as(A.token).put(`/api/goals/${id}`, { name: 'Gaming laptop' })).body.data.goal.name).toBe('Gaming laptop');
      expect((await as(A.token).del(`/api/goals/${id}`)).status).toBe(200);
      expect((await as(A.token).get('/api/goals')).body.data.goals).toHaveLength(0);
    });
  });

  describe('reports', () => {
    test('monthly report and CSV export', async () => {
      const r = (await as(A.token).get('/api/reports/monthly?month=2026-03')).body.data;
      expect(r.summary).toMatchObject({ income: 50000, expense: 10000, net: 40000, savingsRate: 80 });
      expect(r.transactionCount).toBe(3);
      expect(r.topCategories[0].category).toBe('Shopping');

      const csv = await as(A.token).get('/api/reports/monthly.csv?month=2026-03');
      expect(csv.status).toBe(200);
      expect(csv.headers['content-type']).toMatch(/text\/csv/);
      expect(csv.headers['content-disposition']).toContain('transactions-2026-03.csv');
      const lines = csv.text.replace(/^\uFEFF/, '').trim().split('\r\n');
      expect(lines[0]).toBe('Date,Type,Category,Description,Payment method,Amount (INR)');
      expect(lines).toHaveLength(4);
      expect(lines.some((l) => l.startsWith('2026-03-09,expense,Shopping,Shoes'))).toBe(true);
    });

    test('CSV neutralises formula injection from descriptions', async () => {
      await as(B.token).post('/api/transactions', tx('expense', 'Others', 1, '2026-04-02', '=HYPERLINK("http://evil")'));
      const csv = (await as(B.token).get('/api/reports/monthly.csv?month=2026-04')).text;
      expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    });
  });

  describe('recurring transactions', () => {
    test('generate-due creates real transactions once, clamps month ends, pause and concurrency', async () => {
      const created = await as(A.token).post('/api/recurring', { title: 'Rent', type: 'expense', amount: 12000, category: 'Bills', frequency: 'monthly', nextDueDate: '2026-01-31' });
      expect(created.status).toBe(201);
      const id = created.body.data.item._id;

      const first = (await as(A.token).post('/api/recurring/generate-due')).body.data;
      expect(first.created).toBeGreaterThanOrEqual(3);
      const second = (await as(A.token).post('/api/recurring/generate-due')).body.data;
      expect(second.created).toBe(0); // idempotent

      const rent = await Transaction.find({ user: A.id, description: 'Rent', isRecurring: true }).sort({ date: 1 });
      expect(rent).toHaveLength(first.created);
      const days = rent.slice(0, 3).map((t) => t.date.toISOString().slice(0, 10));
      expect(days).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']); // anchor day restored after February

      const list = (await as(A.token).get('/api/recurring')).body.data;
      expect(list.items[0].due).toBe(false);
      expect(list.summary.monthlyExpense).toBe(12000);

      // paused items are skipped
      await as(A.token).put(`/api/recurring/${id}`, { active: false, nextDueDate: '2026-01-05' });
      expect((await as(A.token).post('/api/recurring/generate-due')).body.data.created).toBe(0);
      await as(A.token).del(`/api/recurring/${id}`);

      // two simultaneous runs must not duplicate occurrences
      const gym = await as(A.token).post('/api/recurring', { title: 'Gym', type: 'expense', amount: 500, category: 'Healthcare', frequency: 'weekly', nextDueDate: '2026-09-01' });
      expect(gym.status).toBe(201);
      const runs = await Promise.all([1, 2, 3].map(() => as(A.token).post('/api/recurring/generate-due')));
      const total = runs.reduce((s, r) => s + r.body.data.created, 0);
      const gymTx = await Transaction.find({ user: A.id, description: 'Gym' });
      expect(gymTx).toHaveLength(total);
      expect(new Set(gymTx.map((t) => t.date.toISOString())).size).toBe(gymTx.length);
      expect(total).toBeGreaterThan(5);
    });
  });

  describe('planning tools', () => {
    const prev = previousMonthKey(currentMonthKey());

    test('what-if, forecast, purchase check use real history', async () => {
      const empty = (await as(C.token).post('/api/tools/what-if', { changes: [{ type: 'increase_income', amount: 100 }] })).body.data;
      expect(empty.sufficient).toBe(false);

      await as(C.token).post('/api/transactions', tx('income', 'Salary', 30000, `${prev}-05`));
      await as(C.token).post('/api/transactions', tx('expense', 'Shopping', 4000, `${prev}-10`));
      await as(C.token).post('/api/transactions', tx('expense', 'Food', 6000, `${prev}-12`));

      const w = (await as(C.token).post('/api/tools/what-if', { changes: [{ type: 'reduce_category', category: 'Shopping', amount: 2000 }, { type: 'reduce_category', category: 'Food', amount: 99999 }], months: 12 })).body.data;
      expect(w).toMatchObject({ sufficient: true, estimate: true, monthlyImpact: 8000 });
      expect(w.changes[1]).toMatchObject({ applied: 6000, capped: true });
      expect(w.projection.difference).toBe(96000);
      expect((await as(C.token).post('/api/tools/what-if', { changes: [] })).status).toBe(400);
      expect((await as(C.token).post('/api/tools/what-if', { changes: [{ type: 'reduce_category', category: 'Salary', amount: 5 }] })).status).toBe(400);

      const f = (await as(C.token).get('/api/tools/forecast?months=3')).body.data;
      expect(f).toMatchObject({ sufficient: true, estimate: true });
      expect(f.months).toHaveLength(4);
      expect(f.months[0].partial).toBe(true);

      const p = (await as(C.token).post('/api/tools/purchase-check', { price: 2000, category: 'Shopping' })).body.data;
      expect(['comfortable', 'review', 'stretch']).toContain(p.verdict);
      expect(p.note).toMatch(/not financial advice/);
      expect((await as(C.token).post('/api/tools/purchase-check', { price: 2000, category: 'Salary' })).status).toBe(400);
    });

    test('no-spend challenge progress comes from real transactions', async () => {
      const all = await as(A.token).post('/api/tools/challenges', { title: 'Dry first third', startDate: '2026-03-01', endDate: '2026-03-10' });
      const cat = await as(A.token).post('/api/tools/challenges', { title: 'No entertainment', category: 'Entertainment', startDate: '2026-03-01', endDate: '2026-03-10' });
      expect([all.status, cat.status]).toEqual([201, 201]);
      expect((await as(A.token).post('/api/tools/challenges', { title: 'Backwards', startDate: '2026-03-10', endDate: '2026-03-01' })).status).toBe(400);

      const mid = (await as(A.token).get('/api/tools/challenges?today=2026-03-07')).body.data.challenges;
      const midAll = mid.find((c) => c.title === 'Dry first third').progress;
      expect(midAll).toMatchObject({ status: 'active', elapsedDays: 7, spendDays: 1, noSpendDays: 6, spentTotal: 3000 }); // only the Mar 5 groceries so far

      const end = (await as(A.token).get('/api/tools/challenges?today=2026-03-15')).body.data.challenges;
      expect(end.find((c) => c.title === 'Dry first third').progress).toMatchObject({ status: 'completed', spendDays: 2, spentTotal: 10000, succeeded: false });
      expect(end.find((c) => c.title === 'No entertainment').progress).toMatchObject({ status: 'completed', spendDays: 0, succeeded: true });
    });

    test('subscriptions list, heatmap', async () => {
      await as(B.token).post('/api/recurring', { title: 'Netflix', type: 'expense', amount: 649, category: 'Entertainment', frequency: 'monthly', nextDueDate: '2026-12-05' });
      const s = (await as(B.token).get('/api/tools/subscriptions?today=2026-12-01')).body.data;
      expect(s.summary).toMatchObject({ activeCount: 1, monthlyCost: 649, annualCost: 7788, upcomingTotal: 649 });
      expect(s.upcoming[0]).toMatchObject({ title: 'Netflix', date: '2026-12-05', daysUntilDue: 4 });
      expect((await as(B.token).get('/api/tools/subscriptions?today=bad')).status).toBe(400);

      const h = (await as(A.token).get('/api/tools/heatmap?month=2026-03')).body.data;
      // 10,000 from the seeded transactions plus the 12,000 Rent occurrence generated for 31 Mar by the recurring test above.
      expect(h).toMatchObject({ total: 22000, spendDays: 3, peak: { date: '2026-03-31', expense: 12000 } });
      expect(h.weeks.flat().find((c) => c && c.date === '2026-03-09')).toMatchObject({ expense: 7000 });
      expect(h.weeks.every((w) => w.length === 7)).toBe(true);
    });
  });

  describe('data isolation between users', () => {
    test('user B cannot see or change anything that belongs to user A', async () => {
      const aTx = (await as(A.token).get('/api/transactions?limit=1')).body.data.items[0]._id;
      const aBudget = (await as(A.token).post('/api/budgets', { category: 'Travel', month: '2026-05', limit: 100 })).body.data.budget._id;
      const aGoal = (await as(A.token).post('/api/goals', { name: 'Trip', targetAmount: 100, targetDate: '2027-01-01' })).body.data.goal._id;
      const aRec = (await as(A.token).post('/api/recurring', { title: 'Phone', type: 'expense', amount: 500, category: 'Bills', frequency: 'monthly', nextDueDate: '2027-01-01' })).body.data.item._id;
      const aCh = (await as(A.token).post('/api/tools/challenges', { title: 'Secret', startDate: '2026-05-01', endDate: '2026-05-03' })).body.data.challenge._id;

      const attempts = [
        ['get', `/api/transactions/${aTx}`], ['put', `/api/transactions/${aTx}`, { amount: 1 }], ['del', `/api/transactions/${aTx}`],
        ['put', `/api/budgets/${aBudget}`, { limit: 1 }], ['del', `/api/budgets/${aBudget}`],
        ['put', `/api/goals/${aGoal}`, { name: 'x' }], ['post', `/api/goals/${aGoal}/contributions`, { amount: 5 }], ['get', `/api/goals/${aGoal}/tradeoff`], ['del', `/api/goals/${aGoal}`],
        ['put', `/api/recurring/${aRec}`, { amount: 1 }], ['del', `/api/recurring/${aRec}`],
        ['put', `/api/tools/challenges/${aCh}`, { title: 'hijack' }], ['del', `/api/tools/challenges/${aCh}`],
      ];
      for (const [m, url, body] of attempts) {
        const res = await as(B.token)[m](url, body);
        expect([m, url, res.status]).toEqual([m, url, 404]);
      }
      // ...and nothing changed
      expect((await as(A.token).get(`/api/transactions/${aTx}`)).status).toBe(200);
      expect((await as(A.token).get('/api/goals')).body.data.goals.some((g) => g._id === aGoal)).toBe(true);

      // lists contain only the caller's own data
      expect((await as(B.token).get('/api/budgets?month=2026-05')).body.data.items).toHaveLength(0);
      expect((await as(B.token).get('/api/goals')).body.data.goals.map((g) => g.name)).not.toContain('Trip');
      expect((await as(B.token).get('/api/recurring')).body.data.items.map((i) => i.title)).not.toContain('Phone');
      const bList = (await as(B.token).get('/api/transactions?limit=100')).body.data;
      expect(bList.items.every((t) => t.user === B.id)).toBe(true);
      expect((await as(B.token).get('/api/tools/challenges')).body.data.challenges.map((c) => c.title)).not.toContain('Secret');
    });
  });
});
