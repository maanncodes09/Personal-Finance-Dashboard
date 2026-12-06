// const express = require('express');
// const cors = require('cors');
// const helmet = require('helmet');
// const { notFound, errorHandler } = require('./middleware/errorHandler');
// const rejectOperatorKeys = require('./middleware/rejectOperatorKeys');

// const app = express();
// // Set TRUST_PROXY=1 when running behind a reverse proxy so rate limiting sees real client IPs.
// if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || true);
// app.use(helmet());
// app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
// app.use(express.json({ limit: '1mb' }));
// app.use(rejectOperatorKeys);

// app.get('/api/health', (_req, res) => res.json({ success: true, message: 'OK', data: { uptime: process.uptime() } }));
// app.use('/api/auth', require('./routes/authRoutes'));
// app.use('/api/transactions', require('./routes/transactionRoutes'));
// app.use('/api/dashboard', require('./routes/dashboardRoutes'));
// app.use('/api/budgets', require('./routes/budgetRoutes'));
// app.use('/api/goals', require('./routes/goalRoutes'));
// app.use('/api/analytics', require('./routes/analyticsRoutes'));
// app.use('/api/health-score', require('./routes/healthScoreRoutes'));
// app.use('/api/reports', require('./routes/reportRoutes'));
// app.use('/api/recurring', require('./routes/recurringRoutes'));
// app.use('/api/tools', require('./routes/toolsRoutes'));
// // Batch 9: integration tests, polish and final documentation.

// app.use(notFound);
// app.use(errorHandler);

// module.exports = app;



const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const rejectOperatorKeys = require('./middleware/rejectOperatorKeys');

const app = express();

// Set TRUST_PROXY=1 when running behind a reverse proxy.
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || true);
}

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use(rejectOperatorKeys);

app.get('/api/health', (_req, res) =>
  res.json({
    success: true,
    message: 'OK',
    data: { uptime: process.uptime() }
  })
);

// Core API routes
// Core API routes
// Core API routes

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/transactions', require('./routes/transactionRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use('/api/budgets', require('./routes/budgetRoutes'));
app.use('/api/goals', require('./routes/goalRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/health-score', require('./routes/healthScoreRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/recurring', require('./routes/recurringRoutes'));
app.use('/api/tools', require('./routes/toolsRoutes'));


app.use(notFound);
app.use(errorHandler);
module.exports = app;
