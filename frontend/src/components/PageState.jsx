export const LoadingBlock = ({ label = 'Loading…' }) => <div className="card empty muted" role="status">{label}</div>;

export const MonthNote = () => (
  <p className="muted small month-note" role="note">This month is still in progress, so comparisons with last month's full total will look lower until it ends.</p>
);

export const ErrorBlock = ({ message, onRetry }) => (
  <div className="card empty" role="alert">
    <h3>Could not load this page</h3>
    <p className="muted">{message}</p>
    {onRetry && <button type="button" className="btn" style={{ marginTop: 16 }} onClick={onRetry}>Try again</button>}
  </div>
);
