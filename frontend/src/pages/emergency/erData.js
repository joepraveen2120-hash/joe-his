// Words, choices and small calculations of the emergency department.
import { ageSex, doctorName, matches, personName, span, toDate, words } from '../../components/module/format';
import { celsius, riskOf, wardSigns } from '../../components/module/vitals';

export const STEP = { TRIAGE: ['Waits for triage', 'orange'], DOCTOR: ['Waits for a doctor', 'orange'], TREATMENT: ['In treatment', 'blue'], BED: ['Waits for a bed', 'purple'], DONE: ['Ended', 'gray'] };
export const MODES = { WALKED: 'Walked in', VEHICLE: 'Car or taxi', AMBULANCE: 'Ambulance', POLICE: 'Police', REFERRED: 'Sent by another hospital' };
export const OUTCOME = {
  HOME: { label: 'Went home', tone: 'green' }, ADMITTED: { label: 'Admitted', tone: 'blue' }, TRANSFERRED: { label: 'Other hospital', tone: 'purple' }, LEFT: { label: 'Left before the doctor', tone: 'orange' },
  AGAINST_ADVICE: { label: 'Left against advice', tone: 'orange' }, DIED: { label: 'Died', tone: 'gray' }, BROUGHT_DEAD: { label: 'Brought dead', tone: 'gray' },
};
export const LEGAL = {
  ROAD_ACCIDENT: 'Road accident', ASSAULT: 'Assault', FALL: 'Fall from a height', WORK_ACCIDENT: 'Accident at work', BURN: 'Burn', POISONING: 'Poisoning', SELF_HARM: 'Self-harm', SEXUAL_ASSAULT: 'Sexual assault',
  ANIMAL: 'Animal attack or bite', DROWNING: 'Drowning', HANGING: 'Hanging', ELECTRIC_SHOCK: 'Electric shock', WEAPON: 'Firearm or knife', UNKNOWN_PERSON: 'Unknown and not awake', SUDDEN_DEATH: 'Sudden death without a known cause', OTHER: 'Something else',
};
export const legalWord = kind => LEGAL[kind] ?? (kind ? words(kind) : 'Not recorded yet');
export const NOTES = { PROGRESS: 'Progress', NURSING: 'Nursing', SPECIALIST: 'Specialist', FAMILY: 'Talk with the family', HANDOVER: 'Handover' };
export const KINDS = { MEDICINE: 'Medicine', FLUID: 'Fluid', PROCEDURE: 'Procedure' };
export const ROUTES = ['Oral', 'Under the tongue', 'Into the vein', 'Into the muscle', 'Under the skin', 'Inhalation', 'Rectal', 'On the skin', 'Into the bone', 'Nose'];
export const CONDITION = { GOOD: 'Good', STABLE: 'Stable', SERIOUS: 'Serious', CRITICAL: 'Critical' };
export const WANTED = { WARD: 'Ward', ICU: 'ICU', OBSERVATION: 'Observation' };
export const OXYGEN = ['Room air', 'Nasal 2 L/min', 'Nasal 4 L/min', 'Mask 6 L/min', 'Mask 10 L/min', 'Mask 15 L/min', 'High flow', 'NIV', 'Ventilator'];
export const TRANSPORT = ['Ambulance with a nurse', 'Ambulance with a doctor', 'ICU ambulance', 'Own car'];
export const COMPLAINTS = [
  'Chest pain', 'Difficulty breathing', 'Road accident', 'Fall', 'Head injury', 'Unconscious', 'Seizure', 'Weakness on one side', 'Severe headache', 'Fainted', 'Fever', 'Abdominal pain', 'Vomiting and diarrhoea', 'Bleeding', 'Vomiting blood',
  'Burn', 'Deep cut', 'Snake bite', 'Dog bite', 'Poisoning', 'Allergic reaction', 'Asthma attack', 'High blood sugar', 'Low blood sugar', 'Pain in the back or flank', 'Pregnancy with pain or bleeding', 'Assault', 'Child with high fever',
];
/** What is done in an emergency beside the procedures of the price list. */
export const PROCEDURES = [
  'Oxygen', 'Intravenous line', 'Blood sugar at the bed', 'Urinary catheter', 'Stomach tube', 'Stomach wash', 'Resuscitation (CPR)', 'Cardioversion', 'Splint', 'Neck collar', 'Pelvic binder', 'Joint put back in place', 'Foreign body removed',
  'Nose packing', 'Abscess opened', 'Lumbar puncture', 'Ultrasound at the bed', 'Tetanus vaccination', 'Rabies vaccination', 'Snake antivenom',
];
export const isFluid = m => m.dosageForm === 'Injection' && /saline|ringer|dextrose|mannitol|hartmann|albumin/i.test(`${m.medicineName} ${m.genericName}`);

/** "4 hours" → "for 4 hours", "this morning" → "since this morning" */
export const sinceText = text => (!text ? '' : /^(since|for)\b/i.test(text) ? text.toLowerCase() : /^(\d|an?\b|half|about|some|several|one|two|three|four|five|six|a few|few)/i.test(text) ? `for ${text}` : `since ${text}`);
export const placeOf = v => v.place ?? 'Waiting room';
export const isHere = v => v.status !== 'CLOSED';
export const fits = (search, v) => matches(search, personName(v.patient), v.patient.mrn, v.visitNumber, v.complaint, v.diagnosis, v.place, v.doctor && doctorName(v.doctor), v.policeStation, v.policeReference);
const time = v => toDate(v).getTime();
export const minutesOf = (from, to) => (from && to ? Math.max(0, Math.round((time(to) - time(from)) / 60000)) : null);

/** What this patient waits for, how much of the time is used, and the words for it. row: a line of the board; now: the time. */
export function waiting({ visit: v, dueAt }, now) {
  if (!dueAt) return null;
  const from = v.step === 'BED' ? time(v.decidedAt) : time(v.arrivedAt), goal = Math.round((time(dueAt) - from) / 60000), used = Math.round((now - from) / 60000), over = used - goal;
  const what = { TRIAGE: 'triage', DOCTOR: 'a doctor', BED: 'a bed' }[v.step];
  const amount = n => span(new Date(0), new Date(n * 60000));
  return { what, goal, used, over: Math.max(0, over), late: over > 0, share: goal ? Math.min(1, used / goal) : 1, text: over > 0 ? `${amount(over)} too long` : goal ? `within ${amount(goal)}` : 'at once' };
}

// ── Vital signs ──

/** A reading of the emergency with the names that the shared charts use. */
export const fromEr = o => ({ ...o, pulseRate: o.pulse, respirationRate: o.respiratoryRate, bloodPressure: o.systolic ? `${o.systolic}/${o.diastolic ?? '—'}` : null });
/** As in the wards, with the coma score in the place of the weight. */
export const erSigns = patient => [...wardSigns(patient).filter(s => s.key !== 'weight'), { key: 'gcs', span: 6, label: 'Coma score', unit: 'of 15', zone: [15], range: '15', alarm: v => (v <= 12 ? 'low' : null), quiet: true }];

const whole = v => (Number.isInteger(Number(v)) ? null : 'Enter a whole number');
const sign = (name, label, unit, min, max, more) => ({ name, label, unit, type: 'number', min, max, step: 1, check: whole, ...more });
export const SIGN_FIELDS = [
  sign('pulse', 'Pulse', '/min', 0, 300), sign('systolic', 'Upper pressure', 'mmHg', 0, 320), sign('diastolic', 'Lower pressure', 'mmHg', 0, 220, { check: (v, all) => whole(v) ?? (all.systolic && Number(v) > Number(all.systolic) ? 'Higher than the upper one' : null) }),
  sign('spo2', 'Oxygen (SpO₂)', '%', 0, 100), sign('respiratoryRate', 'Breaths', '/min', 0, 120),
  { name: 'temperature', label: 'Temperature', unit: '°C', type: 'number', step: 0.1, check: v => (celsius(Number(v)) < 20 || celsius(Number(v)) > 45 ? 'Please check this' : null), hint: v => (v.temperature > 50 ? `This is ${celsius(Number(v.temperature))} °C` : null) },
  sign('gcs', 'Coma score (GCS)', 'of 15', 3, 15), sign('painScore', 'Pain, 0 to 10', '', 0, 10), sign('bloodSugar', 'Blood sugar', 'mg/dL', 5, 2000, { check: undefined }), sign('weight', 'Weight', 'kg', 0.3, 500, { step: 0.1, check: undefined }),
  { name: 'oxygen', label: 'Oxygen given', suggestions: OXYGEN, placeholder: 'Room air', span: 2, maxLength: 60 },
];
export const MEASURED = SIGN_FIELDS.map(f => f.name).filter(name => name !== 'oxygen');
export const cleanSigns = body => ({ ...body, temperature: body.temperature && celsius(body.temperature) });

// NEWS2, the early warning score of the Royal College of Physicians: for patients from 16 years on. [name, points for a value]
const POINTS = {
  respiratoryRate: ['Breaths', v => (v <= 8 ? 3 : v <= 11 ? 1 : v <= 20 ? 0 : v <= 24 ? 2 : 3)],
  spo2: ['Oxygen', v => (v <= 91 ? 3 : v <= 93 ? 2 : v <= 95 ? 1 : 0)],
  systolic: ['Blood pressure', v => (v <= 90 ? 3 : v <= 100 ? 2 : v <= 110 ? 1 : v <= 219 ? 0 : 3)],
  pulse: ['Pulse', v => (v <= 40 ? 3 : v <= 50 ? 1 : v <= 90 ? 0 : v <= 110 ? 1 : v <= 130 ? 2 : 3)],
  gcs: ['Awake and clear', v => (v < 15 ? 3 : 0)],
  temperature: ['Temperature', v => (v <= 35 ? 3 : v <= 36 ? 1 : v <= 38 ? 0 : v <= 39 ? 1 : 2)],
};
const number = v => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));
const getsOxygen = o => !!o.oxygen && !/^\s*(room air|none|no|nil|-)?\s*$/i.test(o.oxygen);
const adult = p => !p?.dateOfBirth || (Date.now() - time(p.dateOfBirth)) / 31557600000 >= 16;

/** { total, most, missing: [names], parts: [[name, points]] } or nothing: for children, and with fewer than three values. */
export function warning(o, patient) {
  if (!o || !adult(patient)) return null;
  const all = Object.entries(POINTS).map(([key, [name, points]]) => { const v = number(o[key]); return [name, v === undefined ? null : points(key === 'temperature' ? celsius(v) : v)]; });
  const parts = all.filter(([, n]) => n !== null);
  if (parts.length < 3) return null;
  if (getsOxygen(o)) parts.push(['Oxygen given', 2]);
  return { total: parts.reduce((sum, [, n]) => sum + n, 0), most: Math.max(...parts.map(([, n]) => n)), missing: all.filter(([, n]) => n === null).map(([name]) => name), parts };
}
export const warningTone = w => (w.total >= 7 ? 'red' : w.total >= 5 || w.most === 3 ? 'orange' : 'green');
export const warningWord = w => (w.total >= 7 ? 'High risk' : w.total >= 5 || w.most === 3 ? 'Medium risk' : w.total ? 'Low risk' : 'No warning sign');

/** The level that the measured values speak for: only a hint, the complaint can make it more urgent. */
export function levelHint(values, patient) {
  const o = Object.fromEntries(MEASURED.map(key => [key, number(values?.[key])])), some = MEASURED.some(key => o[key] !== undefined);
  if (!some) return null;
  if (o.gcs <= 8 || o.spo2 < 85) return { level: 1, why: o.gcs <= 8 ? 'deeply unconscious' : 'very little oxygen' };
  if (adult(patient)) {
    if (o.systolic < 80 || o.respiratoryRate < 8 || o.pulse < 40 || o.pulse > 150) return { level: 1, why: o.systolic < 80 ? 'very low blood pressure' : o.respiratoryRate < 8 ? 'hardly breathing' : 'dangerous pulse' };
    const w = warning({ ...o, oxygen: values.oxygen }, patient);
    if (w?.total >= 7) return { level: 2, why: `early warning score ${w.total}` };
    if (o.painScore >= 8) return { level: 2, why: 'very strong pain' };
    if (w) return w.total >= 5 || w.most === 3 ? { level: 3, why: w.total >= 5 ? `early warning score ${w.total}` : 'one value is far from normal' } : w.total ? { level: 4, why: `early warning score ${w.total}` } : { level: 5, why: 'all values are normal' };
    return o.painScore >= 8 ? { level: 2, why: 'very strong pain' } : null;
  }
  if (o.painScore >= 8) return { level: 2, why: 'very strong pain' };
  const risk = riskOf(fromEr({ ...o, systolic: o.systolic, diastolic: o.diastolic }), patient);
  return { level: { CRITICAL: 2, HIGH: 2, MEDIUM: 3, LOW: 4 }[risk], why: risk === 'LOW' ? 'normal values for this age' : 'values outside the range for this age' };
}

/** The fast track of a visit: its steps with the goal, when they were done, and what is late. */
export function trackOf({ visit: v, pathways }, now) {
  const p = pathways?.find(x => x.key === v.pathway);
  if (!p) return null;
  const end = v.closedAt ? time(v.closedAt) : now;
  const steps = p.steps.map(s => {
    const at = v.pathwayTimes?.[s.key], due = time(v.arrivedAt) + s.minutes * 60000, took = at ? Math.max(0, Math.round((time(at) - time(v.arrivedAt)) / 60000)) : null;
    return { ...s, at, due, took, late: at ? took > s.minutes : end > due, left: at ? null : Math.round((due - now) / 60000) };
  });
  return { ...p, steps, open: steps.filter(s => !s.at), late: steps.filter(s => !s.at && s.late) };
}

/** Who it is about in a sentence, for a question or a dialog. */
export const whom = p => [personName(p), ageSex(p)].filter(Boolean).join(', ');
