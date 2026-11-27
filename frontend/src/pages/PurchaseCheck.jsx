import { useEffect, useState } from 'react';
import FormField from '../components/FormField';
import { checkPurchase } from '../services/toolsService';
import { getCategories } from '../services/transactionService';
import { parseError } from '../services/api';

const VERDICT = {
  comfortable: { label: 'Fits comfortably', cls: 'badge-ok' },
  review: { label: 'Worth a second look', cls: 'badge-warning' },
  stretch: { label: 'A stretch right now', cls: 'badge-exceeded' },
};
const LEVEL = { ok: 'good', info: 'neutral', caution: 'warn', concern: 'bad' };

export default function PurchaseCheck() {
  const [categories, setCategories] = useState([]);
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('Shopping');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { getCategories().then((m) => setCategories(m.expenseCategories)).catch(() => {}); }, []);

  const run = async (e) => {
    e.preventDefault();
    if (!(Number(price) > 0)) return setError('Enter a price greater than 0.');
    setBusy(true); setError('');
    try { setResult(await checkPurchase({ price: Number(price), category })); }
    catch (err) { setError(parseError(err).message); }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head"><h1>Purchase check</h1><p className="muted">See how a planned purchase would affect this month's budget and your savings goal.</p></div>
      <div className="two-col" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={run} noValidate>
          {error && <div className="form-alert" role="alert">{error}</div>}
          <FormField label="Price (₹)" type="number" inputMode="decimal" min="0" step="1" value={price} onChange={(e) => setPrice(e.target.value)} />
          <FormField as="select" label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</FormField>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Checking…' : 'Check this purchase'}</button>
        </form>
        <section className="card" aria-live="polite">
          {!result && <div className="empty muted">Enter a price to see the impact.</div>}
          {result && (
            <>
              <span className={`badge ${VERDICT[result.verdict].cls}`}>{VERDICT[result.verdict].label}</span>
              <ul className="insight-list" style={{ marginTop: 16 }}>
                {result.impacts.map((i) => <li key={i.key} className={`insight insight-${LEVEL[i.level]}`}><span>{i.text}</span></li>)}
              </ul>
              <p className="muted small">{result.note}</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
