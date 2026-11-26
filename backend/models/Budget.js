const mongoose = require('mongoose');
const { EXPENSE_CATEGORIES } = require('../utils/constants');

const budgetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: { type: String, required: [true, 'Category is required'], enum: { values: EXPENSE_CATEGORIES, message: 'Budgets apply to expense categories only' } },
    month: { type: String, required: [true, 'Month is required'], match: [/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM'] },
    limit: { type: Number, required: [true, 'Limit is required'], min: [0.01, 'Limit must be greater than 0'] },
  },
  { timestamps: true }
);

budgetSchema.index({ user: 1, month: 1, category: 1 }, { unique: true });
budgetSchema.set('toJSON', { transform: (_d, r) => { delete r.__v; return r; } });

module.exports = mongoose.model('Budget', budgetSchema);
