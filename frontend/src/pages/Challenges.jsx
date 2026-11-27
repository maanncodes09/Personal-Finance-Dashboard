import { useCallback, useEffect, useState } from 'react';
import ConfirmDelete from '../components/ConfirmDelete';
import FormField from '../components/FormField';
import Modal from '../components/Modal';
import ProgressBar from '../components/ProgressBar';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import { createChallenge, deleteChallenge, listChallenges } from '../services/toolsService';
import { getCategories } from '../services/transactionService';
import { parseError } from '../services/api';
import { formatDate, formatINR, todayISO } from '../utils/format';

const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function ChallengeModal({ categories, onClose, onSaved }) {
  const [form, setForm] = useState({ title: '', category: '', startDate: todayISO(), endDate: addDays(todayISO(), 6) });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!form.title.trim()) found.title = 'Give the challenge a name';
    if (!form.startDate) found.startDate = 'Choose a start date';
    if (!form.endDate) found.endDate = 'Choose an end date';
    else if (form.endDate < form.startDate) found.endDate = 'End date must be on or after the start date';
    setErrors(found); setFormError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try { await createChallenge({ ...form, title: form.title.trim() }); onSaved(); }
    catch (err) { const p = parseError(err); setErrors(p.fieldErrors); setFormError(p.message); setBusy(false); }
  };

  return (
    <Modal title="New no-spend challenge" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {formError && <div className="form-alert" role="alert">{formError}</div>}
        <FormField label="Name" maxLength={80} value={form.title} onChange={set('title')} error={errors.title} placeholder="No-spend week" />
        <FormField as="select" label="What to avoid" value={form.category} onChange={set('category')} error={errors.category}>
          <option value="">All spending</option>
          {categories.map((c) => <option key={c} value={c}>Only {c}</option>)}
        </FormField>
        <div className="grid-2">
          <FormField label="Start" type="date" value={form.startDate} onChange={set('startDate')} error={errors.startDate} />
          <FormField label="End" type="date" value={form.endDate} min={form.startDate} onChange={set('endDate')} error={errors.endDate} />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Start challenge'}</button>
        </div>
      </form>
    </Modal>
  );
}

function statusBadge(p) {
  if (p.status === 'upcoming') return <span className="badge">Starts soon</span>;
  if (p.status === 'active') return <span className="badge badge-warning">In progress</span>;
  return p.succeeded ? <span className="badge badge-ok">Completed with no spending</span> : <span className="badge badge-exceeded">Finished with {p.spendDays} spend day{p.spendDays === 1 ? '' : 's'}</span>;
}

export default function Challenges() {
  const [items, setItems] = useState(null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { getCategories().then((m) => setCategories(m.expenseCategories)).catch(() => {}); }, []);
  const load = useCallback(() => {
    listChallenges(todayISO()).then((d) => { setItems(d.challenges); setError(''); }).catch((e) => setError(parseError(e).message));
  }, []);
  useEffect(load, [load]);

  if (error && !items) return <ErrorBlock message={error} onRetry={load} />;
  if (!items) return <LoadingBlock label="Loading challenges…" />;

  return (
    <>
      <div className="page-head row">
        <div><h1>No-spend challenges</h1><p className="muted">Progress is counted from your real expense transactions.</p></div>
        <button type="button" className="btn btn-primary" onClick={() => setModal(true)}>New challenge</button>
      </div>
      {error && <div className="form-alert" role="alert">{error}</div>}
      {items.length === 0 ? (
        <div className="card empty"><h3>Start your first challenge</h3><p className="muted">Pick a few days with no spending, or skip one category like Shopping or Food.</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setModal(true)}>New challenge</button></div>
      ) : (
        <div className="card-grid">
          {items.map((c) => {
            const p = c.progress;
            return (
              <article key={c._id} className="card budget-card">
                <div className="row"><h3>{c.title}</h3>{statusBadge(p)}</div>
                <p className="muted small" style={{ margin: 0 }}>{c.category ? `No ${c.category} spending` : 'No spending at all'} · {formatDate(c.startDate)} to {formatDate(c.endDate)}</p>
                <ProgressBar percent={p.totalDays ? (p.elapsedDays / p.totalDays) * 100 : 0} label={`${c.title} days elapsed`} />
                <div className="day-dots" role="img" aria-label={`${p.noSpendDays} no-spend days out of ${p.elapsedDays} so far`}>
                  {p.days.map((d) => <i key={d.date} title={`${formatDate(d.date)}: ${d.future ? 'upcoming' : d.noSpend ? 'no spend' : formatINR(d.spent)}`} className={d.future ? 'future' : d.noSpend ? 'clean' : 'slip'} />)}
                </div>
                <div className="row small"><span className="muted">{p.noSpendDays} of {p.elapsedDays} days clean ({p.successRate}%)</span><span className="muted">{p.daysRemaining} day{p.daysRemaining === 1 ? '' : 's'} left</span></div>
                <div className="row small"><span>Current streak <b>{p.currentStreak}</b></span><span>Best streak <b>{p.longestStreak}</b></span><span className={p.spentTotal > 0 ? 'neg' : 'muted'}>Spent {formatINR(p.spentTotal)}</span></div>
                <div className="card-actions"><button type="button" className="link-btn danger" onClick={() => setToDelete(c)}>Delete</button></div>
              </article>
            );
          })}
        </div>
      )}
      {modal && <ChallengeModal categories={categories} onClose={() => setModal(false)} onSaved={() => { setModal(false); load(); }} />}
      {toDelete && <ConfirmDelete title="Delete this challenge?" detail={`${toDelete.title}. Your transactions are not affected.`} busy={busy} onCancel={() => setToDelete(null)}
        onConfirm={async () => { setBusy(true); try { await deleteChallenge(toDelete._id); setToDelete(null); load(); } catch (e) { setError(parseError(e).message); setToDelete(null); } setBusy(false); }} />}
    </>
  );
}
