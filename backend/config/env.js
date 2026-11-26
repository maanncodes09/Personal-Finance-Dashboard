const PLACEHOLDER = 'replace-with-a-long-random-string';

// Returns a list of problems; the server refuses to start if there are any.
exports.validateEnv = (env = process.env) => {
  const problems = [];
  if (!env.MONGODB_URI) problems.push('MONGODB_URI is not set');
  if (!env.JWT_SECRET) problems.push('JWT_SECRET is not set');
  else if (env.NODE_ENV === 'production' && (env.JWT_SECRET.length < 32 || env.JWT_SECRET === PLACEHOLDER)) {
    problems.push('JWT_SECRET must be a random string of at least 32 characters in production');
  }
  return problems;
};
