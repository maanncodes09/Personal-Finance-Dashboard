import { useCallback, useEffect, useState } from 'react';
import BudgetModal from './BudgetModal';
import ConfirmDelete from '../components/ConfirmDelete';
import ProgressBar from '../components/ProgressBar';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import { deleteBudget, getBudgets } from '../services/budgetService';
import { getCategories } from '../services/transactionService';
import { parseError } from '../services/api';
import { colorFor } from '../utils/categories';
import { currentMonth, formatINR, monthLabel } from '../utils/format';

const STATUS_TEXT = { ok: 'On track', warning: 'Nearing limit', exceeded: 'Over budget' };

export default function Budgets() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { getCategories().then((m) => setCategories(m.expenseCategories)).catch(() => {}); }, []);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    getBudgets(month)
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => !cancelled && setError(parseError(e).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [month]);
  useEffect(load, [load]);

  const confirmDelete = async () => {
    setDeleting(true);
    try { await deleteBudget(toDelete._id); setToDelete(null); load(); }
    catch (e) { setError(parseError(e).message); setToDelete(null); }
    setDeleting(false);
  };

  if (error && !data) return <ErrorBlock message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Loading budgets…" />;

  const { items, totals, alerts } = data;
  const exceeded = items.filter((i) => i.status === 'exceeded');
  const warning = items.filter((i) => i.status === 'warning');

  return (
    <div style={{ opacity: loading ? 0.65 : 1 }}>
      <div className="page-head row">
        <h1>Budgets</h1>
        <div className="row">
          <input className="month-input" type="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" value={month} aria-label="Month" onChange={(e) => /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) && setMonth(e.target.value)} />
          <button type="button" className="btn btn-primary" onClick={() => setModal({})}>Add budget</button>
        </div>
      </div>
      {error && <div className="form-alert" role="alert">{error}</div>}

      {exceeded.length > 0 && (
        <div className="alert alert-danger" role="alert">
          Over budget in {exceeded.map((i) => `${i.category} (by ${formatINR(i.overBy)})`).join(', ')}.
        </div>
      )}
      {warning.length > 0 && (
        <div className="alert alert-warn" role="status">
          {warning.map((i) => `${i.category} is at ${i.percentUsed}%`).join(', ')}. Spending is close to the limit.
        </div>
      )}

      {items.length === 0 ? (
        <div className="card empty">
          <h3>No budgets for {monthLabel(month)}</h3>
          <p className="muted">Set a monthly limit for a category and you will get a warning at 80% and an alert when you go over.</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setModal({})}>Add budget</button>
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <div className="card stat"><p className="muted">Budgeted</p><p className="stat-figure">{formatINR(totals.budgeted)}</p></div>
            <div className="card stat"><p className="muted">Spent</p><p className="stat-figure">{formatINR(totals.spent)}</p><span className="muted">{totals.percentUsed}% of budgeted</span></div>
            <div className="card stat">
              <p className="muted">{totals.remaining < 0 ? 'Over by' : 'Remaining'}</p>
              <p className={`stat-figure ${totals.remaining < 0 ? 'neg' : ''}`}>{formatINR(Math.abs(totals.remaining))}</p>
              <span className="muted">{alerts.exceeded + alerts.warning === 0 ? 'No warnings' : `${alerts.exceeded} over, ${alerts.warning} near limit`}</span>
            </div>
          </div>
          <div className="card-grid">
            {items.map((b) => (
              <article key={b._id} className="card budget-card">
                <div className="row">
                  <h3><span className="dot" style={{ background: colorFor(b.category) }} /> {b.category}</h3>
                  <span className={`badge badge-${b.status}`}>{STATUS_TEXT[b.status]}</span>
                </div>
                <p className="stat-figure">{formatINR(b.spent)} <span className="muted of">of {formatINR(b.limit)}</span></p>
                <ProgressBar percent={b.percentUsed} status={b.status} label={`${b.category} budget used`} />
                <div className="row small">
                  <span className="muted">{b.percentUsed}% used</span>
                  <span className={b.remaining < 0 ? 'neg' : 'muted'}>{b.remaining < 0 ? `${formatINR(b.overBy)} over` : `${formatINR(b.remaining)} left`}</span>
                </div>
                <div className="card-actions">
                  <button type="button" className="link-btn" onClick={() => setModal({ budget: b })}>Edit</button>
                  <button type="button" className="link-btn danger" onClick={() => setToDelete(b)}>Delete</button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {modal && (
        <BudgetModal budget={modal.budget} month={month} categories={categories} usedCategories={items.map((i) => i.category)}
          onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />
      )}
      {toDelete && (
        <ConfirmDelete title="Delete this budget?" detail={`${toDelete.category} budget for ${monthLabel(toDelete.month)}. Your transactions are not affected.`}
          busy={deleting} onCancel={() => setToDelete(null)} onConfirm={confirmDelete} />
      )}
    </div>
  );
}
