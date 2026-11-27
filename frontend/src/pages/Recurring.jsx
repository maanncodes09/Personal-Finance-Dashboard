import { useCallback, useEffect, useState } from 'react';
import ConfirmDelete from '../components/ConfirmDelete';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import RecurringModal from './RecurringModal';
import { deleteRecurring, generateDue, listRecurring, updateRecurring } from '../services/recurringService';
import { getCategories } from '../services/transactionService';
import { parseError } from '../services/api';
import { formatDate, formatINR } from '../utils/format';

const FREQ = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };

function dueText(i) {
  if (!i.active) return 'Paused';
  if (i.daysUntilDue < 0) return `Overdue by ${-i.daysUntilDue} day${i.daysUntilDue === -1 ? '' : 's'}`;
  if (i.daysUntilDue === 0) return 'Due today';
  return `In ${i.daysUntilDue} day${i.daysUntilDue === 1 ? '' : 's'}`;
}

export default function Recurring() {
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { getCategories().then(setMeta).catch((e) => setError(parseError(e).message)); }, []);
  const load = useCallback(() => {
    listRecurring().then((d) => { setData(d); setError(''); }).catch((e) => setError(parseError(e).message));
  }, []);
  useEffect(load, [load]);

  const run = async (fn, okMsg) => {
    setBusy(true); setNotice('');
    try { const r = await fn(); if (okMsg) setNotice(okMsg(r)); load(); }
    catch (e) { setError(parseError(e).message); }
    setBusy(false);
  };

  if (error && !data) return <ErrorBlock message={error} onRetry={load} />;
  if (!data || !meta) return <LoadingBlock label="Loading recurring items…" />;
  const { items, summary } = data;

  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <p className="muted">Rent, bills, subscriptions and instalments. Due items become real transactions when you generate them.</p>
        <div className="row">
          <button type="button" className="btn" disabled={busy || summary.dueCount === 0} onClick={() => run(generateDue, (r) => (r.created ? `Added ${r.created} transaction${r.created === 1 ? '' : 's'}.` : 'Nothing was due.'))}>
            Generate due transactions{summary.dueCount ? ` (${summary.dueCount})` : ''}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setModal({})}>Add recurring item</button>
        </div>
      </div>
      {error && <div className="form-alert" role="alert">{error}</div>}
      {notice && <div className="alert alert-warn" role="status">{notice}</div>}

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="card stat"><p className="muted">Recurring expenses per month</p><p className="stat-figure">{formatINR(summary.monthlyExpense)}</p><span className="muted">Weekly and yearly items converted to a monthly cost</span></div>
        <div className="card stat"><p className="muted">Recurring income per month</p><p className="stat-figure">{formatINR(summary.monthlyIncome)}</p></div>
      </div>

      {items.length === 0 ? (
        <div className="card empty">
          <h3>No recurring items yet</h3>
          <p className="muted">Add rent, subscriptions or instalments once and generate them whenever they fall due.</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setModal({})}>Add recurring item</button>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-scroll">
            <table>
              <thead><tr><th>Name</th><th>Category</th><th>Repeats</th><th>Next due</th><th className="num">Amount</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i._id} style={{ opacity: i.active ? 1 : 0.55 }}>
                    <td>{i.title}</td>
                    <td>{i.category}</td>
                    <td>{FREQ[i.frequency]}</td>
                    <td>{formatDate(i.nextDueDate)} <span className={i.due ? 'neg small' : 'muted small'}>{dueText(i)}</span></td>
                    <td className={`num ${i.type === 'income' ? 'pos' : 'neg'}`}>{i.type === 'income' ? '+' : '−'}{formatINR(i.amount)}</td>
                    <td className="actions">
                      <button type="button" className="link-btn" disabled={busy} onClick={() => run(() => updateRecurring(i._id, { active: !i.active }))}>{i.active ? 'Pause' : 'Resume'}</button>
                      <button type="button" className="link-btn" onClick={() => setModal({ item: i })}>Edit</button>
                      <button type="button" className="link-btn danger" onClick={() => setToDelete(i)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal && <RecurringModal item={modal.item} meta={meta} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
      {toDelete && (
        <ConfirmDelete title="Delete this recurring item?" detail={`${toDelete.title}. Transactions already created from it stay in your history.`} busy={busy}
          onCancel={() => setToDelete(null)} onConfirm={async () => { await run(() => deleteRecurring(toDelete._id)); setToDelete(null); }} />
      )}
    </>
  );
}
