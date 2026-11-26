const mongoose = require('mongoose');
const { INCOME_CATEGORIES, EXPENSE_CATEGORIES, PAYMENT_METHODS, TYPES } = require('../utils/constants');

const transactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: { values: TYPES, message: 'Type must be income or expense' }, required: [true, 'Type is required'] },
    amount: { type: Number, required: [true, 'Amount is required'], min: [0.01, 'Amount must be greater than 0'] },
    category: {
      type: String,
      required: [true, 'Category is required'],
      validate: {
        validator() {
          const allowed = this.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
          return allowed.includes(this.category);
        },
        message: (p) => `"${p.value}" is not a valid category for this transaction type`,
      },
    },
    description: { type: String, trim: true, maxlength: [200, 'Description is too long'], default: '' },
    date: { type: Date, default: Date.now },
    paymentMethod: { type: String, enum: { values: PAYMENT_METHODS, message: 'Invalid payment method' }, default: 'Other' },
    isRecurring: { type: Boolean, default: false },
  },
  { timestamps: true }
);

transactionSchema.index({ user: 1, date: -1 });
transactionSchema.index({ user: 1, type: 1, category: 1, date: -1 });

transactionSchema.set('toJSON', { transform: (_d, r) => { delete r.__v; return r; } });

module.exports = mongoose.model('Transaction', transactionSchema);
