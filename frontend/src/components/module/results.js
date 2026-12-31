// Reading laboratory results: which numbers are in them, what is normal for this patient, what was measured before.
import { dangers, partOf, partsOf, sameWord, testOf } from './labtests';

// The laboratory writes them as text: "9.6", "WBC 11.8, Hb 14.1", with ranges such as "M: 13-17 g/dL | F: 12-15 g/dL" or "Total < 200 | LDL < 100".

/** "3.5-5.0 mEq/L", "< 200" or "> 40" as numbers, or null when the text is something else. */
export function limitsOf(text) {
  const t = String(text || '').trim();
  let m = t.match(/^(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)(?![\d.])/i);
  if (m) return { low: Number(m[1]), high: Number(m[2]) };
  m = t.match(/^(?:<|≤|up to)\s*=?\s*(\d+(?:\.\d+)?)/i);
  if (m) return { high: Number(m[1]) };
  m = t.match(/^(?:>|≥)\s*=?\s*(\d+(?:\.\d+)?)/);
  return m ? { low: Number(m[1]) } : null;
}

/** The part of a range that is for this patient. Ranges for men and women are not used for children. */
function rangeFor(text, patient) {
  const both = String(text || '').match(/\bM:?\s*([<>≤≥]?\s*\d.*?)\s*[,|]\s*F:?\s*([<>≤≥]?\s*\d.*)$/);
  if (!both) return text;
  const years = (Date.now() - new Date(patient?.dateOfBirth ?? NaN)) / 31557600000;
  return years < 13 ? null : { M: both[1], F: both[2] }[String(patient?.gender ?? '')[0]?.toUpperCase()] ?? null;
}

/** The limits of a range for this patient. */
export const limitsFor = (text, patient) => limitsOf(rangeFor(text, patient)) ?? {};

const side = ({ value, low, high }) => (high !== undefined && value > high ? 'high' : low !== undefined && value < low ? 'low' : null);
const number = text => Number(text.replace(/,/g, ''));

/** The numbers in a result with their limits. A single value has no name; a result in words gives an empty list. written: with the digits that the laboratory gave, like 5.0. */
export function valuesOf(lab, patient) {
  const text = String(lab.result ?? '').trim();
  const one = text.match(/^(?:[a-z ]+[,:]\s*)?(\d+(?:,\d{2,3})*(?:\.\d+)?)(?:\s*%|\s+\S+\/\S+)?$/i);
  if (one) { const v = { name: null, value: number(one[1]), written: one[1], ...limitsOf(rangeFor(lab.referenceRange, patient)) }; return [{ ...v, side: side(v) }]; }
  const parts = text.split(/[,;|\n]+/).map(x => x.trim()).filter(Boolean).map(x => x.match(/^([a-z][\w ./()-]*?)\s*[:=]?\s+(\d+(?:\.\d+)?)(?:\s*%|\s+\S+\/\S+)?$/i));
  if (!parts.length || !parts.every(Boolean)) return [];
  const ranges = String(lab.referenceRange || '').split('|').map(x => x.trim().match(/^([a-z][\w./()-]*(?: [a-z][\w./()-]*)*?)(?::\s*|\s+)((?:M:?\s*)?[<>≤≥]?\s*\d.*)$/i)).filter(Boolean);
  return parts.map(([, name, value]) => { const range = ranges.find(r => sameWord(r[1]) === sameWord(name)); const v = { name, value: Number(value), written: value, ...limitsOf(range && rangeFor(range[2], patient)) }; return { ...v, side: side(v) }; });
}

const LONG = { k: 'Potassium', na: 'Sodium', cl: 'Chloride', hb: 'Haemoglobin', wbc: 'White cells', rbc: 'Red cells', plt: 'Platelets', tg: 'Triglycerides', crp: 'CRP', ast: 'AST', alt: 'ALT' };
/** The full name and the unit of a value, as the test catalogue has them: Potassium and mEq/L for the K of a kidney panel. */
export function named(v, lab) {
  const part = partOf(testOf(lab.testName), v.name), bare = (v.name ?? lab.testName).replace(/^serum\s+/i, '');
  return { name: part?.name ?? LONG[sameWord(bare)] ?? bare, unit: part?.unit || lab.unit || '' };
}

/** The values of one result the way a table shows them: with full name and unit, and a word for what is not normal. part is the name as it was written. */
export const resultRows = (lab, patient) => valuesOf(lab, patient).map(v => {
  const part = partOf(testOf(lab.testName), v.name), danger = part && (v.value < part.low || v.value > part.high);
  return { ...v, ...named(v, lab), part: v.name, flag: danger ? 'Critical' : v.side === 'high' ? 'High' : v.side === 'low' ? 'Low' : null, tone: danger ? 'red' : v.side ? 'orange' : undefined };
});

/** What stands out in a result: High, Low, "LDL high", Abnormal or Critical. */
export function labFlags(lab, patient) {
  if (lab.result === null || lab.result === undefined) return [];
  const flags = valuesOf(lab, patient).filter(v => v.side).map(v => ({ label: v.name ? `${named(v, lab).name} ${v.side}` : v.side === 'high' ? 'High' : 'Low', tone: 'orange' }));
  // "Negative" or "No growth" is expected and the result says something else
  const plain = text => String(text).toLowerCase().replace(/[^a-z]/g, '');
  if (!flags.length && lab.referenceRange && !/\d/.test(lab.referenceRange) && lab.referenceRange.length <= 30 && !plain(lab.result).startsWith(plain(lab.referenceRange))) flags.push({ label: 'Abnormal', tone: 'orange' });
  return lab.critical ? [{ label: 'Critical', tone: 'red' }, ...flags] : flags;
}

const when = l => String(l.reportedAt ?? l.orderedAt);
/** One entry for each test with its results from new to old, and the numbers that can be drawn over time. */
export function byTest(labs, patient) {
  const tests = new Map();
  labs.forEach(l => { if (!tests.has(l.testName)) tests.set(l.testName, []); tests.get(l.testName).push(l); });
  return [...tests].map(([name, orders]) => {
    const all = orders.sort((a, b) => when(b).localeCompare(when(a)));
    const done = all.filter(l => l.result !== null && l.result !== undefined).map(l => ({ ...l, values: valuesOf(l, patient), flags: labFlags(l, patient) }));
    const series = [...new Set(done.flatMap(l => l.values.map(v => v.name)))].map(part => {
      const points = done.flatMap(l => l.values.filter(v => v.name === part).map(v => ({ ...v, at: when(l) })));
      return { part, title: named({ name: part }, all[0]), points, low: points[0].low, high: points[0].high };
    }).filter(x => x.points.length > 1);
    return { name, category: all[0].testCategory, done, latest: done[0], waiting: all.filter(l => !['RELEASED', 'REJECTED', 'CANCELLED'].includes(l.status)).length, series };
  });
}

/** A laboratory order as the clinical record shows it: the result only once it is released. */
export const asResult = o => ({ ...o, critical: o.isCritical, orderedAt: o.createdDate, reportedAt: o.releasedAt ?? o.resultEnteredAt, result: o.status === 'RELEASED' ? o.result : null });

/**
 * Every measured value with the one before it, newest first. The same substance from different tests is one entry:
 * platelets from a blood count and from a platelet count.
 */
export function measured(labs, patient) {
  const found = new Map();
  labs.filter(l => l.result !== null && l.result !== undefined).sort((a, b) => when(b).localeCompare(when(a))).forEach(l => valuesOf(l, patient).forEach(v => {
    const about = named(v, l), key = sameWord(about.name);
    if (!found.has(key)) found.set(key, []);
    found.get(key).push({ ...v, ...about, at: when(l), critical: !!l.critical && !!v.side });
  }));
  return [...found.values()].map(([now, before]) => ({ ...now, before: before?.value, beforeWritten: before?.written }));
}

/** The values of one result, each with the one that was measured before it: also when it came from another test. */
export function withBefore(lab, labs, patient) {
  const earlier = labs.filter(l => l.id !== lab.id && l.result && when(l) < when(lab)).sort((a, b) => when(b).localeCompare(when(a))).flatMap(l => valuesOf(l, patient).map(v => [sameWord(named(v, l).name), v]));
  return resultRows(lab, patient).map(v => { const last = earlier.find(([key]) => key === sameWord(v.name))?.[1]; return { ...v, before: last?.value, beforeWritten: last?.written }; });
}

/** What makes a result critical: { name, value, unit }, or nothing for a result in words. */
export function criticalValue(lab, patient) {
  const test = testOf(lab.testName), danger = dangers(test, partsOf(test, lab.result))[0];
  const worst = danger ?? outOfRange(measured([{ ...lab, critical: true }], patient))[0];
  return worst && { name: worst.name, value: worst.written ?? worst.value, unit: worst.unit };
}
/** "Urea 78 mg/dL, Creatinine 2.0 mg/dL": a result for a paper, where every value needs its unit. */
export function withUnits(lab) {
  const text = String(lab.result ?? '').trim(), parts = text.split(/\s*,\s*/).map(x => x.match(/^(.+?)\s+(\d+(?:\.\d+)?)$/));
  const joined = (value, unit) => (unit ? `${value}${unit === '%' ? '' : ' '}${unit}` : value);
  if (parts.length < 2 || !parts.every(Boolean)) return joined(text, lab.unit);
  return parts.map(([, name, value]) => { const about = named({ name }, lab); return `${about.name} ${joined(value, about.unit)}`; }).join(', ');
}

/** Values outside their range, the worst first: critical ones, then by the distance counted in widths of the normal range. */
export function outOfRange(values) {
  const far = r => (r.side === 'high' ? r.value - r.high : r.low - r.value) / ((r.high ?? r.low * 2) - (r.low ?? 0) || 1);
  return values.filter(r => r.side).sort((a, b) => Number(!!b.critical) - Number(!!a.critical) || far(b) - far(a));
}
