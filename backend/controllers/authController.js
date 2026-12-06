const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');
const { signToken } = require('../utils/token');

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.findOne({ email: email.toLowerCase() })) throw new ApiError(409, 'Email already registered');
  const user = await User.create({ name, email, password });
  ok(res, { user, token: signToken(user._id) }, 'Registered successfully', 201);
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  // Same message for unknown email and wrong password (no account enumeration)
  if (!user || !(await user.comparePassword(password))) throw new ApiError(401, 'Invalid email or password');
  ok(res, { user, token: signToken(user._id) }, 'Logged in');
});

exports.me = asyncHandler(async (req, res) => ok(res, { user: req.user }));

// JWTs are stateless: the client discards the token. Endpoint exists for a consistent API.
exports.logout = asyncHandler(async (_req, res) => ok(res, null, 'Logged out'));
