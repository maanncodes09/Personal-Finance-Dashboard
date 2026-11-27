import { useCallback, useEffect, useState } from 'react';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import { getHeatmap } from '../services/toolsService';
import { parseError } from '../services/api';
import { currentMonth, formatDate, formatINR, monthLabel, todayISO } from '../utils/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Heatmap() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    getHeatmap(month, todayISO())
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => !cancelled && setError(parseError(e).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [month]);
  useEffect(load, [load]);

  if (error && !data) return <ErrorBlock message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Loading calendar…" />;

  return (
    <div style={{ opacity: loading ? 0.65 : 1 }}>
      <div className="page-head row">
        <div><h1>Spending calendar</h1><p className="muted">Darker days mean more spending, relative to your busiest day this month.</p></div>
        <input className="month-input" type="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" value={month} max={currentMonth()} aria-label="Month" onChange={(e) => /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) && setMonth(e.target.value)} />
      </div>
      <div className="stat-grid">
        <div className="card stat"><p className="muted">Spent in {monthLabel(month)}</p><p className="stat-figure">{formatINR(data.total)}</p></div>
        <div className="card stat"><p className="muted">Days with spending</p><p className="stat-figure">{data.spendDays}</p><span className="muted">{data.noSpendDays} with none</span></div>
        <div className="card stat"><p className="muted">Busiest day</p><p className="stat-figure">{data.peak ? formatINR(data.peak.expense, { whole: true }) : '—'}</p><span className="muted">{data.peak ? formatDate(data.peak.date) : 'No spending yet'}</span></div>
      </div>
      <section className="card">
        <div className="cal" role="table" aria-label={`Daily spending for ${monthLabel(month)}`}>
          <div className="cal-row" role="row">{WEEKDAYS.map((d) => <span key={d} role="columnheader" className="cal-head">{d}</span>)}</div>
          {data.weeks.map((week, wi) => (
            <div className="cal-row" role="row" key={wi}>
              {week.map((c, ci) => c
                ? <div key={c.date} role="cell" className={`cal-cell l${c.level}${c.future ? ' future' : ''}`} title={`${formatDate(c.date)}: ${c.future ? 'upcoming' : c.expense ? formatINR(c.expense) : 'no spending'}`} aria-label={`${formatDate(c.date)}: ${c.future ? 'upcoming' : c.expense ? formatINR(c.expense) : 'no spending'}`}>
                    <span className="cal-day">{c.day}</span>
                    {c.expense > 0 && <span className="cal-amt">{formatINR(c.expense, { whole: true })}</span>}
                  </div>
                : <div key={`e${ci}`} role="cell" className="cal-cell empty-cell" />)}
            </div>
          ))}
        </div>
        <div className="cal-legend muted small" aria-hidden="true">Less <i className="l0" /><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /> More</div>
      </section>
    </div>
  );
}
