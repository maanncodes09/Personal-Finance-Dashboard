# Implementation Log

## Batch 0 - Architecture and scaffold
Created: folder structure; README, PROJECT_STATUS, IMPLEMENTATION_LOG, TECHNICAL_DOCUMENTATION, DEVELOPMENT_RULES; .gitignore; backend/.env.example; backend/package.json; frontend/package.json (dependency manifest only).

## Batch 1 - Backend foundation and auth
Created: backend/server.js, app.js, config/db.js, models/User.js, controllers/authController.js, routes/authRoutes.js, middleware/{auth,validate,errorHandler}.js, utils/{ApiError,asyncHandler,apiResponse,token,password}.js, tests/auth.test.js.
Features: register, login, me, logout; bcrypt hashing; JWT; validation; rate limiting; helmet; CORS; central error handling.

### Tests executed
`npm test` in backend (jest + supertest, no database): **8/8 passed** - health, register validation, login validation, 401 without token, 401 with bad token, 404 envelope, JWT round trip, password hashing + password hidden in JSON.

### NOT verified (no MongoDB in the build sandbox)
Actual register/login against a live database, duplicate-email conflict (409), `/me` with a valid token. Verify locally per README, e.g.:
```bash
curl -X POST localhost:5000/api/auth/register -H 'Content-Type: application/json' -d '{"name":"Asha","email":"asha@example.com","password":"password123"}'
```

## Batch 2 - Transactions (income and expenses)
Created: models/Transaction.js, services/transactionService.js, controllers/transactionController.js, routes/transactionRoutes.js, utils/{constants,money,dateRange}.js, tests/transactions.test.js.
Modified: app.js (mounted /api/transactions).
Features: CRUD for income and expense; category validated against type; search (description/category, regex-escaped); filters (type, category, paymentMethod, date range); sort (date/amount/createdAt, whitelisted); pagination (limit max 100); summary totals computed over all matches, not just the page; every query scoped to the owner, and fetching another user's id returns 404.

### Tests executed
`npm test`: **29/29 passed** (auth 8 + transactions 21), no database. Covers date-range boundaries (leap year, year rollover, inclusive "to" day), rounding, filter building and user scoping, regex escaping, sort whitelist, model validation (amount > 0, category/type match), and 401 on all transaction routes.

### NOT verified (no MongoDB in the build sandbox)
Create/read/update/delete against a real database, aggregation summary, pagination, and cross-user isolation (user B cannot read/edit/delete user A's transaction). These are implemented but unexecuted. Local check: register two users, create a transaction as A, then GET/PUT/DELETE its id with B's token; each must return 404.

## Batch 3 - React foundation, design system, auth pages
Created (frontend/): index.html, vite.config.js (dev proxy /api -> :5000), .env.example, src/main.jsx, App.jsx, styles/{tokens,global}.css, services/api.js (Axios + token interceptor + error parser), context/AuthContext.jsx, components/{Icons,FormField,ProtectedRoute,Sidebar}.jsx, layouts/{AppLayout,AuthLayout}.jsx, pages/{AuthForm,Login,Register,NotBuilt}.jsx, utils/format.js (INR/date formatting, validators).
Features: login and register with client-side validation and server error display; token stored in localStorage and attached to requests; session restore via /auth/me; protected and guest-only routes; sticky sidebar (Dashboard, Transactions, Budgets, Savings Goals, Analytics, Reports, Logout) that becomes a slide-in drawer on mobile (Escape and scrim close it); auth screens use a decorative curve with no data. Dashboard, Transactions, Budgets, Goals, Analytics and Reports routes show an honest "Not built yet" placeholder.

### Tests executed
`npm run build` in frontend: **succeeded** (106 modules, JS 236 kB / 79 kB gzip).

### NOT verified
Visual appearance in a browser (no browser in the build sandbox), real login against the API, mobile drawer behaviour, and the Google Fonts load. No frontend unit tests exist yet.

## Batch 4 - Dashboard and Transactions
Backend created: services/dashboardService.js, controllers/dashboardController.js, routes/dashboardRoutes.js, tests/dashboard.test.js. Modified: utils/dateRange.js (monthKeysBack), app.js (mounted /api/dashboard).
Frontend created: pages/{Dashboard,Transactions,TransactionModal}.jsx; components/{BalanceChart,CategoryDonut,TransactionRow,Modal,PageState}.jsx; services/{dashboardService,transactionService}.js; utils/categories.js; styles/app.css. Modified: FormField (select/textarea via `as`), format.js (local-date helpers, compact INR, month labels), App.jsx, main.jsx.
Features: Dashboard with net balance through the selected month, change vs end of last month, 3M/6M/12M area chart, month picker, income/expense/net-savings cards with previous-month comparison and savings rate, category donut with legend, recent transactions, empty/loading/error states. Transactions page with search (debounced), type/category/date-range filters, 4 sort options, pagination, add/edit modal with validation and server-error display, delete confirmation, summary strip over all matches.

### Tests executed
Backend `npm test`: **36/36 passed** (new: 7 dashboard tests covering month-key rollover, % change with zero previous, savings rate including negative/zero income, cumulative balance with opening balance and negative result, category percentages, empty breakdown, 401 on the route).
Frontend `npm run build`: **succeeded** (JS 678 kB / 199 kB gzip; Vite warns the chunk exceeds 500 kB, code-splitting planned for Batch 9).

### NOT verified
The /api/dashboard aggregation against real MongoDB (series, opening balance, category totals); all Dashboard/Transactions UI behaviour and appearance in a browser; end-to-end create/edit/delete from the UI. No frontend tests.

### Definitions used
Hero balance = all income minus all expenses dated up to the end of the selected month (not a bank balance). "Change" = balance now minus balance at end of previous month; percent shown only when the previous balance is above 0.

## Batch 5 - Budgets and Savings Goals
Backend created: models/{Budget,Goal}.js, services/{budgetService,goalService}.js, controllers/{budgetController,goalController}.js, routes/{budgetRoutes,goalRoutes}.js, tests/budgetsGoals.test.js. Modified: app.js (mounted /api/budgets, /api/goals), services/dashboardService.js (adds `budgets` and `goals` to the dashboard payload).
Frontend created: pages/{Budgets,BudgetModal,Goals,GoalModal}.jsx; components/{ProgressBar,ConfirmDelete}.jsx; services/{budgetService,goalService}.js. Modified: Dashboard.jsx (Budget status and Savings goals widgets), App.jsx, app.css.
Features: monthly category budgets (unique per user+category+month, duplicate gives 409), spent/remaining/percent/over-by computed from real expense transactions, "Nearing limit" at >= 80% and "Over budget" above 100%, alert banners; savings goals with target, saved, date, progress %, remaining, completed flag, overdue flag, 25/50/75/100 milestones, estimated monthly amount needed, and contributions (POST /api/goals/:id/contributions increments saved amount and logs history).

### Tests executed
Backend `npm test`: **54/54 passed** (new: 18). Covers budget status at 79.99/80/100/100.01% boundaries, paise-exact comparison, over-by, zero spend; goal progress at 0/50/over-saved, milestones, overdue, required monthly; model validation (income category rejected for budgets, zero limit, bad month, missing/negative goal fields); 401 on all new routes.
Frontend `npm run build`: **succeeded**.

### NOT verified
Budget overview and goal contribution flows against a real MongoDB (including the duplicate-budget 409 and cross-user isolation); all new UI in a browser.

### Definitions used
Budget % used = spent / limit x 100. Exactly 100% is "warning"; "exceeded" means strictly above the limit. Goal percent is capped at 100; milestone flags use the uncapped ratio. Required monthly = remaining / max(1, round(days left / 30.44)), shown as an estimate and hidden when the goal is completed or overdue.

## Batch 6 - Analytics, Smart Spending Insights, Where Did My Money Go?
Backend created: services/{analyticsService,insightService}.js, controllers/analyticsController.js, routes/analyticsRoutes.js, tests/analytics.test.js. Modified: app.js (mounted /api/analytics).
Frontend created: pages/Analytics.jsx; components/{AnalyticsCharts,InsightsCard}.jsx; services/analyticsService.js. Modified: CategoryDonut (optional click selection), Dashboard.jsx (insights card), App.jsx, app.css.
Features: monthly income/expense/net series (3/6/12 months); previous-month comparison for income, expenses and net; category spending with percentages and per-category change vs last month; highest-spending category; zero-filled daily spending for the month; per-category transaction breakdown (GET /api/analytics/category/:category); rule-based insights (biggest category, overall spending change >= 10%, category rise/fall >= 20% and >= Rs 500, new category spending, budget over/near limit, overspending, savings rate vs 20% rule of thumb, no-income prompt), each with its source numbers; interactive donut where selecting a slice or legend row lists that category's transactions.

### Tests executed
Backend `npm test`: **68/68 passed** (new: 14). Covers category comparison (percent, change, categories only in last month, null % when no previous spend, empty), daily zero-fill and month lengths incl. leap Feb, each insight rule, minimum-amount filtering, ordering with danger first, no-data returns nothing, budget insights, 401 on all analytics routes. One test initially failed because of wrong test data (a +Rs 1,000 / +20% rise is correctly flagged); the test was corrected, not the rule.
Frontend `npm run build`: **succeeded**.

### NOT verified
Analytics aggregations against real MongoDB; all new UI in a browser (chart rendering, donut click behaviour); insights on real data.

### Insight thresholds (insightService.js)
CATEGORY_CHANGE_PCT 20, MIN_CATEGORY_DIFF 500, OVERALL_CHANGE_PCT 10, SAVINGS_TARGET_PCT 20, MAX_INSIGHTS 8. The 20% savings target is labelled a common rule of thumb.

## Batch 7 - Financial Health Score, Reports, Recurring transactions
Backend created: services/{healthScoreService,reportService,recurringService}.js, models/Recurring.js, utils/csv.js, controllers/{healthScore,report,recurring}Controller.js, routes/{healthScore,report,recurring}Routes.js, tests/batch7.test.js. Modified: app.js (mounted /api/health-score, /api/reports, /api/recurring).
Frontend created: components/HealthScoreCard.jsx; pages/{Reports,Recurring,RecurringModal,TransactionsHub}.jsx; services/{reportService,recurringService}.js. Modified: analyticsService.js (getHealthScore), Dashboard.jsx (health score card beside insights), App.jsx, app.css (print styles).
Features:
- Health score 0-100 with five weighted components shown individually; components lacking data are excluded and the score re-normalised; "not enough data" when there is no income and fewer than 5 transactions, or fewer than 2 usable components; disclaimer always attached.
- Monthly report (income, expenses, net, savings rate, vs last month, top categories, budget performance, savings progress, observations, health score); authenticated CSV download of the month's transactions (CRLF, BOM, quote escaping, formula-injection guard); print-friendly layout for "Print or save as PDF" via the browser (no server-side PDF).
- Recurring items (weekly/monthly/yearly) with pause/resume, monthly-equivalent cost, due status, and "Generate due transactions", which creates real transactions marked isRecurring and advances the due date. Each occurrence is claimed with a compare-and-set update so repeated or concurrent runs should not duplicate (logic implemented, not exercised against a database). Catch-up capped at 24 occurrences per item per run. Month-end dates keep their anchor day (31 Jan -> 28 Feb -> 31 Mar).
- Recurring lives on the Transactions page as a second tab (`/transactions?tab=recurring`) to keep the sidebar at the seven specified items.

### Tests executed
Backend `npm test`: **93/93 passed** (new: 25) - weights sum to 100; score cases (100, partial, 0, insufficient, all components, disclaimer); next-due-date (weekly, month-end clamping and restore, leap February, December rollover, Feb-29 yearly); monthly equivalents; CSV escaping and injection guard; Recurring model validation; 401 on all new routes.
Frontend `npm run build`: **succeeded** (732 modules).

### NOT verified
Everything that needs MongoDB: health score and report aggregation on real data, CSV export, generate-due creating transactions and the idempotency claim. Browser behaviour: score ring, report layout, print output, CSV download, recurring screens. No frontend tests.

### Definitions used
Savings: 20% rate or more = full points. Income vs expenses: spend at or below 50% of income = full, at or above 100% = zero. Budgets: within limit 1, near limit 0.75, exceeded 0. Pattern: average of (top category share, 50% or less best, 80% or more zero) and (spending change vs last month, zero or less best, +50% or more zero). Goals: average progress percent. Bands: 80+ Strong, 60-79 Good, 40-59 Fair, below 40 Needs attention.

## Batch 8A - What-If Simulator, No-Spend Challenge, Subscription and Bill Tracker, Smart Purchase Decision Tool
Backend created: services/{simulatorService,challengeService,subscriptionService,purchaseService}.js, models/Challenge.js, controllers/toolsController.js, routes/toolsRoutes.js, tests/tools.test.js. Modified: app.js (mounted /api/tools).
Frontend created: layouts/ToolsLayout.jsx (tab row), pages/{WhatIf,Challenges,Subscriptions,PurchaseCheck}.jsx, services/toolsService.js. Modified: App.jsx (routes /tools/what-if, /tools/challenges, /tools/subscriptions, /tools/purchase), Dashboard.jsx ("Planning tools" links card), app.css. The sidebar still has only the seven specified items; tools are reached from the Dashboard card and the tools tab row.
Features:
- What-if: up to 5 changes (spend less in a category, earn more, add an expense) projected over 1-60 months from the average of the last 3 full months that have data; cuts are capped at what is actually spent in that category; labelled as an estimate.
- No-spend challenge: all spending or one category, up to 366 days; progress from real expense transactions (clean days, slips, current and best streak, spent total, success rate, day-by-day dots); the client sends its local date as `today`.
- Subscriptions and bills: built on Recurring expenses; monthly and yearly cost, upcoming payments in the next 30 days (several for weekly items), overdue flagged, per-item yearly cost.
- Purchase check: effect on this month's category budget, comparison with average monthly surplus, and possible delay to the nearest incomplete goal; verdict is "fits comfortably", "worth a second look" or "a stretch right now" with the numbers shown; no buy/don't-buy advice.

### Bug found by tests and fixed
Category averages in the what-if baseline were rounded per month before summing (3 x 1666.67 = 5000.01). Now summed first, divided and rounded once.

### Tests executed
Backend `npm test`: **123/123 passed** (new: 30). Three initial failures were wrong expectations in my tests (baseline arithmetic, and an exact-80% budget case that is correctly a caution); the fourth was the rounding bug above, which was fixed in the code. Covers baseline averaging over months with data, capped and stacked cuts, projections, challenge status/streaks/slips/single-day, spend grouping by category, challenge model limits, annual cost, upcoming occurrences, purchase verdicts and notes, and 401 on all new routes.
Frontend `npm run build`: **succeeded** (738 modules).

### NOT verified
Database-backed paths (baseline aggregation, challenge listing, subscription listing, purchase check end to end) and all new UI in a browser. Request validation errors (400) for the new endpoints are implemented but only the 401 path is tested without a database.

## Batch 8B - Cash-Flow Forecast, Receipt OCR, Spending Calendar, Goal Trade-Offs
Backend created: services/{forecastService,heatmapService}.js, tests/tools2.test.js. Modified: services/goalService.js (averageMonthlyContribution, estimateCompletion, tradeOff, getTradeOff, addMonthsUTC), controllers/{tools,goal}Controller.js, routes/{tools,goal}Routes.js.
New endpoints: GET /api/tools/forecast?today=&months=, GET /api/tools/heatmap?month=, GET /api/goals/:id/tradeoff?change=.
Frontend created: pages/{Forecast,Heatmap,TradeOffModal}.jsx, components/ReceiptScanner.jsx, utils/receiptParser.js, utils/receiptParser.test.js. Modified: TransactionModal.jsx (Scan a receipt), Goals.jsx ("What if?"), BalanceChart.jsx (props), ToolsLayout.jsx (two new tabs), services, App.jsx, app.css, package.json (tesseract.js dependency; `npm test` runs the parser tests with Node's built-in runner).
Features:
- Forecast: current month's remainder plus the next 3, 6 or 12 months. Variable income/expense = the larger of the recent average (non-recurring transactions only) and what is already known for the month; active recurring items are added on their due dates; future-dated transactions count as known; starting point is the all-time net recorded up to today. Warns about the first month the estimate goes below zero. Always labelled an estimate.
- Spending calendar: Monday-first month grid, five intensity levels relative to the busiest day, accessible per-day labels, totals, spend/no-spend days and busiest day.
- Goal trade-offs: average contribution over the last 90 days, completion date at the current pace, +/- a chosen amount, and the amount needed to hit the target date (days early/late), plus estimated dates for the unreached 25/50/75% milestones.
- Receipt OCR: browser-side Tesseract.js (lazy-loaded chunk, only when "Scan a receipt" is used). The parser extracts total, date and merchant. The result only pre-fills the Add Transaction form and a notice asks the user to check every field; nothing is saved automatically. Available when adding, not editing.

### Bugs found by tests and fixed
1. Receipt parser: the "5 Nov 2026" date pattern accepted any three letters and could span lines, so "00 / GST 18" was stripped as a date and deleted real amounts. It now accepts only real month names within a single line.
2. Forecast warning named the month with the lowest balance; it now names the first month the estimate goes negative (a test expectation I had written correctly exposed this).
Two further failures were wrong expectations in my own tests (Nov 2026 needs six calendar weeks; a test date was after the test's "today").

### Tests executed
Backend `npm test`: **144/144 passed** (new: 21 in tests/tools2.test.js - forecast maths including partial current month, recurring schedule and overdue handling, known future transactions, negative-balance warning, insufficient data; heatmap levels and calendar layout; goal trade-offs incl. month-end clamping, young goals, no contributions, milestones, completed goals; 401 on the new routes).
Frontend `npm test` (node --test): **16/16 passed** for the receipt parser (grand total vs sub total/tax, Rs and Indian digit grouping, wrapped amounts, phone/date exclusion, fallbacks, date formats, dd/mm vs mm/dd, future/invalid/ancient dates, merchant skipping, empty input).
Frontend `npm run build`: **succeeded** (794 modules; Tesseract is split out and loaded on demand).

### NOT verified
- **OCR has not been run on any real receipt or image.** The parser was tested only on typed sample text. Real OCR output is noisier, and accuracy will depend on photo quality. The Tesseract worker downloads English language data from a CDN on first use, so scanning needs an internet connection.
- All database-backed paths for the forecast, heatmap and trade-off endpoints.
- All new pages in a browser (calendar layout, forecast chart, trade-off modal, scanner UI).

## Batch 9 - Testing, integration, polish, documentation
Created: backend/tests/integration/api.test.js (runs only with MONGODB_TEST_URI), backend/tests/security.test.js, backend/middleware/rejectOperatorKeys.js, backend/config/env.js, frontend/src/e2e/app.e2e.test.jsx. Rewrote README.md and TECHNICAL_DOCUMENTATION.md; updated DEVELOPMENT_RULES.md.
Modified: server.js (refuses to start on bad configuration), app.js (operator-key rejection, optional TRUST_PROXY), authRoutes (password 8-72), User model, transactionService (summarize refuses unscoped filters), frontend App.jsx (lazy routes + Suspense), Modal (focus trap, aria-labelledby), AppLayout (skip link), styles (contrast, mobile drawer hidden from keyboard when closed, 44px touch targets on touch devices), month inputs (only accept YYYY-MM), WhatIf table scrolls.
Removed: pages/NotBuilt.jsx. Renamed: components/TransactionRow.jsx -> TransactionLine.jsx.

### Real database in the build sandbox
The official MongoDB download is blocked in the sandbox, but conda-forge was reachable, so MongoDB server 8.3.7 was installed from there (micromamba) and run locally. This allowed the integration and end-to-end tests below to run against a real database for the first time. Earlier batches' log entries saying "DB paths unverified" are superseded by the results below for everything those tests cover.

### Tests executed (all against the final code)
- Backend unit tests: **152 passed** with no database.
- Backend integration tests (real MongoDB 8.3.7): **18 passed**, 170 total with the unit tests. They cover: registration/hashing/duplicate/login/no account enumeration/deleted-user token; operator injection; transaction CRUD, validation, filters, search, sort, pagination and totals; dashboard and analytics figures checked against hand-computed values; budgets incl. exact 80% and duplicates; goals, contributions, milestones, trade-off; reports and CSV incl. formula injection; recurring generate-due (idempotent, month-end clamping, pause, three simultaneous runs without duplicates); what-if, forecast, purchase check, challenges, subscriptions, heatmap; and cross-user isolation (404 on 13 read/write attempts across 5 record types plus list isolation).
- Real server smoke test: refuses to start with missing JWT_SECRET (exit 1) and with a weak production secret (exit 1); with valid config it connects, serves health, register, create transaction, dashboard, and answers a CORS preflight.
- Frontend receipt parser (node --test): **16 passed**.
- Frontend end-to-end (React app in jsdom against the live API and MongoDB): **18 passed** - register with client and server validation, logout, wrong password, login, add/edit/filter/delete transactions, dashboard figures and health score, budget warning at exactly 80% then over-budget, goal creation/contribution/milestone/trade-off dialog with Escape to close, recurring item, all 8 report/analytics/tools routes rendering real data without error blocks, purchase check, challenge creation, logged-out redirect.
- Frontend production build: **succeeded**; main bundle 237 kB (80 kB gzip), down from about 750 kB, with pages and the OCR library loaded on demand.
- Data-isolation audit: all 37 model queries in services were checked mechanically for user scoping; one helper (summarize) accepted a pre-built filter, so it now throws if the filter has no user.

### Issues found and fixed during this batch
- Contrast: faint text (#6f6690) was 3.5:1 (below 4.5:1 AA) and white on the lighter violet button/pill was 4.2:1; both changed (to #8e84b0 at 5.4:1 and #7a4af5/#6d3df0 at 5.1-5.9:1).
- The off-screen mobile drawer was still reachable by keyboard; it is now hidden until opened.
- Modals did not trap keyboard focus; they now do.
- Passwords over 72 characters were silently truncated by bcrypt; they are now rejected.
- Test-only corrections (not product bugs): selector ambiguity where a header and an empty-state button share a label; a heatmap expectation that did not account for the Rent transaction generated earlier in the same test run.

### NOT verified
- **Visual appearance and layout in any real browser** (there was none available): spacing, charts' look, the purple design, mobile drawer animation, print/PDF output, CSV opening in Excel. The jsdom tests check behaviour and content, not looks.
- Receipt OCR on real images (the Tesseract worker was never executed; only the text parser was tested, on typed samples).
- Any MongoDB version other than 8.3.7; production deployment, load or large-data performance; browsers other than the simulated one (e.g. Safari's missing month input).

## Batch 9 (continued) - Visual review in a real browser
Firefox 160 and geckodriver were installed from conda-forge (the same route that provided MongoDB) and driven with Selenium against a local API and MongoDB seeded with sample data. Every page was captured at 1440 px and key pages at about 500 px, and the screenshots were reviewed. Screenshots are in docs/screenshots/.

### Defects found by looking at the pages (none were caught by the automated tests) and fixed
1. **Mobile layout overflow:** on phones the filters and tables pushed the whole page wider than the screen (Amount column off-screen). The layout column did not allow shrinking; fixed with `minmax(0, 1fr)` so tables scroll inside their own card.
2. **Mobile donut chart not drawn:** the chart container collapsed to zero width (auto margins in a one-column grid); it now has an explicit width.
3. **Mobile navigation drawer was see-through:** page content showed behind the menu; now opaque.
4. **Login page:** the decorative curve ended in a hard vertical cut and ran through the headline; it now fades out and the headline sits above it.
5. **Misleading comparisons in an unfinished month:** on 23 Nov the app said "Spending is down 46.6%" and "Shopping fell 100%" because a partial month was compared with a full one, and the health score gave itself credit for the same thing. Insights now skip falls, the score skips that check, and a note appears (see TECHNICAL_DOCUMENTATION.md, "Month in progress").
6. **Spending calendar** counted days that had not happened yet as no-spend days ("22 with none" when 8 of them were in the future); upcoming days are now shown dashed and not counted.
7. Polish: "fell 100%" now reads "No Shopping spending this month"; the tools tab row scrolls on phones instead of wrapping to three lines; the bright native scrollbar under tables now matches the dark theme.

### Tests after these changes
Backend: **178 passed** (160 unit + 18 real-MongoDB integration; new tests cover month-in-progress insights, health score and heatmap upcoming days). Frontend end-to-end: **18 passed**. Frontend parser: **16 passed**. Production build succeeds.

### Still NOT verified
Browsers other than Firefox, real phones and touch behaviour, the web fonts as intended, print/PDF output, CSV in Excel, receipt OCR on real images, MongoDB versions other than 8.3.7. The scrollbar styling was added after the last screenshots were taken and has not been looked at.


<!-- // -->