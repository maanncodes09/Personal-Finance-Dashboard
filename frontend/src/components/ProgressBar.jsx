// status: 'ok' | 'warning' | 'exceeded' | 'done'
export default function ProgressBar({ percent, status = 'ok', label }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className={`bar bar-${status}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width)} aria-label={label}>
      <span style={{ width: `${width}%` }} />
    </div>
  );
}
