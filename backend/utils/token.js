const jwt = require('jsonwebtoken');

exports.signToken = (userId) => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

exports.verifyToken = (token) => jwt.verify(token, process.env.JWT_SECRET);
