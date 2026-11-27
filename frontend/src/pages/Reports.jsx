import { useCallback, useEffect, useState } from 'react';
import ProgressBar from '../components/ProgressBar';
import { ErrorBlock, LoadingBlock, MonthNote } from '../components/PageState';
import { downloadMonthlyCsv, getMonthlyReport } from '../services/reportService';
import { parseError } from '../services/api';
import { colorFor } from '../utils/categories';
import { currentMonth, formatDate, formatINR, monthLabel } from '../utils/format';

const MARK = { danger: 'bad', warning: 'warn', positive: 'good', info: 'neutral' };

export default function Reports() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    getMonthlyReport(month)
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => !cancelled && setError(parseError(e).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [month]);
  useEffect(load, [load]);

  const exportCsv = async () => {
    setExporting(true);
    try { await downloadMonthlyCsv(month); } catch (e) { setError(parseError(e).message); }
    setExporting(false);
  };

  if (error && !data) return <ErrorBlock message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Preparing your report…" />;

  const { summary, comparison, topCategories, budgetPerformance, savingsProgress, observations, healthScore } = data;
  const empty = data.transactionCount === 0;

  return (
    <div className="report" style={{ opacity: loading ? 0.65 : 1 }}>
      <div className="page-head row">
        <h1>Monthly report: {monthLabel(month)}</h1>
        <div className="row print-hide">
          <input className="month-input" type="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" value={month} max={currentMonth()} aria-label="Month" onChange={(e) => /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) && setMonth(e.target.value)} />
          <button type="button" className="btn" disabled={exporting || empty} onClick={exportCsv}>{exporting ? 'Preparing…' : 'Download CSV'}</button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>
        </div>
      </div>
      {error && <div className="form-alert" role="alert">{error}</div>}

      {empty ? (
        <div className="card empty"><h3>No transactions in {monthLabel(month)}</h3><p className="muted">Pick another month, or add transactions to build this report.</p></div>
      ) : (
        <>
          <div className="stat-grid">
            <div className="card stat"><p className="muted">Income</p><p className="stat-figure">{formatINR(summary.income)}</p>{comparison.income.changePercent !== null && <span className="muted">{comparison.income.changePercent > 0 ? '+' : ''}{comparison.income.changePercent}% vs last month</span>}</div>
            <div className="card stat"><p className="muted">Expenses</p><p className="stat-figure">{formatINR(summary.expense)}</p>{comparison.expense.changePercent !== null && <span className="muted">{comparison.expense.changePercent > 0 ? '+' : ''}{comparison.expense.changePercent}% vs last month</span>}</div>
            <div className="card stat"><p className="muted">Net savings</p><p className={`stat-figure ${summary.net < 0 ? 'neg' : ''}`}>{formatINR(summary.net)}</p><span className="muted">{summary.income > 0 ? `Savings rate ${summary.savingsRate}%` : 'No income recorded'}</span></div>
          </div>

          {data.monthInProgress && <MonthNote />}

          <div className="two-col">
            <section className="card">
              <h2 className="section-title">Top spending categories</h2>
              {topCategories.length === 0 ? <p className="muted">No expenses this month.</p> : (
                <ul className="mini-list">
                  {topCategories.map((c) => (
                    <li key={c.category}>
                      <div className="row small"><strong><span className="dot" style={{ background: colorFor(c.category) }} /> {c.category}</strong><span className="muted">{formatINR(c.total)} ({c.percent}%)</span></div>
                      <ProgressBar percent={c.percent} label={`${c.category} share of spending`} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card">
              <h2 className="section-title">Budget performance</h2>
              {budgetPerformance.items.length === 0 ? <p className="muted">No budgets were set for this month.</p> : (
                <>
                  <ul className="mini-list">
                    {budgetPerformance.items.map((b) => (
                      <li key={b._id}>
                        <div className="row small"><strong>{b.category}</strong><span className={b.status === 'exceeded' ? 'neg' : 'muted'}>{formatINR(b.spent, { whole: true })} of {formatINR(b.limit, { whole: true })} ({b.percentUsed}%)</span></div>
                        <ProgressBar percent={b.percentUsed} status={b.status} label={`${b.category} budget used`} />
                      </li>
                    ))}
                  </ul>
                  <p className="muted small">{budgetPerformance.alerts.exceeded} over budget, {budgetPerformance.alerts.warning} near the limit.</p>
                </>
              )}
            </section>
          </div>

          <div className="two-col" style={{ marginTop: 20 }}>
            <section className="card">
              <h2 className="section-title">Savings progress</h2>
              {savingsProgress.length === 0 ? <p className="muted">No savings goals yet.</p> : (
                <ul className="mini-list">
                  {savingsProgress.map((g) => (
                    <li key={g._id}>
                      <div className="row small"><strong>{g.name}</strong><span className="muted">{formatINR(g.savedAmount, { whole: true })} of {formatINR(g.targetAmount, { whole: true })} by {formatDate(g.targetDate)}</span></div>
                      <ProgressBar percent={g.progress.percent} status={g.progress.completed ? 'done' : 'ok'} label={`${g.name} progress`} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card">
              <h2 className="section-title">Observations</h2>
              {observations.length === 0 ? <p className="muted">Nothing notable this month.</p> : (
                <ul className="insight-list">
                  {observations.map((i) => <li key={i.id} className={`insight insight-${MARK[i.type]}`}><strong>{i.title}</strong><span className="muted">{i.detail}</span></li>)}
                </ul>
              )}
              <p className="small">
                Financial health score: {healthScore.sufficient ? <strong>{healthScore.score} / 100 ({healthScore.band})</strong> : <span className="muted">not enough data</span>}.
                <span className="muted"> Educational indicator, not financial advice.</span>
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
