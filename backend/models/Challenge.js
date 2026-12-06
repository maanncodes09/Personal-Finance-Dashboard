const mongoose = require('mongoose');
const { EXPENSE_CATEGORIES } = require('../utils/constants');

const DAY = 86400000;

const challengeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 80 },
    // Empty category = no spending at all; otherwise no spending in that category.
    category: { type: String, enum: { values: ['', ...EXPENSE_CATEGORIES], message: 'Invalid category' }, default: '' },
    startDate: { type: Date, required: [true, 'Start date is required'] },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: [
        { validator() { return !this.startDate || this.endDate >= this.startDate; }, message: 'End date must be on or after the start date' },
        { validator() { return !this.startDate || (this.endDate - this.startDate) / DAY < 366; }, message: 'A challenge can last at most 366 days' },
      ],
    },
  },
  { timestamps: true }
);

challengeSchema.set('toJSON', { transform: (_d, r) => { delete r.__v; return r; } });

module.exports = mongoose.model('Challenge', challengeSchema);
