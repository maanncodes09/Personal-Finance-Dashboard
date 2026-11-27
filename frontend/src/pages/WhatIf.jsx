import { useEffect, useState } from 'react';
import FormField from '../components/FormField';
import { runWhatIf } from '../services/toolsService';
import { getCategories } from '../services/transactionService';
import { parseError } from '../services/api';
import { formatINR } from '../utils/format';

const TYPES = { reduce_category: 'Spend less on a category', increase_income: 'Earn more each month', add_expense: 'Add a monthly expense' };
const blank = () => ({ type: 'reduce_category', category: 'Shopping', amount: '2000' });

export default function WhatIf() {
  const [categories, setCategories] = useState([]);
  const [changes, setChanges] = useState([blank()]);
  const [months, setMonths] = useState(12);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { getCategories().then((m) => setCategories(m.expenseCategories)).catch(() => {}); }, []);
  const edit = (i, k, v) => setChanges((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)));

  const run = async (e) => {
    e.preventDefault();
    if (changes.some((c) => !(Number(c.amount) > 0))) return setError('Every change needs an amount greater than 0.');
    setBusy(true); setError('');
    try {
      const body = changes.map((c) => ({ type: c.type, amount: Number(c.amount), ...(c.type === 'reduce_category' ? { category: c.category } : {}) }));
      setResult(await runWhatIf({ changes: body, months: Number(months) }));
    } catch (err) { setError(parseError(err).message); }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head"><h1>What-if simulator</h1><p className="muted">See how a change to your monthly habits could affect your savings.</p></div>
      <div className="two-col" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={run} noValidate>
          {error && <div className="form-alert" role="alert">{error}</div>}
          {changes.map((c, i) => (
            <fieldset key={i} className="change-row">
              <legend className="sr-only">Change {i + 1}</legend>
              <FormField as="select" label="What changes" value={c.type} onChange={(e) => edit(i, 'type', e.target.value)}>
                {Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </FormField>
              <div className="grid-2">
                {c.type === 'reduce_category'
                  ? <FormField as="select" label="Category" value={c.category} onChange={(e) => edit(i, 'category', e.target.value)}>{categories.map((x) => <option key={x}>{x}</option>)}</FormField>
                  : <div />}
                <FormField label="Amount per month (₹)" type="number" inputMode="decimal" min="0" step="1" value={c.amount} onChange={(e) => edit(i, 'amount', e.target.value)} />
              </div>
              {changes.length > 1 && <button type="button" className="link-btn danger" onClick={() => setChanges((cs) => cs.filter((_, j) => j !== i))}>Remove this change</button>}
            </fieldset>
          ))}
          {changes.length < 5 && <button type="button" className="btn" style={{ marginBottom: 16 }} onClick={() => setChanges((cs) => [...cs, blank()])}>Add another change</button>}
          <FormField as="select" label="Project over" value={months} onChange={(e) => setMonths(e.target.value)}>
            {[3, 6, 12, 24, 36].map((m) => <option key={m} value={m}>{m} months</option>)}
          </FormField>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Calculating…' : 'Run simulation'}</button>
        </form>

        <section className="card" aria-live="polite">
          {!result && <div className="empty muted">Run a simulation to see the projected effect.</div>}
          {result && !result.sufficient && <div className="empty"><h3>Not enough history</h3><p className="muted">{result.reason}</p></div>}
          {result?.sufficient && (
            <>
              <p className="muted">Estimated monthly effect</p>
              <p className={`hero-figure ${result.monthlyImpact < 0 ? 'neg' : 'pos'}`}>{result.monthlyImpact >= 0 ? '+' : '−'}{formatINR(Math.abs(result.monthlyImpact), { whole: true })}</p>
              <p>Over {result.months} months that is about <strong>{formatINR(Math.abs(result.projection.difference), { whole: true })}</strong> {result.projection.difference >= 0 ? 'more' : 'less'} saved.</p>
              <div className="table-scroll"><table style={{ minWidth: 420, marginTop: 16 }}>
                <thead><tr><th /><th className="num">Now</th><th className="num">With changes</th></tr></thead>
                <tbody>
                  <tr><td>Income per month</td><td className="num">{formatINR(result.baseline.income, { whole: true })}</td><td className="num">{formatINR(result.scenario.income, { whole: true })}</td></tr>
                  <tr><td>Expenses per month</td><td className="num">{formatINR(result.baseline.expense, { whole: true })}</td><td className="num">{formatINR(result.scenario.expense, { whole: true })}</td></tr>
                  <tr><td>Savings per month</td><td className="num">{formatINR(result.baseline.net, { whole: true })}</td><td className="num">{formatINR(result.scenario.net, { whole: true })}</td></tr>
                  <tr><td>Savings over {result.months} months</td><td className="num">{formatINR(result.projection.baseline, { whole: true })}</td><td className="num">{formatINR(result.projection.scenario, { whole: true })}</td></tr>
                </tbody>
              </table></div>
              {result.changes.filter((c) => c.capped).map((c, i) => <p key={i} className="alert alert-warn" style={{ marginTop: 12 }}>You usually spend about {formatINR(c.applied, { whole: true })} a month on {c.category}, so the cut was limited to that.</p>)}
              <p className="muted small">An estimate based on your average over the last {result.basedOnMonths} month{result.basedOnMonths === 1 ? '' : 's'} with data. Real results will vary.</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
