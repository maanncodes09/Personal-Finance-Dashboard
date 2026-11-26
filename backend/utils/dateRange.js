// All ranges are UTC, start-inclusive and end-exclusive.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function parseDay(str) {
  if (!DATE_RE.test(str)) return null;
  const d = new Date(`${str}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== str ? null : d;
}

// 'YYYY-MM' -> { start, end } covering that whole month.
exports.monthRange = (ym) => {
  if (!MONTH_RE.test(ym)) return null;
  const [y, m] = ym.split('-').map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)) };
};

exports.currentMonthKey = (now = new Date()) => now.toISOString().slice(0, 7);

exports.previousMonthKey = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 7);
};

// Inclusive 'from'/'to' calendar days (YYYY-MM-DD) -> { start, end(exclusive) }. Either side optional.
exports.dayRange = (from, to) => {
  const range = {};
  if (from) {
    const s = parseDay(from);
    if (!s) return null;
    range.start = s;
  }
  if (to) {
    const e = parseDay(to);
    if (!e) return null;
    range.end = new Date(e.getTime() + 24 * 60 * 60 * 1000);
  }
  if (range.start && range.end && range.start >= range.end) return null;
  return range;
};

// Oldest-to-newest list of n month keys ending at endKey (inclusive).
exports.monthKeysBack = (endKey, n) => {
  const keys = [endKey];
  while (keys.length < n) keys.unshift(exports.previousMonthKey(keys[0]));
  return keys;
};

// True when `ym` is the current (UTC) month, i.e. its totals are still growing.
exports.isMonthInProgress = (ym, now = new Date()) => ym === exports.currentMonthKey(now);
