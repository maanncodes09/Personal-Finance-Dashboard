import { useSearchParams } from 'react-router-dom';
import Transactions from './Transactions';
import Recurring from './Recurring';

export default function TransactionsHub() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'recurring' ? 'recurring' : 'all';
  const go = (t) => setParams(t === 'all' ? {} : { tab: t });
  return (
    <>
      <div className="pills tabs" role="tablist" aria-label="Transaction views">
        <button type="button" role="tab" aria-selected={tab === 'all'} className={`pill${tab === 'all' ? ' on' : ''}`} onClick={() => go('all')}>All transactions</button>
        <button type="button" role="tab" aria-selected={tab === 'recurring'} className={`pill${tab === 'recurring' ? ' on' : ''}`} onClick={() => go('recurring')}>Recurring</button>
      </div>
      {tab === 'all' ? <Transactions /> : <><div className="page-head"><h1>Recurring transactions</h1></div><Recurring /></>}
    </>
  );
}
