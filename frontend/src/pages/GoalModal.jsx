import { useState } from 'react';
import FormField from '../components/FormField';
import Modal from '../components/Modal';
import { createGoal, updateGoal } from '../services/goalService';
import { parseError } from '../services/api';

export default function GoalModal({ goal, onClose, onSaved }) {
  const editing = Boolean(goal);
  const [form, setForm] = useState({
    name: goal?.name || '',
    targetAmount: goal ? String(goal.targetAmount) : '',
    savedAmount: goal ? String(goal.savedAmount) : '',
    targetDate: goal ? goal.targetDate.slice(0, 10) : '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!form.name.trim()) found.name = 'Give your goal a name';
    if (!(Number(form.targetAmount) > 0)) found.targetAmount = 'Enter a target greater than 0';
    if (form.savedAmount !== '' && Number(form.savedAmount) < 0) found.savedAmount = 'Saved amount cannot be negative';
    if (!form.targetDate) found.targetDate = 'Choose a target date';
    setErrors(found); setFormError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    const body = { name: form.name.trim(), targetAmount: Number(form.targetAmount), savedAmount: Number(form.savedAmount || 0), targetDate: form.targetDate };
    try {
      if (editing) await updateGoal(goal._id, body); else await createGoal(body);
      onSaved();
    } catch (err) {
      const p = parseError(err);
      setErrors(p.fieldErrors); setFormError(p.message); setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit goal' : 'New savings goal'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-alert" role="alert">{formError}</div>}
        <FormField label="Goal name" maxLength={80} value={form.name} onChange={set('name')} error={errors.name} placeholder="Laptop, trip, emergency fund" />
        <div className="grid-2">
          <FormField label="Target amount (₹)" type="number" inputMode="decimal" min="0" step="0.01" value={form.targetAmount} onChange={set('targetAmount')} error={errors.targetAmount} />
          <FormField label="Saved so far (₹)" type="number" inputMode="decimal" min="0" step="0.01" value={form.savedAmount} onChange={set('savedAmount')} error={errors.savedAmount} placeholder="0" />
        </div>
        <FormField label="Target date" type="date" value={form.targetDate} onChange={set('targetDate')} error={errors.targetDate} />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create goal'}</button>
        </div>
      </form>
    </Modal>
  );
}
