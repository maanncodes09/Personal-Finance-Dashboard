const mongoose = require('mongoose');

const contributionSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: [0.01, 'Contribution must be greater than 0'] },
    date: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { _id: true }
);

const goalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: [true, 'Goal name is required'], trim: true, minlength: 1, maxlength: 80 },
    targetAmount: { type: Number, required: [true, 'Target amount is required'], min: [0.01, 'Target must be greater than 0'] },
    savedAmount: { type: Number, default: 0, min: [0, 'Saved amount cannot be negative'] },
    targetDate: { type: Date, required: [true, 'Target date is required'] },
    contributions: { type: [contributionSchema], default: [] },
  },
  { timestamps: true }
);

goalSchema.set('toJSON', { transform: (_d, r) => { delete r.__v; return r; } });

module.exports = mongoose.model('Goal', goalSchema);
