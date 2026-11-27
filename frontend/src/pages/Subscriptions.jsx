import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import { getSubscriptions } from '../services/toolsService';
import { parseError } from '../services/api';
import { formatDate, formatINR, todayISO } from '../utils/format';

const FREQ = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
const when = (u) => (u.overdue ? `Overdue by ${-u.daysUntilDue} day${u.daysUntilDue === -1 ? '' : 's'}` : u.daysUntilDue === 0 ? 'Today' : `In ${u.daysUntilDue} day${u.daysUntilDue === 1 ? '' : 's'}`);

export default function Subscriptions() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { getSubscriptions(todayISO()).then((d) => { setData(d); setError(''); }).catch((e) => setError(parseError(e).message)); }, []);
  useEffect(load, [load]);

  if (error && !data) return <ErrorBlock message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Loading subscriptions…" />;
  const { summary, upcoming, items } = data;

  return (
    <>
      <div className="page-head row">
        <div><h1>Subscriptions and bills</h1><p className="muted">Built from your recurring expenses.</p></div>
        <Link to="/transactions?tab=recurring" className="btn btn-primary">Manage recurring items</Link>
      </div>
      {items.length === 0 ? (
        <div className="card empty"><h3>No subscriptions or bills yet</h3><p className="muted">Add rent, subscriptions or instalments as recurring expenses and they will appear here.</p>
          <Link to="/transactions?tab=recurring" className="btn btn-primary" style={{ marginTop: 16 }}>Add a recurring expense</Link></div>
      ) : (
        <>
          <div className="stat-grid">
            <div className="card stat"><p className="muted">Monthly cost</p><p className="stat-figure">{formatINR(summary.monthlyCost)}</p><span className="muted">{summary.activeCount} active</span></div>
            <div className="card stat"><p className="muted">Yearly cost</p><p className="stat-figure">{formatINR(summary.annualCost, { whole: true })}</p></div>
            <div className="card stat"><p className="muted">Due in the next 30 days</p><p className="stat-figure">{formatINR(summary.upcomingTotal)}</p>{summary.overdueCount > 0 && <span className="neg">{summary.overdueCount} overdue</span>}</div>
          </div>
          <div className="two-col" style={{ alignItems: 'start' }}>
            <section className="card">
              <h2 className="section-title">Upcoming payments</h2>
              {upcoming.length === 0 ? <p className="muted">Nothing due in the next 30 days.</p> : (
                <ul className="tx-list">
                  {upcoming.map((u) => (
                    <li key={`${u.itemId}-${u.date}`} className="tx-line">
                      <div className="tx-main"><strong>{u.title}</strong><span className="muted">{formatDate(u.date)} · {u.category}</span></div>
                      <span className={u.overdue ? 'neg small' : 'muted small'}>{when(u)}</span>
                      <b>{formatINR(u.amount)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card table-card">
              <h2 className="section-title" style={{ padding: '16px 16px 0' }}>All subscriptions</h2>
              <div className="table-scroll">
                <table style={{ minWidth: 420 }}>
                  <thead><tr><th>Name</th><th>Repeats</th><th className="num">Per year</th></tr></thead>
                  <tbody>{items.map((i) => (
                    <tr key={i._id} style={{ opacity: i.active ? 1 : 0.55 }}>
                      <td>{i.title}{!i.active && <span className="muted small"> (paused)</span>}</td>
                      <td>{formatINR(i.amount)} {FREQ[i.frequency].toLowerCase()}</td>
                      <td className="num">{formatINR(i.annualCost, { whole: true })}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
