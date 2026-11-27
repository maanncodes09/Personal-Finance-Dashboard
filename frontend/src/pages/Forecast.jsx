import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import BalanceChart from '../components/BalanceChart';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import { getForecast } from '../services/toolsService';
import { parseError } from '../services/api';
import { formatINR, monthLabel, todayISO } from '../utils/format';

export default function Forecast() {
  const [months, setMonths] = useState(3);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    getForecast(todayISO(), months)
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => !cancelled && setError(parseError(e).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [months]);
  useEffect(load, [load]);

  if (error && !data) return <ErrorBlock message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Building your forecast…" />;

  return (
    <div style={{ opacity: loading ? 0.65 : 1 }}>
      <div className="page-head row">
        <div><h1>Cash-flow forecast</h1><p className="muted">An estimate of your balance, not a prediction or a promise.</p></div>
        <div className="pills" role="group" aria-label="Months ahead">
          {[3, 6, 12].map((m) => <button key={m} type="button" className={`pill${months === m ? ' on' : ''}`} aria-pressed={months === m} onClick={() => setMonths(m)}>{m} months</button>)}
        </div>
      </div>

      {!data.sufficient ? (
        <div className="card empty"><h3>Not enough data yet</h3><p className="muted">{data.reason}</p><Link to="/transactions" className="btn btn-primary" style={{ marginTop: 16 }}>Add transactions</Link></div>
      ) : (
        <>
          {data.warning && (
            <div className="alert alert-danger" role="alert">
              On this estimate your balance could drop below zero in {monthLabel(data.warning.month)} (about {formatINR(data.warning.balance, { whole: true })}).
            </div>
          )}
          <section className="card hero">
            <p className="muted">Estimated balance at the end of {monthLabel(data.months[data.months.length - 1].month)}</p>
            <p className={`hero-figure ${data.months[data.months.length - 1].endBalance < 0 ? 'neg' : ''}`}>{formatINR(data.months[data.months.length - 1].endBalance, { whole: true })}</p>
            <p className="muted">Starting from {formatINR(data.startBalance, { whole: true })} recorded up to today.</p>
            <BalanceChart series={data.months.map((m) => ({ month: m.month, balance: m.endBalance, net: m.net }))} netLabel="Change" label="Estimated balance by month" />
          </section>
          <section className="card table-card">
            <div className="table-scroll">
              <table>
                <thead><tr><th>Month</th><th className="num">Expected income</th><th className="num">Expected spending</th><th className="num">Net</th><th className="num">Estimated balance</th></tr></thead>
                <tbody>
                  {data.months.map((m) => (
                    <tr key={m.month}>
                      <td>{monthLabel(m.month)}{m.partial && <span className="muted small"> (rest of month)</span>}</td>
                      <td className="num">{formatINR(m.income, { whole: true })}</td>
                      <td className="num">{formatINR(m.expense, { whole: true })}{m.recurringExpense > 0 && <span className="muted small"> incl. {formatINR(m.recurringExpense, { whole: true })} recurring</span>}</td>
                      <td className={`num ${m.net < 0 ? 'neg' : 'pos'}`}>{m.net < 0 ? '−' : '+'}{formatINR(Math.abs(m.net), { whole: true })}</td>
                      <td className={`num ${m.endBalance < 0 ? 'neg' : ''}`}>{formatINR(m.endBalance, { whole: true })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <p className="muted small">
            Estimate based on your average over the last {data.basedOnMonths} month{data.basedOnMonths === 1 ? '' : 's'} of non-recurring transactions, plus your active recurring items on their due dates and any future-dated transactions you recorded. Actual results will differ.
          </p>
        </>
      )}
    </div>
  );
}
