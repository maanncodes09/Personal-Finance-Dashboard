import { useEffect, useState } from 'react';
import ProgressBar from './ProgressBar';
import { getHealthScore } from '../services/analyticsService';

const R = 52;
const C = 2 * Math.PI * R;

export default function HealthScoreCard({ month }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let cancelled = false;
    setState({ loading: true });
    getHealthScore(month).then((d) => !cancelled && setState({ data: d })).catch(() => !cancelled && setState({ failed: true }));
    return () => { cancelled = true; };
  }, [month]);

  const d = state.data;
  return (
    <section className="card health">
      <h2 className="section-title">Financial health score</h2>
      {state.loading && <p className="muted">Calculating…</p>}
      {state.failed && <p className="muted">The score could not be loaded right now.</p>}
      {d && !d.sufficient && <p className="muted">{d.reason}</p>}
      {d?.sufficient && (
        <>
          <div className="score-head">
            <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label={`Score ${d.score} out of 100`}>
              <circle cx="66" cy="66" r={R} fill="none" stroke="rgba(167,139,250,0.16)" strokeWidth="12" />
              <circle cx="66" cy="66" r={R} fill="none" stroke="url(#scoreGrad)" strokeWidth="12" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - d.score / 100)} transform="rotate(-90 66 66)" />
              <defs><linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c4b5fd" /><stop offset="1" stopColor="#6d3df0" /></linearGradient></defs>
              <text x="66" y="68" textAnchor="middle" className="score-num">{d.score}</text>
              <text x="66" y="88" textAnchor="middle" className="score-of">out of 100</text>
            </svg>
            <div><p className="score-band">{d.band}</p><p className="muted small">Scores only the parts you have data for.</p></div>
          </div>
          <ul className="mini-list">
            {d.components.map((c) => (
              <li key={c.key}>
                <div className="row small"><strong>{c.label}</strong><span className="muted">{c.available ? `${c.points} / ${c.max}` : 'Not counted'}</span></div>
                {c.available && <ProgressBar percent={(c.points / c.max) * 100} label={`${c.label} points`} />}
                <span className="muted small" style={{ margin: 0 }}>{c.explanation}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {d && <p className="muted small">{d.disclaimer}</p>}
    </section>
  );
}
