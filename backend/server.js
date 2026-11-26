require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { validateEnv } = require('./config/env');

const problems = validateEnv();
if (problems.length) {
  console.error(`Configuration error:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`)))
  .catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
