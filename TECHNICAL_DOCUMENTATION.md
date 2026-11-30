# Technical Documentation

## Architecture
React SPA (Vite, React Router, Axios, Recharts) -> REST API (Express) -> MongoDB (Mongoose). JWT in `Authorization: Bearer`. Layers: routes (validation) -> controllers -> services (all logic) -> models. API envelope: success `{ success, message, data }`, failure `{ success:false, message, errors? }`. Money is a Number in rupees, rounded to 2 decimals at calculation boundaries. Months are `YYYY-MM`; all date maths is UTC with start-inclusive, end-exclusive ranges. The frontend sends its local date as `today` where it matters.

## Models
| Model | Fields |
|---|---|
| User | name, email (unique, lowercase), password (bcrypt hash, never returned), currency=INR |
| Transaction | user, type income\|expense, amount>0, category (must match type), description<=200, date, paymentMethod, isRecurring |
| Budget | user, category (expense), month, limit>0; unique (user, month, category) |
| Goal | user, name, targetAmount>0, savedAmount>=0, targetDate, contributions[{amount>0,date,note}] |
| Recurring | user, title, type, amount>0, category, paymentMethod, frequency weekly\|monthly\|yearly, nextDueDate, anchorDay, active, lastGeneratedAt |
| Challenge | user, title, category ('' = all spending), startDate, endDate (end >= start, <= 366 days) |

Categories. Income: Salary, Internship, Freelancing, Scholarship, Pocket Money, Investments, Other Income. Expense: Food, Transport, Shopping, Bills, Education, Entertainment, Healthcare, Travel, Others.

## API reference (all routes except register/login/health require a Bearer token)
| Method | Path | Notes |
|---|---|---|
| GET | /api/health | Liveness |
| POST | /api/auth/register, /login | name, email, password (8-72) -> user + token |
| GET / POST | /api/auth/me, /logout | Current user / stateless acknowledgement |
| GET | /api/transactions | Query: type, category, paymentMethod, search, from, to (inclusive YYYY-MM-DD), sortBy (date\|amount\|createdAt), order, page, limit<=100. Returns items, summary over all matches, pagination |
| GET | /api/transactions/meta/categories | Category and payment-method lists |
| POST, GET/PUT/DELETE | /api/transactions[/:id] | CRUD |
| GET | /api/dashboard?month=&months=3\|6\|12 | Balance, totals, comparisons, series, category breakdown, recent, budgets, goals |
| GET, POST, PUT/DELETE | /api/budgets[/:id], `?month=` | Overview with spent/remaining/status; 409 on duplicate |
| GET, POST, PUT/DELETE | /api/goals[/:id] | List includes computed progress |
| POST | /api/goals/:id/contributions | `{ amount, note? }` |
| GET | /api/goals/:id/tradeoff?change= | Scenarios and milestone dates (estimate) |
| GET | /api/analytics?month=&months= | Series, comparison, categories with last-month change, highest category, daily |
| GET | /api/analytics/category/:category?month= | Transactions behind one category |
| GET | /api/analytics/insights?month= | Rule-based insights |
| GET | /api/health-score?month= | Score, band, components |
| GET | /api/reports/monthly?month= | Full monthly report |
| GET | /api/reports/monthly.csv?month= | CSV attachment |
| GET, POST, PUT/DELETE | /api/recurring[/:id] | CRUD; list includes monthlyCost, due flags |
| POST | /api/recurring/generate-due | Creates transactions for due occurrences once; returns `{ created }` |
| POST | /api/tools/what-if | `{ changes[1-5], months }` |
| GET, POST, PUT/DELETE | /api/tools/challenges[/:id] | `?today=` for list |
| GET | /api/tools/subscriptions?today=&days= | From recurring expenses |
| POST | /api/tools/purchase-check | `{ price, category }` |
| GET | /api/tools/forecast?today=&months=1-12 | Estimate |
| GET | /api/tools/heatmap?month= | Calendar weeks with intensity levels |

Not found: 404. Validation: 400 with `errors[{field,message}]`. Unauthenticated: 401. Duplicate: 409.

## Financial calculations
- **Net savings (month)** = income - expenses. **Balance (through a month end)** = all income minus all expenses dated up to that month end (not a bank balance). **Savings rate** = net / income x 100 (0 when no income; may be negative). **Change %** = (current - previous) / previous x 100, null when previous is 0.
- **Budget**: percent used = spent / limit. Exactly 100% is "warning"; "exceeded" is strictly above the limit; warning at >= 80%. Compared in whole paise.
- **Goal**: percent = saved / target, capped at 100; milestones 25/50/75/100 use the uncapped ratio; required monthly = remaining / max(1, round(days left / 30.44)).
- **Insights** (thresholds in `insightService.js`): category change >= 20% and >= ₹500; overall change >= 10%; savings 20% is shown as a rule of thumb; max 8; none when the month has no data.
- **Health score** weights: savings rate 30, budget adherence 25, income vs expenses 20, spending pattern 10, goal progress 15. Savings: 20%+ full points. Income vs expenses: spend <= 50% of income full, >= 100% zero. Budgets: within limit 1, near limit 0.75, exceeded 0. Pattern: average of top-category share (<= 50% best, >= 80% zero) and spending change vs last month (<= 0 best, >= +50% zero). Goals: average progress. Components with no data are excluded and the score re-normalised; insufficient when there is no income and fewer than 5 transactions, or fewer than two usable components. Bands: 80+ Strong, 60-79 Good, 40-59 Fair, below 40 Needs attention.
- **Recurring**: next due date keeps the original day of month (31 Jan -> 28 Feb -> 31 Mar; Feb 29 yearly -> Feb 28); generate-due claims each occurrence with a compare-and-set update so repeated or simultaneous runs cannot duplicate; catch-up is capped at 24 occurrences per item per run. Monthly equivalent: weekly x 52 / 12, yearly / 12.
- **What-if / purchase baseline**: averages over the last 3 full months (before the current month) that contain any transaction. Cuts are capped at the category's average spend.
- **Forecast**: current month remainder + next N months. Variable income/expense per month = max(recent average of non-recurring transactions, what is already known); active recurring items are added on due dates (overdue ones land in the current month); future-dated transactions count as known; starts from the net recorded up to today. Warns about the first month that goes below zero.
- **No-spend challenge**: a day is clean if no expense (in the chosen category) is recorded; today counts as clean until something is recorded; `succeeded` only if completed with zero spend days.
- **Heatmap**: level 0 for no spend, 1-4 scaled linearly to the month's busiest day. Days after `today` (the client's local date) are marked `future` and are not counted as no-spend days.
- **Month in progress**: when the selected month is the current UTC month, `monthInProgress` is true in the dashboard, analytics and report payloads. Insights then do not report falls against last month (a partial month is being compared with a full one; rises are still reported because they are a lower bound), the health score skips its change-vs-last-month check, and the UI shows a note.

## Environment and tests
See README. Backend: `npm test` (160 unit tests; 18 integration tests with `MONGODB_TEST_URI`). Frontend: `npm test` (16 parser tests; e2e with `VITE_API_URL`), `npm run build`.

<!-- // -->
