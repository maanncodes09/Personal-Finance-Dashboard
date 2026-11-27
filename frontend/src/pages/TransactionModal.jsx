import { useEffect, useState } from 'react';
import FormField from '../components/FormField';
import Modal from '../components/Modal';
import ReceiptScanner from '../components/ReceiptScanner';
import { createTransaction, updateTransaction } from '../services/transactionService';
import { parseError } from '../services/api';
import { todayISO } from '../utils/format';

export default function TransactionModal({ tx, meta, onClose, onSaved }) {
  const editing = Boolean(tx);
  const [form, setForm] = useState({
    type: tx?.type || 'expense',
    amount: tx ? String(tx.amount) : '',
    category: tx?.category || '',
    date: tx ? tx.date.slice(0, 10) : todayISO(),
    paymentMethod: tx?.paymentMethod || 'UPI',
    description: tx?.description || '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const categories = form.type === 'income' ? meta.incomeCategories : meta.expenseCategories;
  useEffect(() => {
    if (form.category && !categories.includes(form.category)) setForm((f) => ({ ...f, category: '' }));
  }, [form.type]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Receipt scan only pre-fills the form; the user still reviews and saves it.
  const fromReceipt = ({ amount, date, merchant }) =>
    setForm((f) => ({
      ...f,
      type: 'expense',
      amount: amount !== null ? String(amount) : f.amount,
      date: date || f.date,
      description: merchant && !f.description ? merchant : f.description,
    }));

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    const amount = Number(form.amount);
    if (!form.amount || !(amount > 0)) found.amount = 'Enter an amount greater than 0';
    if (!form.category) found.category = 'Choose a category';
    if (!form.date) found.date = 'Choose a date';
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body = { ...form, amount, description: form.description.trim() };
      if (editing) await updateTransaction(tx._id, body);
      else await createTransaction(body);
      onSaved();
    } catch (err) {
      const p = parseError(err);
      setErrors(p.fieldErrors);
      setFormError(p.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit transaction' : 'Add transaction'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-alert" role="alert">{formError}</div>}
        {!editing && <ReceiptScanner onResult={fromReceipt} />}
        <div className="pills seg" role="group" aria-label="Type">
          {['expense', 'income'].map((t) => (
            <button key={t} type="button" className={`pill${form.type === t ? ' on' : ''}`} aria-pressed={form.type === t} onClick={() => setForm((f) => ({ ...f, type: t }))}>
              {t === 'expense' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>
        <FormField label="Amount (₹)" type="number" inputMode="decimal" min="0" step="0.01" value={form.amount} onChange={set('amount')} error={errors.amount} />
        <FormField as="select" label="Category" value={form.category} onChange={set('category')} error={errors.category}>
          <option value="">Select a category</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </FormField>
        <div className="grid-2">
          <FormField label="Date" type="date" value={form.date} onChange={set('date')} error={errors.date} />
          <FormField as="select" label="Payment method" value={form.paymentMethod} onChange={set('paymentMethod')} error={errors.paymentMethod}>
            {meta.paymentMethods.map((m) => <option key={m}>{m}</option>)}
          </FormField>
        </div>
        <FormField label="Description" maxLength={200} value={form.description} onChange={set('description')} error={errors.description} placeholder="Optional" />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add transaction'}</button>
        </div>
      </form>
    </Modal>
  );
}
