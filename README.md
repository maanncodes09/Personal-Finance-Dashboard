# Personal Finance Dashboard

A personal financial assistant that tells you where your money is going and helps you control it.
Built with the MERN stack: MongoDB, Express, React (Vite), Node.js, Mongoose, JWT, bcryptjs, Recharts. Currency is INR (₹).

## Features

| Area | What you get |
|---|---|
| Account | Register, login, logout, hashed passwords, JWT sessions, every record private to its owner |
| Income and expenses | Add, edit, delete; categories; payment method; search, filters, sort, date range, pagination |
| Dashboard | Net balance with 3/6/12-month chart, income, expenses, net savings, category donut, recent transactions, budget status, goal progress, insights, health score |
| Budgets | Monthly category budgets, spent / remaining / percent used, warning at 80%, over-budget alerts |
| Savings goals | Target, saved, date, progress, 25/50/75/100% milestones, contributions, "what if?" trade-offs |
| Analytics | Income vs expenses, daily spending, previous-month comparison, highest category, **Where Did My Money Go?** drill-down |
| Smart insights | Rule-based observations with the numbers behind them |
| Financial health score | Transparent 0-100 score with per-component points; says "not enough data" rather than guessing |
| Reports | Monthly report, CSV export, print-friendly layout for PDF |
| Recurring | Rent, bills, subscriptions; generate due items as real transactions |
| Planning tools | What-if simulator, no-spend challenges, subscription and bill tracker, purchase check, cash-flow forecast, spending calendar |
| Receipt scan | Optional in-browser OCR that pre-fills the Add Transaction form for you to confirm |

Forecasts, simulations, trade-offs and the health score are **estimates and educational indicators, not financial advice**, and are labelled that way in the app.

## Prerequisites
- Node.js 18 or newer
- MongoDB (local or Atlas). Quick local option: `docker run -d -p 27017:27017 mongo:7`

## Setup

```bash
# 1. Backend
cd backend
cp .env.example .env        # set JWT_SECRET and MONGODB_URI
npm install
npm run dev                 # http://localhost:5000  (health check: /api/health)

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173  (proxies /api to :5000)
```
Open http://localhost:5173 and create an account.

### Environment variables (`backend/.env`)
| Name | Required | Purpose |
|---|---|---|
| MONGODB_URI | yes | MongoDB connection string |
| JWT_SECRET | yes | Signing secret. In production it must be at least 32 random characters (the server refuses to start otherwise). Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| JWT_EXPIRES_IN | no | Token lifetime, default `7d` |
| PORT | no | API port, default `5000` |
| CLIENT_URL | no | Allowed CORS origin, default `http://localhost:5173` |
| TRUST_PROXY | no | Set to `1` behind a reverse proxy so rate limiting sees real client IPs |
| NODE_ENV | no | `production` enables stricter checks |

Frontend (`frontend/.env`, optional): `VITE_API_URL` is empty in development. Set it to the API origin if the API is served from a different host than the frontend in production.

Never commit `.env`.

## Testing

```bash
# Backend: 160 unit tests, no database needed (18 integration tests are skipped)
cd backend && npm test

# Backend with the real-database integration suite (18 more tests)
# WARNING: the database in the URI is DROPPED first. Use a throwaway database.
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/finance_test npm test

# Frontend: receipt parser tests (node --test); e2e is skipped unless an API is given
cd frontend && npm test

# Frontend end-to-end (React app in a simulated browser against a live API + MongoDB, 18 tests)
#   terminal 1: CLIENT_URL=http://localhost:5173 PORT=5055 npm start   (in backend/, with a throwaway MONGODB_URI)
#   terminal 2:
cd frontend && VITE_API_URL=http://localhost:5055 npm run test:e2e

# Production build
cd frontend && npm run build
```
The end-to-end test creates a throwaway user in the database the backend is using.

## Project structure
```
backend/
  config/        db connection, environment validation
  controllers/   thin request handlers
  middleware/    auth, validation, error handling, operator-key rejection
  models/        User, Transaction, Budget, Goal, Recurring, Challenge
  routes/        route definitions and request validation
  services/      all business logic and calculations (pure functions are unit-tested)
  utils/         constants, money rounding, date ranges, CSV, tokens
  tests/         unit tests; tests/integration needs MONGODB_TEST_URI
frontend/src/
  components/ context/ layouts/ pages/ services/ styles/ utils/ e2e/
```

## Security notes
- Passwords are hashed with bcrypt (12 rounds); lengths 8-72 characters (bcrypt ignores bytes beyond 72).
- JWT in an `Authorization: Bearer` header. The frontend keeps the token in `localStorage`, which is readable by any script on the page; the app has no user-generated HTML, but if you add some, consider httpOnly cookies instead.
- Every query is scoped to the logged-in user; other users' records return 404. This is covered by an integration test across all record types.
- Request keys beginning with `$` or containing `.` are rejected (NoSQL operator injection). Helmet, CORS allow-list, body size limit and rate limiting on login/register are enabled.
- CSV export neutralises spreadsheet formula injection.

## Screenshots
See `docs/screenshots/` (sample data, Firefox).

## Known limitations
- Visual review was done in one browser only: Firefox 160 (headless), at 1440 px and about 500 px widths, with sample data (see `docs/screenshots/`). Chrome, Safari, real phones, print/PDF output and CSV in Excel have not been checked. The web fonts could not load where the screenshots were taken, so the fallback font was what I saw.
- Receipt OCR has not been run on real receipt photos; accuracy depends on image quality, and the first scan downloads English language data from a CDN (internet required).
- Tested against MongoDB 8.3.7 only.
- Dates are handled in UTC; the app sends your local date where "today" matters, but a transaction entered just after local midnight near a UTC boundary may fall on the neighbouring day in some reports.
- `<input type="month">` is not supported by desktop Safari; there it appears as a text box (type `YYYY-MM`).
- No password reset, email verification or multi-currency support.
- No server-side PDF; use the browser's print dialog.
