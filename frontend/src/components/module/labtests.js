// The test catalogue: the sample a test needs, what is measured, what is normal, what is dangerous, and how long it may take.
// The laboratory keeps it on the page "Test catalogue". It is loaded when the app opens, before the first page is drawn, so that every page can ask for a test at once.
import { useSyncExternalStore } from 'react';
import api from '../../utils/api';
import { errorText } from './hooks';

export const SAMPLES = {
  'Venous Blood (EDTA)': ['Blood, EDTA tube', 'Purple tube. Turn it gently 8 times. Keep it at 2 to 8 °C.'],
  'Venous Blood (Plain)': ['Blood, plain tube', 'Red tube. Let it clot for 30 minutes before it is spun.'],
  'Venous Blood (Fluoride)': ['Blood, fluoride tube', 'Grey tube, for glucose. Turn it 8 times at once.'],
  'Venous Blood (Citrate)': ['Blood, citrate tube', 'Blue tube. Fill it exactly to the line and turn it gently 4 times.'],
  'Blood Culture Bottle': ['Blood, culture bottles', 'Clean the skin well. Fill the bottles before any other tube and before the first antibiotic.'],
  'Urine (Spot)': ['Urine, one sample', 'Middle of the stream into a sterile cup. To the laboratory within 2 hours.'],
  'Urine (24h)': ['Urine, 24 hours', 'Throw the first morning urine away, then collect all of it up to the next morning.'],
  Stool: ['Stool', 'Into a sterile cup. To the laboratory within 1 hour.'],
  Sputum: ['Sputum', 'Best early in the morning, coughed up from deep, into a sterile cup.'],
  Swab: ['Swab', 'Use a sterile swab and send it in its transport tube.'],
  CSF: ['Spinal fluid', 'Number the tubes in the order they were filled. To the laboratory at once.'],
};
export const sampleName = type => SAMPLES[type]?.[0] ?? type;

// ── The catalogue ──

const byName = text => String(text ?? '').trim().toLowerCase();
/** One test as the pages use it. parts: { part: short name in a written result or null, name, unit, normal, low, high: critical below and above }. */
const entry = t => ({
  id: t.id, name: t.name, kind: t.kind, sample: t.sampleType, limit: t.limitMinutes ?? null, active: t.active !== false, changedAt: t.modifiedDate, changedBy: t.modifiedBy,
  expected: t.parts?.length ? null : t.expected ?? '',
  parts: t.parts?.length ? t.parts.map(p => ({ part: p.part ?? null, name: p.name ?? p.part ?? t.name, unit: p.unit ?? '', normal: p.normal ?? '', low: p.criticalLow ?? undefined, high: p.criticalHigh ?? undefined })) : null,
});

const EMPTY = { tests: [], find: new Map(), limits: { STAT: 60, URGENT: 240, ROUTINE: 1440, call: 30 }, ready: false, error: null };
let now = EMPTY, answer = '', asked = 0;
const watchers = new Set();
const tell = next => { now = next; watchers.forEach(f => f()); };
const watch = f => { watchers.add(f); return () => watchers.delete(f); };

/** Reads the catalogue. Without a change on the server everything stays as it is, so that nothing is drawn again. */
export async function loadCatalogue() {
  asked = Date.now();
  try {
    const { data } = await api.get('/lab/catalogue'), text = JSON.stringify(data);
    if (text === answer && now.ready) { if (now.error) tell({ ...now, error: null }); return; }
    answer = text;
    const tests = data.tests.map(entry), l = data.limits;
    const find = new Map([...data.tests.flatMap((t, i) => (t.oldNames ?? []).map(old => [byName(old), tests[i]])), ...tests.map(t => [byName(t.name), t])]);
    tell({ tests, find, limits: { STAT: l.statMinutes, URGENT: l.urgentMinutes, ROUTINE: l.routineMinutes, call: l.callMinutes }, ready: true, error: null });
  } catch (error) {
    tell({ ...now, error: errorText(error) });
  }
}
/** Reads it again when it is older than so many minutes: somebody else may have changed a limit. */
export const refreshCatalogue = minutes => { if (now.error || Date.now() - asked > minutes * 60000) loadCatalogue(); };

/** { tests, limits, ready, error }, and the page is drawn again after a change. */
export const useCatalogue = () => useSyncExternalStore(watch, () => now);

/** A test by its name, also by one that older orders use. */
export const testOf = name => now.find.get(byName(name));
/** What can be ordered. */
export const activeTests = () => now.tests.filter(t => t.active);
export const testKinds = () => [...new Set(now.tests.map(t => t.kind))];

const CULTURE = 3 * 24 * 60;
/** How many minutes an order may take: the limit of the test itself, otherwise that of the priority. */
export const minutesFor = o => { const test = testOf(o.testName); return test?.limit ?? (!test && o.testCategory === 'Microbiology' ? CULTURE : now.limits[o.priority] ?? now.limits.ROUTINE); };
export const callMinutes = () => now.limits.call;
/** 30 -> "30 min", 240 -> "4 h", 4320 -> "3 days" */
export const minutesText = m => (m < 60 || m % 60 ? (m > 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`) : m > 48 * 60 && m % 1440 === 0 ? `${m / 1440} days` : `${m / 60} h`);

/** A normal range the way the catalogue keeps it, from what people type: "3.5-5.0", "< 200", "> 40" or "M 13-17, F 12-15". Null when it is something else. */
export function rangeOf(text) {
  const one = t => {
    const both = t.trim().match(/^(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)$/i), side = t.trim().match(/^(<=?|≤|below|under|up to|>=?|≥|above|over)\s*(\d+(?:\.\d+)?)$/i);
    if (both) return Number(both[1]) < Number(both[2]) ? `${both[1]}-${both[2]}` : null;
    return side && `${/^[<≤bu]/i.test(side[1]) ? '<' : '>'} ${side[2]}`;
  };
  const bySex = String(text ?? '').trim().match(/^(?:m|men|male)\b:?\s*(.+?)\s*[,;|/]\s*(?:f|w|women|female)\b:?\s*(.+)$/i);
  if (!bySex) return one(String(text ?? ''));
  const [men, women] = [one(bySex[1]), one(bySex[2])];
  return men && women ? `M ${men}, F ${women}` : null;
}
/** The same range to read: "3.5–5.0", "below 200", "men 13–17, women 12–15". */
export const rangeWords = normal => String(normal ?? '').replace(/-/g, '–').replace(/< /g, 'below ').replace(/> /g, 'above ').replace(/^M (.+), F (.+)$/, 'men $1, women $2');
/** From where on a value is dangerous: "below 2.5 or above 6.5". Empty when there is no such limit. */
export const dangerWords = p => [p.low !== undefined && `below ${p.low}`, p.high !== undefined && `above ${p.high}`].filter(Boolean).join(' or ');

// ── Results as they are stored: "6.4" with unit and range beside it, or "Urea 78, Creatinine 2.0" with "Urea 15-40 | Creatinine 0.6-1.3" ──

export const rangeText = test => (test.parts ? test.parts.map(p => [p.part, p.normal].filter(Boolean).join(' ')).join(' | ') : test.expected);
export const unitText = test => (test.parts?.length === 1 ? test.parts[0].unit : '');
export const resultText = (test, values) => {
  const given = test.parts.filter((p, i) => values[i] !== '' && values[i] !== undefined && values[i] !== null), of = p => String(values[test.parts.indexOf(p)]).trim();
  return test.parts.length === 1 ? given.map(of).join('') : given.map(p => `${p.part} ${of(p)}`).join(', ');
};
/** The numbers of a stored result in the order of the fields, or null when it holds something that has no field. */
export function partsOf(test, result) {
  const text = String(result ?? '').trim();
  if (!text || !test?.parts) return text ? null : test?.parts?.map(() => '') ?? null;
  if (test.parts.length === 1) return /^\d+(\.\d+)?$/.test(text) ? [text] : null;
  const found = text.split(/\s*,\s*/).map(x => x.match(/^(.+?)\s+(\d+(?:\.\d+)?)$/));
  const at = name => test.parts.findIndex(p => p.part.toLowerCase() === name.toLowerCase());
  if (found.some(m => !m || at(m[1]) < 0)) return null;
  const values = test.parts.map(() => '');
  found.forEach(m => { values[at(m[1])] = m[2]; });
  return values;
}

/** What the value of a result is in the catalogue. name: as it is written in the result, like K, or null for a test with one value. */
export const partOf = (test, name) => test?.parts?.find(p => (p.part === null || !name ? p.part === null && !name : sameWord(p.part) === sameWord(name)));
const SHORT = { platelets: 'plt', platelet: 'plt', plateletcount: 'plt', hgb: 'hb', haemoglobin: 'hb', hemoglobin: 'hb', sodium: 'na', potassium: 'k', sgot: 'ast', sgpt: 'alt', tlc: 'wbc', whitecells: 'wbc', redcells: 'rbc', chloride: 'cl', triglycerides: 'tg' };
/** Different ways to write the same thing: Hb, HGB and Haemoglobin. */
export const sameWord = name => { const key = String(name).toLowerCase().replace(/[^a-z0-9]/g, ''); return SHORT[key] ?? key; };
/** The substance without the way it was measured: "Glucose, fasting" is glucose. Controls check a substance. */
export const substance = name => sameWord(String(name).split(',')[0]);

const RISK = {
  k: 'risk of a dangerous heart rhythm', na: 'risk of a seizure', hb: 'a transfusion may be needed', plt: 'risk of bleeding', creatinine: 'the kidneys may be failing', troponini: 'possible heart attack', troponint: 'possible heart attack',
  tsh: 'severe disorder of the thyroid', inr: 'risk of bleeding', aptt: 'risk of bleeding', wbc: 'high risk of infection', glucose: 'act at once',
};
/** What is dangerous in a result, in words for the call to the ward: "Potassium 6.8 mEq/L, risk of a dangerous heart rhythm". */
export function dangers(test, values) {
  if (!test?.parts || !values) return [];
  return test.parts.map((p, i) => {
    const v = values[i] === '' || values[i] === undefined || values[i] === null ? NaN : Number(values[i]);
    if (!(v < p.low || v > p.high)) return null;
    const written = String(values[i]).trim();
    return { name: p.name, value: v, written, unit: p.unit, text: [`${p.name} ${written} ${p.unit}`.trim(), RISK[substance(p.name)]].filter(Boolean).join(', ') };
  }).filter(Boolean);
}
