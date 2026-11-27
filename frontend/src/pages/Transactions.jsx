import { useCallback, useEffect, useState } from 'react';
import Modal from '../components/Modal';
import { ErrorBlock, LoadingBlock } from '../components/PageState';
import TransactionModal from './TransactionModal';
import { deleteTransaction, getCategories, listTransactions } from '../services/transactionService';
import { parseError } from '../services/api';
import { colorFor } from '../utils/categories';
import { formatDate, formatINR } from '../utils/format';

const SORTS = {
  newest: { sortBy: 'date', order: 'desc', label: 'Newest first' },
  oldest: { sortBy: 'date', order: 'asc', label: 'Oldest first' },
  high: { sortBy: 'amount', order: 'desc', label: 'Highest amount' },
  low: { sortBy: 'amount', order: 'asc', label: 'Lowest amount' },
};
const INITIAL = { search: '', type: '', category: '', from: '', to: '', sort: 'newest' };

export default function Transactions() {
  const [meta, setMeta] = useState(null);
  const [filters, setFilters] = useState(INITIAL);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // { tx? } | null
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { getCategories().then(setMeta).catch((e) => setError(parseError(e).message)); }, []);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => { setFilters((f) => (f.search === search ? f : { ...f, search })); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    const { sort, ...rest } = filters;
    const params = { page, limit: 10, sortBy: SORTS[sort].sortBy, order: SORTS[sort].order };
    Object.entries(rest).forEach(([k, v]) => v && (params[k] = v));
    listTransactions(params)
      .then((d) => { if (!cancelled) { setData(d); setError(''); } })
      .catch((e) => !cancelled && setError(parseError(e).message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [filters, page]);

  useEffect(load, [load]);

  const setFilter = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value, ...(k === 'type' ? { category: '' } : {}) })); setPage(1); };
  const dirty = JSON.stringify(filters) !== JSON.stringify(INITIAL) || search !== '';
  const reset = () => { setSearch(''); setFilters(INITIAL); setPage(1); };

  const categoryOptions = !meta ? [] : filters.type === 'income' ? meta.incomeCategories : filters.type === 'expense' ? meta.expenseCategories : [...meta.expenseCategories, ...meta.incomeCategories];

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteTransaction(toDelete._id);
      setToDelete(null);
      if (data.items.length === 1 && page > 1) setPage(page - 1); else load();
    } catch (e) { setError(parseError(e).message); setToDelete(null); }
    setDeleting(false);
  };

  const onSaved = () => { setModal(null); load(); };

  if (error && !data) return <ErrorBlock message={error} onRetry={() => window.location.reload()} />;
  if (!data || !meta) return <LoadingBlock label="Loading transactions…" />;

  const { items, summary, pagination } = data;

  return (
    <>
      <div className="page-head row">
        <h1>Transactions</h1>
        <button type="button" className="btn btn-primary" onClick={() => setModal({})}>Add transaction</button>
      </div>
      {error && <div className="form-alert" role="alert">{error}</div>}

      <div className="filters card">
        <input className="search" type="search" placeholder="Search description or category" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Type" value={filters.type} onChange={setFilter('type')}>
          <option value="">Income and expenses</option><option value="income">Income</option><option value="expense">Expenses</option>
        </select>
        <select aria-label="Category" value={filters.category} onChange={setFilter('category')}>
          <option value="">All categories</option>
          {categoryOptions.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label className="date-filter">From <input type="date" value={filters.from} max={filters.to || undefined} onChange={setFilter('from')} /></label>
        <label className="date-filter">To <input type="date" value={filters.to} min={filters.from || undefined} onChange={setFilter('to')} /></label>
        <select aria-label="Sort" value={filters.sort} onChange={setFilter('sort')}>
          {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
        {dirty && <button type="button" className="btn" onClick={reset}>Clear filters</button>}
      </div>

      <div className="summary-strip">
        <span>Income <b className="pos">{formatINR(summary.totalIncome)}</b></span>
        <span>Expenses <b className="neg">{formatINR(summary.totalExpense)}</b></span>
        <span>Net <b>{formatINR(summary.net)}</b></span>
        <span className="muted">{summary.count} matching</span>
      </div>

      {items.length === 0 ? (
        <div className="card empty">
          <h3>{dirty ? 'No transactions match these filters' : 'No transactions yet'}</h3>
          <p className="muted">{dirty ? 'Try a wider date range or clear the filters.' : 'Record your first income or expense to get started.'}</p>
          {!dirty && <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setModal({})}>Add transaction</button>}
        </div>
      ) : (
        <div className="card table-card" style={{ opacity: loading ? 0.65 : 1 }}>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Payment</th><th className="num">Amount</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t._id}>
                    <td>{formatDate(t.date)}</td>
                    <td>{t.description || <span className="muted">—</span>}</td>
                    <td><span className="dot" style={{ background: colorFor(t.category) }} /> {t.category}</td>
                    <td>{t.paymentMethod}</td>
                    <td className={`num ${t.type === 'income' ? 'pos' : 'neg'}`}>{t.type === 'income' ? '+' : '−'}{formatINR(t.amount)}</td>
                    <td className="actions">
                      <button type="button" className="link-btn" onClick={() => setModal({ tx: t })}>Edit</button>
                      <button type="button" className="link-btn danger" onClick={() => setToDelete(t)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="muted">Page {pagination.page} of {pagination.pages}</span>
            <button type="button" className="btn" disabled={page >= pagination.pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}

      {modal && <TransactionModal tx={modal.tx} meta={meta} onClose={() => setModal(null)} onSaved={onSaved} />}
      {toDelete && (
        <Modal title="Delete this transaction?" onClose={() => setToDelete(null)}>
          <p className="muted">{toDelete.description || toDelete.category}, {formatINR(toDelete.amount)} on {formatDate(toDelete.date)}. This cannot be undone.</p>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setToDelete(null)}>Keep it</button>
            <button type="button" className="btn btn-danger" disabled={deleting} onClick={confirmDelete}>{deleting ? 'Deleting…' : 'Delete transaction'}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
