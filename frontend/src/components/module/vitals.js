// The vital signs that nurses measure in triage, the wards and the clinic, with the normal range of an adult.
import { toDate, words } from './format';

export const SIGNS = [
  { key: 'temperature', name: 'Temperature', unit: '°C', low: 36, high: 38 },
  { key: 'pulseRate', name: 'Pulse', unit: '/min', low: 60, high: 100 },
  { key: 'respirationRate', name: 'Breaths', unit: '/min', low: 12, high: 20 },
  { key: 'systolic', name: 'Systolic pressure', unit: 'mmHg', low: 90, high: 140 },
  { key: 'diastolic', name: 'Diastolic pressure', unit: 'mmHg', low: 60, high: 90 },
  { key: 'spo2', name: 'Oxygen', unit: '%', low: 95, high: 100 },
  { key: 'bloodSugar', name: 'Blood sugar', unit: 'mg/dL', low: 70, high: 140 },
  { key: 'bmi', name: 'BMI', unit: '', low: 18.5, high: 25 },
];

/** From this value down or up a sign is critical, high or medium: [below, from] for each level. */
const LIMITS = {
  spo2: [[90], [94], [97]], temperature: [[35, 40], [36, 39], [36.5, 38.5]], pulseRate: [[40, 130], [50, 110], [60, 100]], respirationRate: [[8, 25], [11, 21], [12, 18]],
  systolic: [[70, 200], [90, 180], [100, 160]], bloodSugar: [[50, 400], [70, 300], [80, 200]], painScore: [[-1, 9], [-1, 7], [-1, 4]],
};
export const RISKS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const RISK_TONE = { LOW: 'green', MEDIUM: 'orange', HIGH: 'red', CRITICAL: 'red' };

/** Nobody has 98 °C: a temperature that high was typed in Fahrenheit. */
export const celsius = value => (value > 50 ? Math.round(((value - 32) * 50) / 9) / 10 : value);
export const pressure = text => { const m = String(text || '').match(/^\s*(\d{2,3})\s*\/\s*(\d{2,3})/); return m ? { systolic: Number(m[1]), diastolic: Number(m[2]) } : {}; };
export const bmiOf = (height, weight) => (height > 0 && weight > 0 ? Math.round((weight / (height / 100) ** 2) * 10) / 10 : null);
export const bmiWord = bmi => (!(bmi > 0) ? null : bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal weight' : bmi < 30 ? 'Overweight' : 'Obese');

// Children: usual values at rest up to that age in months: pulse, breaths, upper and lower pressure (American Heart Association, PALS)
const CHILDREN = [
  [1, [100, 205], [30, 60], [60, 90], [35, 55]], [12, [100, 180], [30, 53], [72, 104], [37, 56]], [36, [98, 140], [22, 37], [86, 106], [42, 63]],
  [72, [80, 120], [20, 28], [89, 112], [46, 72]], [144, [75, 118], [18, 25], [97, 120], [57, 80]],
];
const PLACE = { pulseRate: 1, respirationRate: 2, systolic: 3, diastolic: 4 };
const childZone = (key, patient) => {
  if (!PLACE[key] || !patient?.dateOfBirth) return undefined;
  const months = (Date.now() - toDate(patient.dateOfBirth)) / 2629800000;
  return CHILDREN.find(([up]) => months < up)?.[PLACE[key]];
};
/** The usual values of a sign at the age of the patient: [low, high] */
export const zoneOf = (key, patient) => childZone(key, patient) ?? (({ low, high } = {}) => [low, high])(SIGNS.find(s => s.key === key));

const read = v => {
  const values = { ...v, ...pressure(v?.bloodPressure) };
  return key => { const n = values[key] === null || values[key] === undefined || values[key] === '' ? NaN : Number(values[key]); return Number.isNaN(n) ? undefined : key === 'temperature' ? celsius(n) : n; };
};
/** 0 usual, 1 medium, 2 high, 3 critical. A child is judged by its own zone: more than a fifth beyond it is high. */
const level = (key, value, patient) => {
  const own = childZone(key, patient);
  if (own) return value < own[0] * 0.8 || value > own[1] * 1.2 ? 2 : value < own[0] || value > own[1] ? 1 : 0;
  const i = (LIMITS[key] || []).findIndex(([low, high]) => value < low || value >= high);
  return i < 0 ? 0 : 3 - i;
};

/** The highest risk that one of the signs shows. */
export function riskOf(vitals, patient) {
  const get = read(vitals);
  return RISKS[Math.max(0, ...Object.keys(LIMITS).map(key => { const value = get(key); return value === undefined ? 0 : level(key, value, patient); }))];
}

/** One row for each measured sign as ResultRow wants it. earlier is the reading before this one. */
export function signRows(vitals, earlier, patient) {
  const get = read(vitals), before = read(earlier);
  return SIGNS.map(({ key, ...sign }) => {
    const value = get(key), [low, high] = zoneOf(key, patient), out = value < low || value > high;
    return { ...sign, low, high, value, before: before(key), tone: out ? (level(key, value, patient) > 1 ? 'red' : 'orange') : undefined };
  }).filter(r => r.value !== undefined);
}

/** "BP 128/80, pulse 82, 36.8 °C, oxygen 98%": one reading in a line. */
export const signsText = v => (!v ? '' : [v.bloodPressure && `BP ${v.bloodPressure}`, v.pulseRate && `pulse ${v.pulseRate}`, v.temperature && `${celsius(v.temperature)} °C`, v.spo2 && `oxygen ${v.spo2}%`, v.respirationRate && `${v.respirationRate} breaths`, v.bloodSugar && `sugar ${v.bloodSugar}`, v.weight && `${v.weight} kg`].filter(Boolean).join(', '));
export const painWord = n => (n === '' || n === null || n === undefined ? null : Number(n) === 0 ? 'No pain' : n <= 3 ? 'Mild' : n <= 6 ? 'Moderate' : n <= 8 ? 'Severe' : 'Unbearable');
export const riskText = risk => (risk ? `${words(risk)} risk` : '');

/** The allergy as it was written down, or nothing when the note only says that there is none. Anything more than that is shown. */
export const allergyOf = text => (!text || /^\s*(n\.?k\.?d?\.?a\.?|nil|no|none( known| reported| noted)?|no known( drug| food)?( allerg(y|ies))?|no allerg(y|ies)|-+)\s*\.?\s*$/i.test(text) ? '' : text.trim());

export const activeAllergies = d => d.allergies.filter(a => a.status === 'ACTIVE');
/** What nurses wrote about allergies beyond the list: "Penicillin (Skin rash)" is covered when Penicillin is on it, "Penicillin, sulfa" is not. */
export function notesLeft(d) {
  const known = d.allergies.flatMap(a => [a.allergen, a.reaction]).filter(Boolean).map(x => x.toLowerCase());
  return d.allergyNotes.filter(note => /[a-z]/.test(known.reduce((text, x) => text.split(x).join(' '), note.toLowerCase()).replace(/\b(and|with|severe|moderate|mild|allergy|to|allergic|reaction)\b/g, '')));
}
/** Both as names: d = { allergies: the list, allergyNotes: what was written down in assessments }. */
export const allergiesOf = d => [...activeAllergies(d).map(a => a.allergen), ...notesLeft(d)];

// ── In the wards ──

/** A reading of the ward chart with the names used here. */
export const fromWard = v => ({ ...v, pulseRate: v.pulse, respirationRate: v.respiratoryRate, systolic: v.bloodPressureSystolic, diastolic: v.bloodPressureDiastolic, bloodPressure: v.bloodPressureSystolic ? `${v.bloodPressureSystolic}/${v.bloodPressureDiastolic ?? '—'}` : null });

const WARD = [
  { key: 'pulseRate', span: 40, label: 'Pulse', unit: '/min' }, { key: 'systolic', span: 60, label: 'Blood pressure', brief: 'BP', unit: 'mmHg', second: 'diastolic', short: true, goal: 'Upper value' }, { key: 'spo2', span: 10, label: 'Oxygen', unit: '%', zone: [95] },
  { key: 'respirationRate', span: 12, label: 'Breaths', unit: '/min' }, { key: 'temperature', span: 3, label: 'Temperature', unit: '°C' }, { key: 'painScore', span: 6, label: 'Pain', unit: 'of 10', zone: [undefined, 3], goal: 'Acceptable' },
  { key: 'bloodSugar', span: 80, label: 'Blood sugar', unit: 'mg/dL', zone: [70, 180] }, { key: 'weight', span: 6, label: 'Weight', unit: 'kg', zone: [], quiet: true },
];
/** The signs of the ward chart as SignsCard and SignCharts of care.jsx want them. */
export const wardSigns = patient => WARD.map(s => {
  const zone = s.zone ?? zoneOf(s.key, patient);
  return { ...s, zone, alarm: value => ((value < zone[0] || value > zone[1]) && level(s.key, value, patient) > 1 ? (value < zone[0] ? 'low' : 'high') : null) };
});
