const router = require('express').Router();
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const ctrl = require('../controllers/authController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts, try again later' },
});

const email = body('email').isEmail().withMessage('Valid email is required').normalizeEmail();

router.post(
  '/register',
  limiter,
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2-60 characters'),
    email,
    body('password').isLength({ min: 8, max: 72 }).withMessage('Password must be 8-72 characters'),
  ],
  validate,
  ctrl.register
);
router.post('/login', limiter, [email, body('password').notEmpty().withMessage('Password is required')], validate, ctrl.login);
router.get('/me', protect, ctrl.me);
router.post('/logout', protect, ctrl.logout);

module.exports = router;
