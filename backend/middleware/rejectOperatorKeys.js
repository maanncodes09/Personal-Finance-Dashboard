const ApiError = require('../utils/ApiError');

// Defence in depth against NoSQL operator injection ({"email": {"$gt": ""}}, "a.b" paths).
// No legitimate request in this API uses keys starting with "$" or containing ".".
function findBadKey(value, depth = 0) {
  if (depth > 10) return '(too deeply nested)';
  if (Array.isArray(value)) {
    for (const item of value) { const bad = findBadKey(item, depth + 1); if (bad) return bad; }
  } else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) return key;
      const bad = findBadKey(v, depth + 1);
      if (bad) return bad;
    }
  }
  return null;
}

module.exports = (req, _res, next) => {
  const bad = findBadKey(req.body) || findBadKey(req.query) || findBadKey(req.params);
  next(bad ? new ApiError(400, 'Request contains invalid field names') : undefined);
};
module.exports.findBadKey = findBadKey;
