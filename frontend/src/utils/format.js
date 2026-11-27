const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export const formatINR = (n, { whole = false } = {}) => (whole ? inrWhole : inr).format(Number(n) || 0);
export const formatDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const EMAIL_RE = /^\S+@\S+\.\S+$/;
export const validators = {
  name: (v) => (v.trim().length < 2 ? 'Enter your name (at least 2 characters)' : ''),
  email: (v) => (EMAIL_RE.test(v.trim()) ? '' : 'Enter a valid email address'),
  password: (v) => (v.length < 8 ? 'Use at least 8 characters' : v.length > 72 ? 'Use at most 72 characters' : ''),
};

const pad = (n) => String(n).padStart(2, '0');
// Local calendar date/month (not UTC) so late-night entries land on the user's day.
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const currentMonth = () => todayISO().slice(0, 7);
export const monthLabel = (ym, opts = { month: 'long', year: 'numeric' }) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' });
};
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
export const formatCompactINR = (n) => `₹${compact.format(Number(n) || 0)}`;
