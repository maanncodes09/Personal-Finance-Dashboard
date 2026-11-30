# Development Rules

## Technology restrictions
MERN only: MongoDB, Express, React (Vite), Node.js, Mongoose, plain JavaScript, JWT, bcryptjs, Recharts, React Router, Axios. No Java/Spring/SQL.

## Conventions
- Backend: CommonJS. Layers: routes -> validation -> controller -> service -> model. Business math lives in `services/`, never in controllers or React components.
- Every controller wraps with `asyncHandler`; throw `ApiError` for expected failures.
- API envelope: success `{ success, message, data }`; failure `{ success:false, message, errors? }`.
- Every data query is scoped by `req.user._id`. Fetching by id must also filter by owner.
- Money is stored as Number in rupees, rounded to 2 decimals at calculation boundaries. Amounts must be > 0; the type (income/expense) carries the sign.
- Dates are stored as UTC `Date`. "Month" boundaries are computed in one shared util (`utils/dateRange.js`, Batch 2) using UTC start-inclusive, end-exclusive ranges.
- No hardcoded financial totals or fake insights. All figures come from the DB.
- Never commit `.env`; only `.env.example`.
- Every model query must be scoped by `req.user._id`; an integration test checks cross-user isolation for every record type. New record types must be added to that test.
- Request keys starting with `$` or containing `.` are rejected globally; do not rely on this instead of validation.
- Keep pure calculations in services so they can be unit-tested without a database; test boundaries (0, exact thresholds, month ends, leap years).
- A feature is only "done" when tested at the level the docs claim; do not describe unverified behaviour as working.
- Pages are lazy-loaded in `App.jsx`; add new pages the same way. Colours must meet WCAG AA contrast (4.5:1 for text) against their background.

## Design system (frontend, from Batch 3)
Near-black background (#07050d), deep purple gradients, dark plum cards (#150f24), electric violet (#8b5cf6) and lavender (#c4b5fd) accents, subtle purple borders, rounded 20px cards, pill controls, large bold white figures, dashed minimal chart grids. Design tokens live as CSS variables in `frontend/src/styles/tokens.css`.

## Decisions
- Logout is client-side token discard (stateless JWT); `/api/auth/logout` exists for API consistency.
- Login returns the same error for unknown email and wrong password.
- Auth endpoints are rate-limited (50 per 15 min per IP).
- OCR (Batch 8): client-side Tesseract.js is the planned approach, with mandatory user confirmation before saving.

<!-- // -->