import { useCallback, useEffect, useState } from 'react';
import GoalModal from './GoalModal';
import TradeOffModal from './TradeOffModal';
import ConfirmDelete from '../components/ConfirmDelete';
import FormField from '../components/FormField';
import Modal from '../components/Modal';
import ProgressBar from '../components/ProgressBar';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import { addContribution, deleteGoal, getGoals } from '../services/goalService';
import { parseError } from '../services/api';
import { formatDate, formatINR } from '../utils/format';

function ContributionModal({ goal, onClose, onSaved }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!(Number(amount) > 0)) return setError('Enter an amount greater than 0');
    setBusy(true); setError('');
    try { await addContribution(goal._id, { amount: Number(amount), note: note.trim() }); onSaved(); }
    catch (err) { setError(parseError(err).message); setBusy(false); }
  };
  return (
    <Modal title={`Add to ${goal.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p className="muted" style={{ marginBottom: 16 }}>{formatINR(goal.progress.remaining)} still to go.</p>
        <FormField label="Amount (₹)" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} error={error} />
        <FormField label="Note" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Adding…' : 'Add money'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function GoalProgress({ goal }) {
  const p = goal.progress;
  return (
    <>
      <div className="bar-wrap">
        <ProgressBar percent={p.percent} status={p.completed ? 'done' : 'ok'} label={`${goal.name} progress`} />
        {p.milestones.slice(0, 3).map((m) => <i key={m.percent} className={`tick${m.reached ? ' hit' : ''}`} style={{ left: `${m.percent}%` }} title={`${m.percent}% milestone`} />)}
      </div>
      <div className="row small">
        <span className="muted">{p.percent}% saved</span>
        <span className="muted">Milestones {p.milestones.filter((m) => m.reached).map((m) => `${m.percent}%`).join(', ') || 'none yet'}</span>
      </div>
    </>
  );
}

export default function Goals() {
  const [goals, setGoals] = useState(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [contrib, setContrib] = useState(null);
  const [tradeOff, setTradeOff] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    getGoals().then((d) => { setGoals(d.goals); setError(''); }).catch((e) => setError(parseError(e).message));
  }, []);
  useEffect(load, [load]);

  const confirmDelete = async () => {
    setDeleting(true);
    try { await deleteGoal(toDelete._id); setToDelete(null); load(); }
    catch (e) { setError(parseError(e).message); setToDelete(null); }
    setDeleting(false);
  };

  if (error && !goals) return <ErrorBlock message={error} onRetry={load} />;
  if (!goals) return <LoadingBlock label="Loading goals…" />;

  return (
    <>
      <div className="page-head row">
        <h1>Savings Goals</h1>
        <button type="button" className="btn btn-primary" onClick={() => setModal({})}>New goal</button>
      </div>
      {error && <div className="form-alert" role="alert">{error}</div>}

      {goals.length === 0 ? (
        <div className="card empty">
          <h3>Set your first goal</h3>
          <p className="muted">Pick something to save for, choose a date, and track progress with 25%, 50% and 75% milestones.</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setModal({})}>New goal</button>
        </div>
      ) : (
        <div className="card-grid">
          {goals.map((g) => (
            <article key={g._id} className="card budget-card">
              <div className="row">
                <h3>{g.name}</h3>
                {g.progress.completed ? <span className="badge badge-ok">Completed</span> : g.progress.overdue ? <span className="badge badge-exceeded">Past target date</span> : null}
              </div>
              <p className="stat-figure">{formatINR(g.savedAmount)} <span className="muted of">of {formatINR(g.targetAmount)}</span></p>
              <GoalProgress goal={g} />
              <p className="muted small">
                {g.progress.completed ? 'You reached this goal.' : `${formatINR(g.progress.remaining)} to go by ${formatDate(g.targetDate)}.`}
                {g.progress.requiredMonthly !== null && ` Estimated ${formatINR(g.progress.requiredMonthly, { whole: true })} a month needed.`}
              </p>
              <div className="card-actions">
                {!g.progress.completed && <button type="button" className="link-btn" onClick={() => setContrib(g)}>Add money</button>}
                {!g.progress.completed && <button type="button" className="link-btn" onClick={() => setTradeOff(g)}>What if?</button>}
                <button type="button" className="link-btn" onClick={() => setModal({ goal: g })}>Edit</button>
                <button type="button" className="link-btn danger" onClick={() => setToDelete(g)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {modal && <GoalModal goal={modal.goal} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
      {tradeOff && <TradeOffModal goal={tradeOff} onClose={() => setTradeOff(null)} />}
      {contrib && <ContributionModal goal={contrib} onClose={() => setContrib(null)} onSaved={() => { setContrib(null); load(); }} />}
      {toDelete && <ConfirmDelete title="Delete this goal?" detail={`${toDelete.name} and its contribution history will be removed.`} busy={deleting} onCancel={() => setToDelete(null)} onConfirm={confirmDelete} />}
    </>
  );
}
