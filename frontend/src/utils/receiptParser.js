// Heuristic parsing of OCR text from a receipt. Pure functions, no imports.
// OCR is imperfect: callers must show the result to the user for confirmation.
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
// Only real month names count, and only within one line (otherwise "00\nGST 18" looks like a date).
const MON = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
const pad = (n) => String(n).padStart(2, '0');

function validDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m, d));
  return y >= 2000 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m && dt.getUTCDate() === d;
}

const DATE_PATTERNS = [
  { re: /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g, pick: (m) => [[+m[1], +m[2] - 1, +m[3]]] },
  // dd/mm/yyyy (India first); if that is not a real date, try mm/dd/yyyy
  { re: /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/g, pick: (m) => { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return [[y, +m[2] - 1, +m[1]], [y, +m[1] - 1, +m[2]]]; } },
  { re: new RegExp(`\\b(\\d{1,2})[ \\t-](${MON})[a-z]*\\.?[ \\t,-]+(\\d{4}|\\d{2})\\b`, 'gi'), pick: (m) => [[m[3].length === 2 ? 2000 + +m[3] : +m[3], MONTHS[m[2].toLowerCase()], +m[1]]] },
  { re: new RegExp(`\\b(${MON})[a-z]*\\.?[ \\t]+(\\d{1,2}),?[ \\t]+(\\d{4})\\b`, 'gi'), pick: (m) => [[+m[3], MONTHS[m[1].toLowerCase()], +m[2]]] },
];

export function parseDate(text, today = new Date()) {
  const limit = today.getTime() + 2 * 86400000;
  for (const { re, pick } of DATE_PATTERNS) {
    for (const match of text.matchAll(re)) {
      for (const [y, m, d] of pick(match)) {
        if (m !== undefined && validDate(y, m, d) && Date.UTC(y, m, d) <= limit) return `${y}-${pad(m + 1)}-${pad(d)}`;
      }
    }
  }
  return null;
}

const stripDates = (text) => DATE_PATTERNS.reduce((t, { re }) => t.replace(re, ' '), text);
const NUM_RE = /(?:(?:₹|rs\.?|inr)\s*)?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi;

function numbersIn(line) {
  const out = [];
  for (const m of line.matchAll(NUM_RE)) {
    const raw = m[1].replace(/,/g, '');
    const intPart = raw.split('.')[0];
    if (intPart.length >= 8) continue; // phone numbers, GSTIN fragments, long ids
    const value = Number(raw);
    if (value > 0 && value < 1e7) out.push({ value, decimals: raw.includes('.') });
  }
  return out;
}

const STRONG = /grand\s*total|net\s*(?:amount|payable)|amount\s*(?:due|payable)|total\s*(?:amount|payable|due)|balance\s*due/i;
const PLAIN = /\btotal\b/i;
const NOT_TOTAL = /sub\s*-?\s*total|total\s*(?:qty|quantity|items?|saving|savings|discount)|\b(?:tax|gst|cgst|sgst|igst|discount)\b/i;

export function parseAmount(text) {
  const lines = stripDates(text).split(/\r?\n/);
  const find = (test) => {
    for (let i = 0; i < lines.length; i += 1) {
      if (!test(lines[i])) continue;
      let nums = numbersIn(lines[i]);
      if (!nums.length && lines[i + 1]) nums = numbersIn(lines[i + 1]); // amount wrapped onto the next line
      if (nums.length) return nums[nums.length - 1].value; // amounts sit at the right of the line
    }
    return null;
  };
  const strong = find((l) => STRONG.test(l));
  if (strong !== null) return { amount: strong, source: 'total line' };
  const plain = find((l) => PLAIN.test(l) && !NOT_TOTAL.test(l));
  if (plain !== null) return { amount: plain, source: 'total line' };
  const decimals = lines.flatMap(numbersIn).filter((n) => n.decimals).map((n) => n.value);
  if (decimals.length) return { amount: Math.max(...decimals), source: 'largest amount' };
  return { amount: null, source: null };
}

const SKIP_MERCHANT = /receipt|invoice|tax|gst|bill|cash\s*memo|tel|phone|www|http|date|time|order|table/i;

export function parseMerchant(text) {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    const letters = (line.match(/[A-Za-z]/g) || []).length;
    if (letters >= 3 && letters / line.length >= 0.5 && !SKIP_MERCHANT.test(line)) return line.slice(0, 60);
  }
  return null;
}

export function parseReceipt(text, { today = new Date() } = {}) {
  const { amount, source } = parseAmount(text || '');
  return { amount, amountSource: source, date: parseDate(text || '', today), merchant: parseMerchant(text || '') };
}
