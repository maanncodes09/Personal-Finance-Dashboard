import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactINR, formatINR, monthLabel } from '../utils/format';

const grid = <CartesianGrid stroke="rgba(167,139,250,0.14)" strokeDasharray="4 6" vertical={false} />;
const tick = { fill: '#a89fc4', fontSize: 12 };
const yAxis = <YAxis tickFormatter={formatCompactINR} tick={{ ...tick, fill: '#6f6690' }} axisLine={false} tickLine={false} width={56} />;

function Tip({ active, payload, label, title }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <strong>{title(label)}</strong>
      {payload.map((p) => <span key={p.dataKey}>{p.name}: {formatINR(p.value)}</span>)}
    </div>
  );
}

export function IncomeExpenseChart({ series }) {
  return (
    <div className="chart-box" role="img" aria-label="Income versus expenses by month">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
          {grid}
          <XAxis dataKey="month" tickFormatter={(m) => monthLabel(m, { month: 'short' })} tick={tick} axisLine={false} tickLine={false} />
          {yAxis}
          <Tooltip content={<Tip title={(m) => monthLabel(m)} />} cursor={{ fill: 'rgba(139,92,246,0.08)' }} />
          <Legend iconType="circle" wrapperStyle={{ color: '#a89fc4', fontSize: 13 }} />
          <Bar dataKey="income" name="Income" fill="#5eead4" radius={[8, 8, 0, 0]} maxBarSize={28} />
          <Bar dataKey="expense" name="Expenses" fill="#8b5cf6" radius={[8, 8, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DailySpendChart({ daily }) {
  return (
    <div className="chart-box" role="img" aria-label="Daily spending this month">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="dailyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.45" /><stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
            </linearGradient>
          </defs>
          {grid}
          <XAxis dataKey="date" tickFormatter={(d) => String(Number(d.slice(8)))} tick={tick} axisLine={false} tickLine={false} interval={4} />
          {yAxis}
          <Tooltip content={<Tip title={(d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })} />} cursor={{ stroke: '#c4b5fd', strokeOpacity: 0.3 }} />
          <Area type="monotone" dataKey="expense" name="Spent" stroke="#c4b5fd" strokeWidth={2.5} fill="url(#dailyFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
