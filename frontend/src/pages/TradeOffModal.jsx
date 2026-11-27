import { useCallback, useEffect, useState } from 'react';
import FormField from '../components/FormField';
import Modal from '../components/Modal';
import { getTradeOff } from '../services/goalService';
import { parseError } from '../services/api';
import { formatDate, formatINR } from '../utils/format';

function vsTarget(days) {
  if (days === null) return '—';
  if (days <= 0) return days === 0 ? 'On the target date' : `${-days} days early`;
  return `${days} days late`;
}

export default function TradeOffModal({ goal, onClose }) {
  const [change, setChange] = useState('1000');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback((amount) => {
    setBusy(true);
    getTradeOff(goal._id, amount)
      .then((d) => { setData(d); setError(''); })
      .catch((e) => setError(parseError(e).message))
      .finally(() => setBusy(false));
  }, [goal._id]);
  useEffect(() => { load(1000); }, [load]);

  const update = (e) => {
    e.preventDefault();
    if (!(Number(change) > 0)) return setError('Enter an amount greater than 0.');
    load(Number(change));
  };

  return (
    <Modal title={`Trade-offs for ${goal.name}`} onClose={onClose}>
      <form onSubmit={update} className="row" style={{ alignItems: 'end', marginBottom: 16 }} noValidate>
        <FormField label="Change monthly saving by (₹)" type="number" inputMode="decimal" min="0" step="100" value={change} onChange={(e) => setChange(e.target.value)} />
        <button className="btn" style={{ marginBottom: 16 }} disabled={busy}>{busy ? 'Updating…' : 'Update'}</button>
      </form>
      {error && <div className="form-alert" role="alert">{error}</div>}
      {data?.completed && <p className="alert alert-warn">This goal is already complete.</p>}
      {data && !data.completed && (
        <>
          <p className="muted">Your recent pace is {data.currentMonthly > 0 ? `${formatINR(data.currentMonthly, { whole: true })} a month` : 'zero (no contributions in the last 90 days)'}. Target date {formatDate(data.targetDate)}.</p>
          <div className="table-scroll">
            <table style={{ minWidth: 460, marginTop: 12 }}>
              <thead><tr><th>Scenario</th><th className="num">Per month</th><th className="num">Done by</th><th className="num">Versus target</th></tr></thead>
              <tbody>
                {data.scenarios.map((s) => (
                  <tr key={s.label}>
                    <td>{s.label}</td>
                    <td className="num">{formatINR(s.monthly, { whole: true })}</td>
                    <td className="num">{s.date ? formatDate(s.date) : 'Never at this pace'}</td>
                    <td className={`num ${s.daysVsTarget > 0 ? 'neg' : s.daysVsTarget !== null ? 'pos' : ''}`}>{vsTarget(s.daysVsTarget)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 style={{ fontSize: '1rem', margin: '20px 0 8px' }}>Milestones at your current pace</h3>
          <ul className="mini-list">
            {data.milestones.map((m) => (
              <li key={m.percent}><div className="row small"><strong>{m.percent}%</strong><span className={m.reached ? 'pos' : 'muted'}>{m.reached ? 'Reached' : m.date ? `About ${formatDate(m.date)}` : 'Not at this pace'}</span></div></li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">Estimates from your contributions over the last 90 days. They assume you keep the same pace.</p>
      <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Close</button></div>
    </Modal>
  );
}
