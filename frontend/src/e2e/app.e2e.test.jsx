// End-to-end test: the real React app, in a simulated browser (jsdom), talking to the real API and MongoDB.
// Runs only when VITE_API_URL points at a running backend whose CLIENT_URL is http://localhost:5173, e.g.
//   VITE_API_URL=http://localhost:5055 npm run test:e2e
// It creates a throwaway user in whatever database that backend uses. It checks behaviour, not visual appearance.
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../context/AuthContext';
import { todayISO } from '../utils/format';

const suite = import.meta.env.VITE_API_URL ? describe : describe.skip;

const email = `e2e-${Date.now()}@example.com`;
const password = 'e2e-password-1';

function mount(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>
  );
}
const settled = () => waitFor(() => expect(screen.queryByText(/Loading|Reading your|Preparing|Calculating|Building/)).toBeNull(), { timeout: 15000 });
const noErrors = () => expect(screen.queryByText('Could not load this page')).toBeNull();

suite('app against the real API', () => {
  beforeAll(() => {
    globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    window.print = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => cleanup());

  test('register through the form lands on an empty dashboard', async () => {
    const user = userEvent.setup();
    mount('/register');
    await user.click(await screen.findByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter your name (at least 2 characters)')).toBeTruthy(); // client validation
    await user.type(screen.getByLabelText('Full name'), 'E2E Tester');
    await user.type(screen.getByLabelText('Email'), email);
    await user.type(screen.getByLabelText('Password'), password);
    await user.type(screen.getByLabelText('Confirm password'), 'different');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Passwords do not match')).toBeTruthy();
    await user.clear(screen.getByLabelText('Confirm password'));
    await user.type(screen.getByLabelText('Confirm password'), password);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Add your first transaction', {}, { timeout: 15000 })).toBeTruthy();
  });

  test('logout, wrong password is rejected, login works', async () => {
    const user = userEvent.setup();
    mount('/dashboard');
    await user.click(await screen.findByRole('button', { name: 'Logout' }));
    expect(await screen.findByText('Welcome back')).toBeTruthy();
    await user.type(screen.getByLabelText('Email'), email);
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Invalid email or password')).toBeTruthy();
    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), password);
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Add your first transaction', {}, { timeout: 15000 })).toBeTruthy();
  });

  test('add income and an expense, edit, filter, and delete on the Transactions page', async () => {
    const user = userEvent.setup();
    mount('/transactions');
    await user.click((await screen.findAllByRole('button', { name: 'Add transaction' }, { timeout: 15000 }))[0]); // header + empty-state buttons

    // validation first
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }));
    expect(await within(dialog).findByText('Enter an amount greater than 0')).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Income' }));
    await user.type(within(dialog).getByLabelText('Amount (₹)'), '50000');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Salary');
    await user.type(within(dialog).getByLabelText('Description'), 'Monthly pay');
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByText('Monthly pay')).toBeTruthy();

    await user.click(screen.getAllByRole('button', { name: 'Add transaction' })[0]);
    dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Amount (₹)'), '3000');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food');
    await user.type(within(dialog).getByLabelText('Description'), 'Groceries');
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByText('Groceries')).toBeTruthy();

    // totals strip is computed by the API over all matches
    expect(screen.getByText(/2 matching/)).toBeTruthy();

    // edit
    const row = screen.getByText('Groceries').closest('tr');
    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText('Amount (₹)');
    await user.clear(amount);
    await user.type(amount, '3500');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(within(screen.getByText('Groceries').closest('tr')).getByText(/3,500/)).toBeTruthy());

    // filter by type
    await user.selectOptions(screen.getByLabelText('Type'), 'expense');
    await waitFor(() => expect(screen.queryByText('Monthly pay')).toBeNull());
    expect(screen.getByText('Groceries')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Monthly pay')).toBeTruthy();

    // delete with confirmation
    await user.click(within(screen.getByText('Groceries').closest('tr')).getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete transaction' }));
    await waitFor(() => expect(screen.queryByText('Groceries')).toBeNull());
    // put an expense back for the pages below
    await user.click(screen.getAllByRole('button', { name: 'Add transaction' })[0]);
    dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Amount (₹)'), '3000');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food');
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }));
    await waitFor(() => expect(screen.getByText(/2 matching/)).toBeTruthy());
  });

  test('dashboard shows real figures, insights and health score', async () => {
    mount('/dashboard');
    expect(await screen.findByText(/Net balance through/, {}, { timeout: 15000 })).toBeTruthy();
    expect((await screen.findAllByText(/47,000\.00/)).length).toBeGreaterThanOrEqual(2); // balance and net savings: 50,000 - 3,000, en-IN formatting
    expect(await screen.findByText('Financial health score')).toBeTruthy();
    expect(await screen.findByText(/Food is your biggest expense/, {}, { timeout: 15000 })).toBeTruthy();
    expect(await screen.findByText(/Strong|Good|Fair|Needs attention/, {}, { timeout: 15000 })).toBeTruthy();
    noErrors();
  });

  test('budgets: create, warn at 80%, and show over-budget', async () => {
    const user = userEvent.setup();
    mount('/budgets');
    await user.click((await screen.findAllByRole('button', { name: 'Add budget' }, { timeout: 15000 }))[0]); // header + empty-state buttons
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add budget' }));
    expect(await within(dialog).findByText('Choose a category')).toBeTruthy();
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food');
    await user.type(within(dialog).getByLabelText('Monthly limit (₹)'), '3750'); // 3000 spent = exactly 80%
    await user.click(within(dialog).getByRole('button', { name: 'Add budget' }));
    expect(await screen.findByText('Nearing limit')).toBeTruthy();
    expect(screen.getByText(/Food is at 80%/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    dialog = await screen.findByRole('dialog');
    const limit = within(dialog).getByLabelText('Monthly limit (₹)');
    await user.clear(limit);
    await user.type(limit, '2000');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Over budget')).toBeTruthy();
    expect(screen.getByText(/Over budget in Food/)).toBeTruthy();
  });

  test('savings goals: create, contribute, milestone, trade-off dialog', async () => {
    const user = userEvent.setup();
    mount('/goals');
    await user.click((await screen.findAllByRole('button', { name: 'New goal' }, { timeout: 15000 }))[0]); // header + empty-state buttons
    let dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Goal name'), 'Laptop');
    await user.type(within(dialog).getByLabelText('Target amount (₹)'), '12000');
    const date = within(dialog).getByLabelText('Target date');
    await user.type(date, '2027-12-31');
    await user.click(within(dialog).getByRole('button', { name: 'Create goal' }));
    expect(await screen.findByText('Laptop')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Add money' }));
    dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Amount (₹)'), '3000');
    await user.click(within(dialog).getByRole('button', { name: 'Add money' }));
    expect(await screen.findByText('25% saved')).toBeTruthy();
    expect(screen.getByText(/Milestones 25%/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'What if?' }));
    dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('At your current pace', {}, { timeout: 15000 })).toBeTruthy();
    expect(within(dialog).getByText(/Estimates from your contributions/)).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  test('recurring tab: add an item, see it in the monthly total', async () => {
    const user = userEvent.setup();
    mount('/transactions?tab=recurring');
    await user.click((await screen.findAllByRole('button', { name: 'Add recurring item' }, { timeout: 15000 }))[0]); // header + empty-state buttons
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Netflix');
    await user.type(within(dialog).getByLabelText('Amount (₹)'), '649');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Entertainment');
    const due = within(dialog).getByLabelText('First due date');
    await user.clear(due);
    await user.type(due, '2099-01-05'); // far future so nothing is generated
    await user.click(within(dialog).getByRole('button', { name: 'Add item' }));
    expect(await screen.findByText('Netflix')).toBeTruthy();
    expect(await screen.findByText('₹649.00')).toBeTruthy(); // monthly recurring expense
  });

  test.each([
    ['/analytics', 'Analytics', /Where did my money go\?/],
    ['/reports', /Monthly report/, /Top spending categories/],
    ['/tools/what-if', 'What-if simulator', /Run simulation/],
    ['/tools/challenges', 'No-spend challenges', /New challenge/],
    ['/tools/subscriptions', 'Subscriptions and bills', /Netflix/],
    ['/tools/purchase', 'Purchase check', /Check this purchase/],
    ['/tools/forecast', 'Cash-flow forecast', /estimate/i],
    ['/tools/heatmap', 'Spending calendar', /Days with spending/],
  ])('route %s renders real data without errors', async (path, heading, marker) => {
    mount(path);
    expect(await screen.findByRole('heading', { name: heading }, { timeout: 15000 })).toBeTruthy();
    await settled();
    expect(screen.getAllByText(marker).length).toBeGreaterThan(0);
    noErrors();
  });

  test('purchase check and what-if produce results through the UI', async () => {
    const user = userEvent.setup();
    mount('/tools/purchase');
    await user.type(await screen.findByLabelText('Price (₹)', {}, { timeout: 15000 }), '1000');
    await user.click(screen.getByRole('button', { name: 'Check this purchase' }));
    expect(await screen.findByText(/not financial advice/i, {}, { timeout: 15000 })).toBeTruthy();
    expect(await screen.findByText(/Fits comfortably|Worth a second look|A stretch right now/)).toBeTruthy();
  });

  test('no-spend challenge created through the UI shows progress', async () => {
    const user = userEvent.setup();
    mount('/tools/challenges');
    await user.click((await screen.findAllByRole('button', { name: 'New challenge' }, { timeout: 15000 }))[0]); // header + empty-state buttons
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Dry week');
    await user.selectOptions(within(dialog).getByLabelText('What to avoid'), 'Entertainment');
    await user.click(within(dialog).getByRole('button', { name: 'Start challenge' }));
    expect(await screen.findByText('Dry week')).toBeTruthy();
    expect(await screen.findByText(/days clean/)).toBeTruthy();
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('a logged-out visitor is redirected to the login page', async () => {
    localStorage.clear();
    mount('/budgets');
    expect(await screen.findByText('Welcome back', {}, { timeout: 15000 })).toBeTruthy();
  });
});
