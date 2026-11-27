import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { colorFor } from '../utils/categories';
import { formatINR } from '../utils/format';

function DonutTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return <div className="chart-tip"><strong>{p.category}</strong><span>{formatINR(p.total)} ({p.percent}%)</span></div>;
}

// Optional `selected` + `onSelect` make slices and legend rows clickable.
export default function CategoryDonut({ breakdown, selected, onSelect }) {
  const items = breakdown.items.filter((i) => i.total > 0);
  if (!items.length) return <div className="empty muted">No expenses recorded this month.</div>;
  const interactive = typeof onSelect === 'function';
  const pick = (c) => onSelect(selected === c ? null : c);

  return (
    <div className="donut-wrap">
      <div className="donut-box" role="img" aria-label="Spending by category">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={items} dataKey="total" nameKey="category" innerRadius="64%" outerRadius="96%" paddingAngle={2} stroke="none"
              onClick={interactive ? (d) => pick(d.category) : undefined} style={interactive ? { cursor: 'pointer' } : undefined}>
              {items.map((i) => <Cell key={i.category} fill={colorFor(i.category)} fillOpacity={selected && selected !== i.category ? 0.3 : 1} />)}
            </Pie>
            <Tooltip content={<DonutTip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center"><span className="muted">Spent</span><strong>{formatINR(breakdown.total, { whole: true })}</strong></div>
      </div>
      <ul className="legend">
        {items.map((i) => (
          <li key={i.category}>
            {interactive ? (
              <button type="button" className={`legend-btn${selected === i.category ? ' on' : ''}`} aria-pressed={selected === i.category} onClick={() => pick(i.category)}>
                <span className="dot" style={{ background: colorFor(i.category) }} />{i.category}<b>{i.percent}%</b>
              </button>
            ) : (
              <><span className="dot" style={{ background: colorFor(i.category) }} />{i.category}<b>{i.percent}%</b></>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
