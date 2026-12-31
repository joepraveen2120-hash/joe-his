// Dates, money, names and codes as people read them.

// A date without a time is a calendar day, not midnight in London.
export const toDate = v => (!v ? null : new Date(typeof v === 'string' && v.length === 10 ? `${v}T00:00:00` : v));

const DAY = { day: '2-digit', month: 'short', year: 'numeric' };
// 24 hours, so that nobody mixes up a dose at 2:00 with one at 14:00
const TIME = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };

export const fmtDate = v => (v ? toDate(v).toLocaleDateString('en-IN', DAY) : '—');
export const fmtDay = v => (v ? toDate(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—');
export const fmtTime = v => (v ? toDate(v).toLocaleTimeString('en-IN', TIME) : '—');
export const fmtDateTime = v => (v ? `${fmtDate(v)}, ${fmtTime(v)}` : '—');
export const fmtShort = v => (v ? `${fmtDay(v)}, ${fmtTime(v)}` : '—');

/** "09:30" for today, "29 Dec" for another day: when the exact minute is no longer of use. */
export const fmtSince = v => (v ? (isoDate(toDate(v)) === isoDate() ? fmtTime(v) : fmtDay(v)) : '—');
/** A balance with its sign: +2,210 or −340 */
export const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-IN')}`;

/** "at 09:30" for today, "29 Dec, 09:30" for another day: behind words such as "due" or "since" */
export const fmtAt = v => (v && isoDate(toDate(v)) === isoDate() ? `at ${fmtTime(v)}` : fmtShort(v));
/** "today at 09:30", "yesterday at 21:10" or "27 Dec, 09:30" */
export function fmtWhen(v) {
  if (!v) return '—';
  const days = daysBetween(v);
  return days === 0 ? `today at ${fmtTime(v)}` : days === 1 ? `yesterday at ${fmtTime(v)}` : fmtShort(v);
}

const pad = n => String(n).padStart(2, '0');
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const isoMinute = (d = new Date()) => `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const daysFromNow = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDate(d); };
export const daysBetween = (from, to = new Date()) => {
  const midnight = v => { const d = new Date(toDate(v)); d.setHours(0, 0, 0, 0); return d; };
  return Math.round((midnight(to) - midnight(from)) / 86400000);
};

/** How long ago or how far ahead: "3 h 20 min", "2 days". */
export function span(from, to = new Date()) {
  const minutes = Math.max(0, Math.round((toDate(to) - toDate(from)) / 60000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
  return `${Math.floor(minutes / 1440)} days`;
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const rupees = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const exact = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = v => (v === null || v === undefined || v === '' ? '—' : `${v < 0 ? '−' : ''}₹${(Number.isInteger(Math.round(v * 100) / 100) ? rupees : exact).format(Math.abs(v))}`);
export const moneyExact = v => (v === null || v === undefined || v === '' ? '—' : `${v < 0 ? '−' : ''}₹${exact.format(Math.abs(v))}`);
/** ₹1.2 L, ₹3.4 Cr: for axis labels and tiles where the exact amount would not fit. */
export function moneyShort(v) {
  const n = Math.abs(v || 0), sign = v < 0 ? '−' : '';
  const cut = (x, unit) => `${sign}₹${x >= 100 ? Math.round(x) : Number(x.toFixed(1))}${unit}`;
  if (n >= 99.5e5) return cut(n / 1e7, ' Cr');
  if (n >= 99.5e3) return cut(n / 1e5, ' L');
  if (n >= 1e3) return cut(n / 1e3, 'k');
  return `${sign}₹${Math.round(n)}`;
}

/** A temperature in a column: always one decimal, so that the figures stand below each other. */
export const degrees = v => (v === null || v === undefined || v === '' ? null : Number(v).toFixed(1));

/** The hospital number of a patient without its letters, for places that say MRN already or stand under the name. */
export const mrnOf = p => (typeof p === 'string' ? p : p?.mrn)?.replace(/^MRN/, '');
export const personName = p => (p ? [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ') : '—');
export const doctorName = d => (d ? `Dr. ${personName(d)}` : '—');
export const initials = p => (p ? `${p.firstName?.[0] ?? ''}${p.lastName?.[0] ?? ''}`.toUpperCase() : '?');

/** What happened to an order so far, from [what, who, when, tone], in its order. The time stands alone when all of it was today. */
export function course(entries) {
  const list = entries.filter(([, , at]) => at).sort((a, b) => String(a[2]).localeCompare(String(b[2]))), today = isoDate(), short = list.every(([, , at]) => String(at).slice(0, 10) === today);
  return list.map(([text, who, at, tone]) => ({ text, who, at: short ? fmtTime(at) : fmtShort(at), tone }));
}

/** 45 y, 7 months or 12 days: a newborn is not "0 y". */
export function age(dateOfBirth, on = new Date()) {
  if (!dateOfBirth) return null;
  const born = toDate(dateOfBirth), now = toDate(on);
  let months = (now.getFullYear() - born.getFullYear()) * 12 + now.getMonth() - born.getMonth();
  if (now.getDate() < born.getDate()) months--;
  if (months >= 24) return `${Math.floor(months / 12)} y`;
  if (months >= 1) return plural(months, 'month');
  return plural(Math.max(0, daysBetween(born, now)), 'day');
}
/** 45 y, female */
export const ageSex = p => [age(p?.dateOfBirth), p?.gender?.toLowerCase()].filter(Boolean).join(', ');
/** 45 years, female: where there is room for it */
export const ageSexLong = p => ageSex(p).replace(/^(\d+) y\b/, '$1 years');

const WORDS = {
  ICU: 'ICU', OPD: 'OPD', IPD: 'IPD', OT: 'OT', MRD: 'MRD', NIV: 'NIV (BiPAP / CPAP)', HFNC: 'High-flow nasal oxygen', UPI: 'UPI', NEFT: 'NEFT',
  TDS: 'TDS', SMS: 'SMS', WHATSAPP: 'WhatsApp', EMI: 'EMI', LAB: 'Laboratory', LAMA: 'Left against medical advice', FULL_CODE: 'Full treatment',
  DNR: 'Do not resuscitate (DNR)', DNI: 'Do not intubate (DNI)', AGAINST_MEDICAL_ADVICE: 'Against medical advice', APACHE_II: 'APACHE II', GCS: 'GCS', SOFA: 'SOFA',
  CONTACT: 'Contact', INVASIVE: 'Invasive ventilation', ROOM_AIR: 'Room air', NG_TUBE: 'NG tube', ENDOTRACHEAL_TUBE: 'Endotracheal tube', NOT_DONE: 'Not done',
  SBT_PASSED: 'Breathing trial passed', SBT_FAILED: 'Breathing trial failed', NICU: 'NICU', NGO: 'NGO', SEMI_PRIVATE: 'Semi-private', PEDIATRIC: 'Paediatric',
};
/** APPROVED_BY_HEAD reads "Approved by head". */
export const words = code => {
  if (code === null || code === undefined || code === '') return '—';
  if (WORDS[code]) return WORDS[code];
  const text = String(code).replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};
/** A name inside a sentence: "potassium", but TSH and HbA1c stay as they are. */
export const inText = name => (/^[A-Z][a-z -]+$/.test(name) ? name.toLowerCase() : name);
export const options = codes => codes.map(value => ({ value, label: words(value) }));

/** True when every typed word is somewhere in the given values. */
export const matches = (search, ...values) => {
  const text = values.filter(Boolean).join(' ').toLowerCase();
  return String(search || '').toLowerCase().split(/\s+/).every(word => text.includes(word));
};
export const inDates = (value, from, to) => {
  if (!from && !to) return true;
  if (!value) return false;
  const day = String(value).slice(0, 10);
  return (!from || day >= from) && (!to || day <= to);
};
export const unique = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

// ── Amount in words, as printed on Indian invoices: "Rupees one lakh two thousand five hundred only" ──
const SMALL = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function inWords(n) {
  if (n < 20) return SMALL[n];
  if (n < 100) return [TENS[Math.floor(n / 10)], SMALL[n % 10]].filter(Boolean).join('-');
  for (const [size, name] of [[1e7, 'crore'], [1e5, 'lakh'], [1000, 'thousand'], [100, 'hundred']])
    if (n >= size) return [inWords(Math.floor(n / size)), name, inWords(n % size)].filter(Boolean).join(' ');
  return '';
}
export function moneyInWords(amount) {
  const paise = Math.round(Math.abs(amount || 0) * 100), whole = Math.floor(paise / 100), rest = paise % 100;
  return `Rupees ${whole ? inWords(whole) : 'zero'}${rest ? ` and ${inWords(rest)} paise` : ''} only`;
}

/** The doctor who is signed in, found by name because the login does not say which doctor it belongs to. */
export const signedInDoctor = (doctors, user) => (user?.role === 'DOCTOR' ? doctors.find(d => d.firstName === user.firstName && d.lastName === user.lastName) : undefined);
