import { colorFor } from '../utils/categories';
import { formatDate, formatINR } from '../utils/format';

export default function TransactionLine({ tx }) {
  const income = tx.type === 'income';
  return (
    <li className="tx-line">
      <span className="dot" style={{ background: colorFor(tx.category) }} />
      <div className="tx-main">
        <strong>{tx.description || tx.category}</strong>
        <span className="muted">{tx.category} · {formatDate(tx.date)}</span>
      </div>
      <b className={income ? 'pos' : 'neg'}>{income ? '+' : '−'}{formatINR(tx.amount)}</b>
    </li>
  );
}
