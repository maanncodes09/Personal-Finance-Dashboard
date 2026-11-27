import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactINR, formatINR, monthLabel } from '../utils/format';

function ChartTip({ active, payload, netLabel = 'Saved' }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="chart-tip">
      <strong>{monthLabel(p.month)}</strong>
      <span>Balance {formatINR(p.balance)}</span>
      <span className="muted">{netLabel} {formatINR(p.net)}</span>
    </div>
  );
}

export default function BalanceChart({ series, netLabel = 'Saved', label = 'Balance over time' }) {
  return (
    <div className="chart-box" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="balFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.5" />
              <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(167,139,250,0.14)" strokeDasharray="4 6" vertical={false} />
          <XAxis dataKey="month" tickFormatter={(m) => monthLabel(m, { month: 'short' })} tick={{ fill: '#a89fc4', fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={formatCompactINR} tick={{ fill: '#6f6690', fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
          <Tooltip content={<ChartTip netLabel={netLabel} />} cursor={{ stroke: '#c4b5fd', strokeOpacity: 0.3 }} />
          <Area type="monotone" dataKey="balance" stroke="#c4b5fd" strokeWidth={3} fill="url(#balFill)" activeDot={{ r: 5, fill: '#fff', stroke: '#8b5cf6' }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
