import { useEffect, useState } from 'react';
import { getInsights } from '../services/analyticsService';

const MARK = { danger: 'bad', warning: 'warn', positive: 'good', info: 'neutral' };

export default function InsightsCard({ month }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let cancelled = false;
    setState({ loading: true });
    getInsights(month).then((d) => !cancelled && setState({ data: d })).catch(() => !cancelled && setState({ failed: true }));
    return () => { cancelled = true; };
  }, [month]);

  return (
    <section className="card insights">
      <h2 className="section-title">Smart spending insights</h2>
      {state.loading && <p className="muted">Reading your transactions…</p>}
      {state.failed && <p className="muted">Insights could not be loaded right now.</p>}
      {state.data && !state.data.sufficient && <p className="muted">Add some income and expenses for this month to see insights.</p>}
      {state.data?.sufficient && (
        <ul className="insight-list">
          {state.data.insights.map((i) => (
            <li key={i.id} className={`insight insight-${MARK[i.type]}`}>
              <strong>{i.title}</strong>
              <span className="muted">{i.detail}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">Based only on your recorded transactions and budgets. Educational guidance, not financial advice.</p>
    </section>
  );
}
