const mongoose = require('mongoose');
const { INCOME_CATEGORIES, EXPENSE_CATEGORIES, PAYMENT_METHODS, TYPES } = require('../utils/constants');

const recurringSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 80 },
    type: { type: String, enum: { values: TYPES, message: 'Type must be income or expense' }, required: true, default: 'expense' },
    amount: { type: Number, required: [true, 'Amount is required'], min: [0.01, 'Amount must be greater than 0'] },
    category: {
      type: String,
      required: [true, 'Category is required'],
      validate: {
        validator() { return (this.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).includes(this.category); },
        message: (p) => `"${p.value}" is not a valid category for this type`,
      },
    },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'Other' },
    frequency: { type: String, enum: { values: ['weekly', 'monthly', 'yearly'], message: 'Frequency must be weekly, monthly or yearly' }, required: true },
    nextDueDate: { type: Date, required: [true, 'Due date is required'] },
    anchorDay: { type: Number, min: 1, max: 31, required: true }, // original day of month, so Jan 31 -> Feb 28 -> Mar 31
    active: { type: Boolean, default: true },
    lastGeneratedAt: { type: Date },
  },
  { timestamps: true }
);

recurringSchema.index({ user: 1, active: 1, nextDueDate: 1 });
recurringSchema.set('toJSON', { transform: (_d, r) => { delete r.__v; return r; } });

module.exports = mongoose.model('Recurring', recurringSchema);
