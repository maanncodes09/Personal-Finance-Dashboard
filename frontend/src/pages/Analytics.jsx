import { useCallback, useEffect, useState } from 'react';
import CategoryDonut from '../components/CategoryDonut';
import InsightsCard from '../components/InsightsCard';
import TransactionLine from '../components/TransactionLine';
import { DailySpendChart, IncomeExpenseChart } from '../components/AnalyticsCharts';
import { ErrorBlock, LoadingBlock, MonthNote } from '../components/PageState';
import { getAnalytics, getCategoryTransactions } from '../services/analyticsService';
import { parseError } from '../services/api';
import { colorFor } from '../utils/categories';
import { currentMonth, formatINR, monthLabel } from '../utils/format';

const RANGES = [3, 6, 12];

function Compare({ label, c, invert }) {
  const pct = c.changePercent;
  const good = pct === null ? null : invert ? pct <= 0 : pct >= 0;
  return (
    <div className="card stat">
      <p className="muted">{label}</p>
      <p className="stat-figure">{formatINR(c.current)}</p>
      <span className="muted">
        Last month {formatINR(c.previous)}{' '}
        {pct === null ? '' : <b className={good ? 'pos' : 'neg'}>({pct > 0 ? '+' : ''}{pct}%)</b>}
      </span>
    </div>
  );
}

function CategoryDetail({ category, month }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let cancelled = false;
    setState({ loading: true });
    getCategoryTransactions(category, month).then((d) => !cancelled && setState({ data: d })).catch((e) => !cancelled && setState({ error: parseError(e).message }));
    return () => { cancelled = true; };
  }, [category, month]);

  if (state.loading) return <p className="muted">Loading {category} transactions…</p>;
  if (state.error) return <p className="neg" role="alert">{state.error}</p>;
  const { data } = state;
  return (
    <>
      <div className="row">
        <h3 className="detail-title"><span className="dot" style={{ background: colorFor(category) }} /> {category}</h3>
        <span className="muted">{data.count} transaction{data.count === 1 ? '' : 's'}, {formatINR(data.total)}</span>
      </div>
      <ul className="tx-list">{data.items.map((t) => <TransactionLine key={t._id} tx={t} />)}</ul>
    </>
  );
}

export default function Analytics() {
  const [month, setMonth] = useState(currentMonth());
  const [months, setMonths] = useState(6);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    getAnalytics({ month, months })
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => !cancelled && setError(parseError(e).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [month, months]);
  useEffect(load, [load]);
  useEffect(() => setSelected(null), [month]);

  if (error && !data) return <ErrorBlock message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Loading analytics…" />;

  const { series, comparison, categories, highestCategory, daily } = data;
  const hasAny = series.some((s) => s.income > 0 || s.expense > 0);

  return (
    <div style={{ opacity: loading ? 0.65 : 1, transition: 'opacity .15s' }}>
      <div className="page-head row">
        <h1>Analytics</h1>
        <input className="month-input" type="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" value={month} max={currentMonth()} aria-label="Month" onChange={(e) => /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) && setMonth(e.target.value)} />
      </div>

      {!hasAny ? (
        <div className="card empty">
          <h3>Nothing to analyse yet</h3>
          <p className="muted">There are no transactions in the last {months} months up to {monthLabel(month)}. Add some, or pick another month.</p>
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <Compare label={`Income in ${monthLabel(month, { month: 'long' })}`} c={comparison.income} />
            <Compare label="Expenses" c={comparison.expense} invert />
            <Compare label="Net savings" c={comparison.net} />
          </div>

          {data.monthInProgress && <MonthNote />}

          {highestCategory && (
            <div className="card top-cat">
              <span className="dot big" style={{ background: colorFor(highestCategory.category) }} />
              <div>
                <p className="muted">Highest-spending category</p>
                <p><strong>{highestCategory.category}</strong>, {formatINR(highestCategory.total)} ({highestCategory.percent}% of spending)</p>
              </div>
            </div>
          )}

          <section className="card" style={{ marginBottom: 20 }}>
            <div className="row">
              <h2 className="section-title">Income versus expenses</h2>
              <div className="pills" role="group" aria-label="Range">
                {RANGES.map((r) => <button key={r} type="button" className={`pill${months === r ? ' on' : ''}`} aria-pressed={months === r} onClick={() => setMonths(r)}>{r}M</button>)}
              </div>
            </div>
            <IncomeExpenseChart series={series} />
          </section>

          <section className="card" style={{ marginBottom: 20 }}>
            <h2 className="section-title">Daily spending in {monthLabel(month)}</h2>
            <DailySpendChart daily={daily} />
          </section>

          <section className="card" style={{ marginBottom: 20 }}>
            <h2 className="section-title">Where did my money go?</h2>
            <p className="muted" style={{ marginBottom: 16 }}>Select a slice or category to see the transactions behind it.</p>
            <CategoryDonut breakdown={categories} selected={selected} onSelect={setSelected} />
            {selected && <div className="detail"><CategoryDetail category={selected} month={month} /></div>}
          </section>

          <section className="card table-card" style={{ marginBottom: 20 }}>
            <h2 className="section-title" style={{ padding: '16px 16px 0' }}>Category comparison</h2>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Category</th><th className="num">This month</th><th className="num">Last month</th><th className="num">Change</th></tr></thead>
                <tbody>
                  {categories.items.length === 0 && <tr><td colSpan={4} className="muted">No expenses in this or the previous month.</td></tr>}
                  {categories.items.map((c) => (
                    <tr key={c.category}>
                      <td><span className="dot" style={{ background: colorFor(c.category) }} /> {c.category}</td>
                      <td className="num">{formatINR(c.total)}</td>
                      <td className="num">{formatINR(c.previousTotal)}</td>
                      <td className={`num ${c.change > 0 ? 'neg' : c.change < 0 ? 'pos' : ''}`}>
                        {c.change > 0 ? '+' : c.change < 0 ? '−' : ''}{formatINR(Math.abs(c.change))}{c.changePercent !== null && ` (${c.changePercent > 0 ? '+' : ''}${c.changePercent}%)`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <InsightsCard month={month} />
        </>
      )}
    </div>
  );
}
