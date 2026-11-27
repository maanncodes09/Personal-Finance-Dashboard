import { useEffect, useState } from 'react';
import FormField from '../components/FormField';
import Modal from '../components/Modal';
import { createRecurring, updateRecurring } from '../services/recurringService';
import { parseError } from '../services/api';
import { todayISO } from '../utils/format';

export default function RecurringModal({ item, meta, onClose, onSaved }) {
  const editing = Boolean(item);
  const [form, setForm] = useState({
    title: item?.title || '',
    type: item?.type || 'expense',
    amount: item ? String(item.amount) : '',
    category: item?.category || '',
    frequency: item?.frequency || 'monthly',
    nextDueDate: item ? item.nextDueDate.slice(0, 10) : todayISO(),
    paymentMethod: item?.paymentMethod || 'UPI',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const categories = form.type === 'income' ? meta.incomeCategories : meta.expenseCategories;
  useEffect(() => {
    if (form.category && !categories.includes(form.category)) setForm((f) => ({ ...f, category: '' }));
  }, [form.type]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!form.title.trim()) found.title = 'Give it a name, like Rent or Netflix';
    if (!(Number(form.amount) > 0)) found.amount = 'Enter an amount greater than 0';
    if (!form.category) found.category = 'Choose a category';
    if (!form.nextDueDate) found.nextDueDate = 'Choose a date';
    setErrors(found); setFormError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    const body = { ...form, title: form.title.trim(), amount: Number(form.amount) };
    try {
      if (editing) await updateRecurring(item._id, body); else await createRecurring(body);
      onSaved();
    } catch (err) {
      const p = parseError(err);
      setErrors(p.fieldErrors); setFormError(p.message); setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit recurring item' : 'Add recurring item'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-alert" role="alert">{formError}</div>}
        <div className="pills seg" role="group" aria-label="Type">
          {['expense', 'income'].map((t) => (
            <button key={t} type="button" className={`pill${form.type === t ? ' on' : ''}`} aria-pressed={form.type === t} onClick={() => setForm((f) => ({ ...f, type: t }))}>{t === 'expense' ? 'Expense' : 'Income'}</button>
          ))}
        </div>
        <FormField label="Name" maxLength={80} value={form.title} onChange={set('title')} error={errors.title} placeholder="Rent, Netflix, EMI" />
        <div className="grid-2">
          <FormField label="Amount (₹)" type="number" inputMode="decimal" min="0" step="0.01" value={form.amount} onChange={set('amount')} error={errors.amount} />
          <FormField as="select" label="Repeats" value={form.frequency} onChange={set('frequency')} error={errors.frequency}>
            <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option>
          </FormField>
        </div>
        <FormField as="select" label="Category" value={form.category} onChange={set('category')} error={errors.category}>
          <option value="">Select a category</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </FormField>
        <div className="grid-2">
          <FormField label={editing ? 'Next due date' : 'First due date'} type="date" value={form.nextDueDate} onChange={set('nextDueDate')} error={errors.nextDueDate} />
          <FormField as="select" label="Payment method" value={form.paymentMethod} onChange={set('paymentMethod')}>
            {meta.paymentMethods.map((m) => <option key={m}>{m}</option>)}
          </FormField>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add item'}</button>
        </div>
      </form>
    </Modal>
  );
}
