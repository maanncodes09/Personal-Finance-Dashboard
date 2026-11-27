import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import BalanceChart from '../components/BalanceChart';
import CategoryDonut from '../components/CategoryDonut';
import TransactionLine from '../components/TransactionLine';
import ProgressBar from '../components/ProgressBar';
import { GoalProgress } from './Goals';
import InsightsCard from '../components/InsightsCard';
import HealthScoreCard from '../components/HealthScoreCard';
import { TOOLS } from '../layouts/ToolsLayout';
import { ErrorBlock, LoadingBlock, MonthNote } from '../components/PageState';
import { getDashboard } from '../services/dashboardService';
import { parseError } from '../services/api';
import { currentMonth, formatINR, monthLabel } from '../utils/format';

const RANGES = [3, 6, 12];

function Change({ value, invert = false, suffix = 'vs last month' }) {
  if (value === null || value === undefined) return <span className="muted">No earlier month to compare</span>;
  const good = invert ? value <= 0 : value >= 0;
  return <span className={good ? 'pos' : 'neg'}>{value > 0 ? '+' : ''}{value}% <span className="muted">{suffix}</span></span>;
}

export default function Dashboard() {
  const [month, setMonth] = useState(currentMonth());
  const [months, setMonths] = useState(6);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getDashboard({ month, months })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(parseError(e).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [month, months]);

  useEffect(load, [load]);

  const picker = (
    <input className="month-input" type="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" value={month} max={currentMonth()} aria-label="Month"
      onChange={(e) => /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) && setMonth(e.target.value)} />
  );

  if (error) return <ErrorBlock message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Loading your dashboard…" />;

  if (!data.hasData) {
    return (
      <>
        <div className="page-head"><h1>Dashboard</h1></div>
        <div className="card empty">
          <h3>Add your first transaction</h3>
          <p className="muted">Your balance, charts and spending breakdown appear once you record income or expenses.</p>
          <Link to="/transactions" className="btn btn-primary" style={{ marginTop: 16 }}>Add a transaction</Link>
        </div>
      </>
    );
  }

  const { balance, totals, changes, series, categoryBreakdown, recent, budgets, goals } = data;
  const up = balance.change >= 0;

  return (
    <div style={{ opacity: loading ? 0.65 : 1, transition: 'opacity .15s' }}>
      <div className="page-head row">
        <h1>Dashboard</h1>
        {picker}
      </div>

      <section className="card hero">
        <div className="hero-top">
          <div>
            <p className="muted">Net balance through {monthLabel(data.month)}</p>
            <p className="hero-figure">{formatINR(balance.current)}</p>
            <p className={up ? 'pos' : 'neg'}>
              {up ? '+' : '−'}{formatINR(Math.abs(balance.change))}
              {balance.changePercent !== null && ` (${balance.changePercent > 0 ? '+' : ''}${balance.changePercent}%)`}{' '}
              <span className="muted">vs end of last month</span>
            </p>
          </div>
          <div className="pills" role="group" aria-label="Chart range">
            {RANGES.map((r) => (
              <button key={r} type="button" className={`pill${months === r ? ' on' : ''}`} aria-pressed={months === r} onClick={() => setMonths(r)}>{r}M</button>
            ))}
          </div>
        </div>
        <BalanceChart series={series} />
        <p className="muted small">Balance is all income minus all expenses recorded up to each month end, not a bank balance.</p>
      </section>

      <div className="stat-grid">
        <div className="card stat"><p className="muted">Income</p><p className="stat-figure">{formatINR(totals.income)}</p><Change value={changes.income} /></div>
        <div className="card stat"><p className="muted">Expenses</p><p className="stat-figure">{formatINR(totals.expense)}</p><Change value={changes.expense} invert /></div>
        <div className="card stat">
          <p className="muted">Net savings</p>
          <p className={`stat-figure ${totals.net < 0 ? 'neg' : ''}`}>{formatINR(totals.net)}</p>
          <span className="muted">{totals.income > 0 ? `Savings rate ${totals.savingsRate}%` : 'No income recorded this month'}</span>
        </div>
      </div>

      {data.monthInProgress && <MonthNote />}

      <div className="two-col" style={{ marginBottom: 20, alignItems: 'start' }}>
        <HealthScoreCard month={data.month} />
        <InsightsCard month={data.month} />
      </div>

      <div className="two-col">
        <section className="card">
          <h2 className="section-title">Where your money went</h2>
          <CategoryDonut breakdown={categoryBreakdown} />
        </section>
        <section className="card">
          <div className="row"><h2 className="section-title">Recent transactions</h2><Link to="/transactions">View all</Link></div>
          <ul className="tx-list">{recent.map((t) => <TransactionLine key={t._id} tx={t} />)}</ul>
        </section>
      </div>

      <div className="two-col" style={{ marginTop: 20 }}>
        <section className="card">
          <div className="row"><h2 className="section-title">Budget status</h2><Link to="/budgets">Manage</Link></div>
          {budgets.items.length === 0 ? (
            <p className="muted">No budgets for {monthLabel(data.month)}. <Link to="/budgets">Set one</Link> to get warnings at 80%.</p>
          ) : (
            <ul className="mini-list">
              {budgets.items.map((b) => (
                <li key={b._id}>
                  <div className="row small"><strong>{b.category}</strong><span className={b.status === 'exceeded' ? 'neg' : 'muted'}>{formatINR(b.spent, { whole: true })} of {formatINR(b.limit, { whole: true })}</span></div>
                  <ProgressBar percent={b.percentUsed} status={b.status} label={`${b.category} budget used`} />
                </li>
              ))}
            </ul>
          )}
          {(budgets.alerts.exceeded > 0 || budgets.alerts.warning > 0) && (
            <p className={budgets.alerts.exceeded ? 'neg small' : 'small'} role="status">{budgets.alerts.exceeded} over budget, {budgets.alerts.warning} near the limit.</p>
          )}
        </section>
        <section className="card">
          <div className="row"><h2 className="section-title">Savings goals</h2><Link to="/goals">Manage</Link></div>
          {goals.length === 0 ? (
            <p className="muted">No goals yet. <Link to="/goals">Create one</Link> to track your savings.</p>
          ) : (
            <ul className="mini-list">
              {goals.map((g) => (
                <li key={g._id}>
                  <div className="row small"><strong>{g.name}</strong><span className="muted">{formatINR(g.savedAmount, { whole: true })} of {formatINR(g.targetAmount, { whole: true })}</span></div>
                  <GoalProgress goal={g} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card" style={{ marginTop: 20 }}>
        <h2 className="section-title">Planning tools</h2>
        <div className="tool-links">
          {TOOLS.map((t) => <Link key={t.to} to={t.to} className="btn">{t.label}</Link>)}
        </div>
      </section>
    </div>
  );
}
