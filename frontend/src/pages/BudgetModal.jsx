import { useState } from 'react';
import FormField from '../components/FormField';
import Modal from '../components/Modal';
import { createBudget, updateBudget } from '../services/budgetService';
import { parseError } from '../services/api';

export default function BudgetModal({ budget, month, categories, usedCategories, onClose, onSaved }) {
  const editing = Boolean(budget);
  const available = categories.filter((c) => c === budget?.category || !usedCategories.includes(c));
  const [category, setCategory] = useState(budget?.category || '');
  const [limit, setLimit] = useState(budget ? String(budget.limit) : '');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!category) found.category = 'Choose a category';
    if (!(Number(limit) > 0)) found.limit = 'Enter a limit greater than 0';
    setErrors(found); setFormError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (editing) await updateBudget(budget._id, { category, limit: Number(limit) });
      else await createBudget({ category, month, limit: Number(limit) });
      onSaved();
    } catch (err) {
      const p = parseError(err);
      setErrors(p.fieldErrors); setFormError(p.message); setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit budget' : 'Add budget'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-alert" role="alert">{formError}</div>}
        <FormField as="select" label="Category" value={category} onChange={(e) => setCategory(e.target.value)} error={errors.category}>
          <option value="">Select a category</option>
          {available.map((c) => <option key={c}>{c}</option>)}
        </FormField>
        <FormField label="Monthly limit (₹)" type="number" inputMode="decimal" min="0" step="0.01" value={limit} onChange={(e) => setLimit(e.target.value)} error={errors.limit} />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add budget'}</button>
        </div>
      </form>
    </Modal>
  );
}
