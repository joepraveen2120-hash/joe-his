// What the reports have in common: periods, dates of a column, and how a value is written.
import { daysBetween, daysFromNow, isoDate, money, moneyShort, plural, toDate } from '../../components/module/format';

/** department: this report can be asked for one department alone */
export const REPORTS = [
  { key: 'overview', label: 'Overview', department: true },
  { key: 'outpatients', label: 'OPD', department: true },
  { key: 'inpatients', label: 'IPD', department: true },
  { key: 'emergency', label: 'Emergency' },
  { key: 'theatre', label: 'Operation Theatre', department: true },
  { key: 'diagnostics', label: 'Tests and Scans', department: true },
  { key: 'pharmacy', label: 'Pharmacy' },
  { key: 'blood-bank', label: 'Blood Bank' },
  { key: 'income', label: 'Income', needs: 'BILLING_VIEW' },
];

const firstOfMonth = back => { const d = new Date(); return isoDate(new Date(d.getFullYear(), d.getMonth() - back, 1)); };
const lastOfMonth = back => { const d = new Date(); return isoDate(new Date(d.getFullYear(), d.getMonth() - back + 1, 0)); };
export const PERIODS = [
  { value: 'today', label: 'Today', dates: () => [isoDate(), isoDate()] },
  { value: '7', label: 'Last 7 days', dates: () => [daysFromNow(-6), isoDate()] },
  { value: '30', label: 'Last 30 days', dates: () => [daysFromNow(-29), isoDate()] },
  { value: 'month', label: 'This month', dates: () => [firstOfMonth(0), isoDate()] },
  { value: 'last-month', label: 'Last month', dates: () => [firstOfMonth(1), lastOfMonth(1)] },
  { value: '90', label: 'Last 90 days', dates: () => [daysFromNow(-89), isoDate()] },
  { value: 'year', label: 'This year', dates: () => [`${new Date().getFullYear()}-01-01`, isoDate()] },
  { value: '12-months', label: 'Last 12 months', dates: () => [firstOfMonth(11), isoDate()] },
  { value: 'own', label: 'Own dates' },
];

const part = (v, look) => toDate(v).toLocaleDateString('en-GB', look);
const LONG = { day: 'numeric', month: 'long', year: 'numeric' };
/** "2 to 31 December 2026", "15 November to 31 December 2026" */
export function periodText(from, to, month = 'long') {
  const look = { ...LONG, month };
  if (from === to) return part(to, look);
  const [a, b] = [from.split('-'), to.split('-')];
  return `${part(from, a[0] !== b[0] ? look : a[1] !== b[1] ? { day: 'numeric', month } : { day: 'numeric' })} to ${part(to, look)}`;
}
export const beforeText = (from, to) => { const n = daysBetween(from, to) + 1; return n === 1 ? 'the day before' : `the ${plural(n, 'day')} before`; };

/** The columns of a chart along the time: for each row the short label below it and its full name. */
export function timeNames(rows, type, to) {
  const dayBefore = v => { const d = toDate(v); d.setDate(d.getDate() - 1); return isoDate(d); };
  const today = isoDate(), many = rows.length > 12;
  return rows.map(([first], i) => {
    const last = i + 1 < rows.length ? dayBefore(rows[i + 1][0]) : to > today ? today : to, label = part(first, { day: 'numeric', month: 'short' });
    if (type === 'DAY') return { key: first, label: first === today ? 'Today' : label, title: first === today ? 'Today, until now' : part(first, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) };
    if (type === 'WEEK') return { key: first, label, title: periodText(first, last, 'short') };
    const end = toDate(last), whole = first.endsWith('-01') && isoDate(new Date(end.getFullYear(), end.getMonth() + 1, 0)) === last;
    return { key: first, label: part(first, many ? { month: 'short', year: '2-digit' } : { month: 'short' }), title: whole ? part(first, { month: 'long', year: 'numeric' }) : periodText(first, last) };
  });
}
/** Only what a date field can send. Anything else in a link counts as today. */
export const isDate = text => /^\d{4}-\d{2}-\d{2}$/.test(text ?? '') && isoDate(new Date(...text.split('-').map((n, i) => (i === 1 ? n - 1 : Number(n))))) === text;
export const isTime = type => ['DAY', 'WEEK', 'MONTH'].includes(type);

const count = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }), small = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const minutes = v => { const n = Math.round(v); return n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`; };
/** A value as people read it. */
export function written(value, type) {
  if (value === null || value === undefined || value === '') return '—';
  switch (type) {
    case 'NUMBER': return count.format(value);
    case 'DECIMAL': return small.format(value);
    case 'PERCENT': return `${small.format(value)}%`;
    case 'MONEY': return money(Math.round(value));
    case 'MINUTES': return minutes(value);
    case 'DAYS': return plural(small.format(value), 'day');
    case 'DAY': return part(value, { day: 'numeric', month: 'short', year: 'numeric' });
    default: return String(value);
  }
}
/** The same for the scale beside a chart, where room is short. */
export const scaleText = type => v => (type === 'MONEY' ? moneyShort(v) : written(v, type));

/** The difference to the period before: { up, text, good }, or null when there is nothing to compare. good: true, false or undefined when neither is better. */
export function change({ value, before, type, better }) {
  if (value === null || before === null || before === undefined) return null;
  const by = value - before, up = by > 0;
  const text = type === 'MONEY' ? (before ? `${count.format(Math.abs(Math.round((by / before) * 100)))}%` : money(Math.abs(Math.round(by))))
    : type === 'PERCENT' ? plural(small.format(Math.abs(by)), 'point') : written(Math.abs(by), type);
  // Too small to be seen in the figure itself
  if (/^(0|0%|0 .*|₹0)$/.test(text)) return null;
  return { up, text, good: better ? up === (better === 'UP') : undefined };
}

/** For a file: plain numbers and dates, the unit stands in the head. */
const UNIT = { PERCENT: ' (%)', MONEY: ' (₹)', MINUTES: ' (minutes)', DAYS: ' (days)', WEEK: ', week from', MONTH: ', month from' };
export const fileHeads = columns => columns.map(c => (isTime(c.type) ? `Date${UNIT[c.type] ?? ''}` : `${c.title}${UNIT[c.type] ?? ''}`));
export const fileRows = rows => rows.map(r => r.map(v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
export const fileName = (report, title, from, to) => `${report}-${title}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + `-${from}-to-${to}`;

/** Two smaller blocks stand side by side; one that is left over gets the whole width. level: the other one has a line below its name, so this one keeps the room for it. */
export function arranged(blocks) {
  const list = [];
  let open = false;
  blocks.forEach((b, i) => {
    const half = !b.wide && (open || (blocks[i + 1] && !blocks[i + 1].wide));
    list.push({ ...b, full: !half, left: half && !open });
    open = half && !open;
  });
  list.forEach((b, i) => { const other = !b.full && list[b.left ? i + 1 : i - 1]; b.level = !b.note && !!other?.note; });
  return list;
}
