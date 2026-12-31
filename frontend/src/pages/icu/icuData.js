// Fixed lists of the ICU chart: supports, devices, care bundle and the severity scores with their point tables.
import { options, toDate } from '../../components/module/format';

export const SUPPORT = { INVASIVE: 'Ventilator', NIV: 'NIV', HFNC: 'High-flow O₂', OXYGEN: 'Oxygen', ROOM_AIR: 'Room air' };
/** A measured number with as many digits as people expect, like the pH 7.40, and with a real minus sign; nothing when it was not measured. */
export const fixed = (v, digits) => (v === null || v === undefined || v === '' ? null : Number(v).toFixed(digits).replace('-', '−'));
export const withUnit = (v, unit) => (v === null || v === undefined || v === '' ? null : `${v}${/^[%/]/.test(unit) ? '' : ' '}${unit}`);
/** Which fluids somebody wrote down in the last 24 hours. Without an entry a page must not say 0 mL. */
export function charted(flowsheet, now) {
  const day = flowsheet.filter(f => now - toDate(f.recordedAt) <= 24 * 3600000), some = key => day.some(f => f[key] !== null && f[key] !== undefined);
  const intake = some('intakeMl'), urine = some('urineMl'), output = urine || some('otherOutputMl');
  return { intake, urine, output, any: intake || output };
}
export const PRIORITY_TONE = { EMERGENCY: 'red', URGENT: 'orange', ELECTIVE: 'blue' };
export const OUTCOME = {
  STEP_DOWN: { label: 'Moved to ward', tone: 'green' },
  TRANSFERRED_OUT: { label: 'Other hospital', tone: 'purple' },
  DIED: { label: 'Died', tone: 'gray' },
  LAMA: { label: 'Left against advice', tone: 'orange' },
};
export const ISOLATION = [{ value: 'NONE', label: 'None' }, { value: 'CONTACT', label: 'Contact' }, { value: 'DROPLET', label: 'Droplet' }, { value: 'AIRBORNE', label: 'Airborne' }];
export const CODE_STATUS = options(['FULL_CODE', 'DNR', 'DNI', 'COMFORT_CARE']);
export const DEVICES = options(['CENTRAL_LINE', 'ARTERIAL_LINE', 'ENDOTRACHEAL_TUBE', 'TRACHEOSTOMY', 'URINARY_CATHETER', 'NG_TUBE', 'CHEST_DRAIN', 'DIALYSIS_CATHETER']);
export const DRUG_GROUPS = options(['VASOPRESSOR', 'SEDATIVE', 'ANALGESIC', 'INSULIN', 'ANTICOAGULANT', 'FLUID', 'OTHER']);
export const DRUGS = {
  Noradrenaline: ['VASOPRESSOR', '4 mg in 50 mL', 'mcg/kg/min', 'MAP above 65'], Adrenaline: ['VASOPRESSOR', '4 mg in 50 mL', 'mcg/kg/min', 'MAP above 65'],
  Vasopressin: ['VASOPRESSOR', '20 units in 50 mL', 'units/min', 'MAP above 65'], Dobutamine: ['VASOPRESSOR', '250 mg in 50 mL', 'mcg/kg/min', ''],
  Midazolam: ['SEDATIVE', '50 mg in 50 mL', 'mg/hour', 'RASS 0 to −2'], Propofol: ['SEDATIVE', '10 mg/mL', 'mg/hour', 'RASS 0 to −2'], Dexmedetomidine: ['SEDATIVE', '200 mcg in 50 mL', 'mcg/kg/hour', 'RASS 0 to −1'],
  Fentanyl: ['ANALGESIC', '500 mcg in 50 mL', 'mcg/hour', 'Pain score below 4'], Morphine: ['ANALGESIC', '50 mg in 50 mL', 'mg/hour', 'Pain score below 4'],
  'Insulin (regular)': ['INSULIN', '50 units in 50 mL', 'units/hour', 'Glucose 140–180 mg/dL'], Heparin: ['ANTICOAGULANT', '25,000 units in 50 mL', 'units/hour', 'aPTT 60–80 s'],
  Furosemide: ['OTHER', '100 mg in 50 mL', 'mg/hour', ''], Amiodarone: ['OTHER', '450 mg in 250 mL', 'mg/min', ''], 'Ringer lactate': ['FLUID', '500 mL', 'mL/hour', ''],
};

/** Prevention checklist for each shift. */
export const BUNDLE = [
  ['headUp30', 'Head of bed raised 30–45°', 'Ventilator'], ['oralCare', 'Mouth care with chlorhexidine', 'Ventilator'],
  ['sedationBreak', 'Daily sedation break and check if ready to wean', 'Ventilator'], ['cuffPressure', 'Cuff pressure 20–30 cmH₂O', 'Ventilator'],
  ['ulcerPrevention', 'Stress ulcer prevention', 'General'], ['clotPrevention', 'Clot (DVT) prevention', 'General'],
  ['centralLineCare', 'Central line: clean dressing, hub care', 'Lines'], ['centralLineNeeded', 'Central line still needed', 'Lines'],
  ['catheterCare', 'Urinary catheter care', 'Lines'], ['catheterNeeded', 'Urinary catheter still needed', 'Lines'],
  ['turning', 'Turned every 2 hours, skin checked', 'General'], ['eyeCare', 'Eye care', 'General'],
];

const o = (points, text) => ({ value: points, label: `${points} – ${text}` });

/** Points by reading: the first band whose lowest value is reached counts. */
const bands = (...list) => list;
const APACHE = {
  temperature: bands([41, 4], [39, 3], [38.5, 1], [36, 0], [34, 1], [32, 2], [30, 3], [-Infinity, 4]),
  map: bands([160, 4], [130, 3], [110, 2], [70, 0], [50, 2], [-Infinity, 4]),
  heartRate: bands([180, 4], [140, 3], [110, 2], [70, 0], [55, 2], [40, 3], [-Infinity, 4]),
  respiratoryRate: bands([50, 4], [35, 3], [25, 1], [12, 0], [10, 1], [6, 2], [-Infinity, 4]),
  ph: bands([7.7, 4], [7.6, 3], [7.5, 1], [7.33, 0], [7.25, 2], [7.15, 3], [-Infinity, 4]),
  sodium: bands([180, 4], [160, 3], [155, 2], [150, 1], [130, 0], [120, 2], [111, 3], [-Infinity, 4]),
  potassium: bands([7, 4], [6, 3], [5.5, 1], [3.5, 0], [3, 1], [2.5, 2], [-Infinity, 4]),
};
export const pointsFor = (key, value) => APACHE[key].find(([from]) => value >= from)[1];

export const SCORES = {
  SOFA: {
    label: 'SOFA', max: 24, about: 'Organ dysfunction, once a day. A rise of 2 or more suggests sepsis.',
    parts: [
      { key: 'respiration', label: 'Breathing (PaO₂/FiO₂)', options: [o(0, '400 or more'), o(1, 'below 400'), o(2, 'below 300'), o(3, 'below 200 with breathing support'), o(4, 'below 100 with breathing support')] },
      { key: 'coagulation', label: 'Platelets (×10³/µL)', options: [o(0, '150 or more'), o(1, 'below 150'), o(2, 'below 100'), o(3, 'below 50'), o(4, 'below 20')] },
      { key: 'liver', label: 'Bilirubin (mg/dL)', options: [o(0, 'below 1.2'), o(1, '1.2–1.9'), o(2, '2.0–5.9'), o(3, '6.0–11.9'), o(4, '12 or more')] },
      { key: 'cardiovascular', label: 'Circulation', options: [o(0, 'MAP 70 or more'), o(1, 'MAP below 70'), o(2, 'dopamine up to 5 or any dobutamine'), o(3, 'noradrenaline or adrenaline up to 0.1 mcg/kg/min'), o(4, 'noradrenaline or adrenaline above 0.1 mcg/kg/min')] },
      { key: 'cns', label: 'Consciousness (GCS)', options: [o(0, '15'), o(1, '13–14'), o(2, '10–12'), o(3, '6–9'), o(4, 'below 6')] },
      { key: 'renal', label: 'Kidneys (creatinine mg/dL or urine)', options: [o(0, 'below 1.2'), o(1, '1.2–1.9'), o(2, '2.0–3.4'), o(3, '3.5–4.9, or urine below 500 mL/day'), o(4, '5.0 or more, or urine below 200 mL/day')] },
    ],
  },
  APACHE_II: {
    label: 'APACHE II', max: 71, about: 'Severity in the first 24 hours. Use the worst reading of the day for each line.',
    parts: [
      { key: 'temperature', label: 'Temperature (°C)', options: [o(0, '36.0–38.4'), o(1, '38.5–38.9 or 34.0–35.9'), o(2, '32.0–33.9'), o(3, '39.0–40.9 or 30.0–31.9'), o(4, '41 or more, or below 30')] },
      { key: 'map', label: 'Mean arterial pressure', options: [o(0, '70–109'), o(2, '110–129 or 50–69'), o(3, '130–159'), o(4, '160 or more, or below 50')] },
      { key: 'heartRate', label: 'Heart rate', options: [o(0, '70–109'), o(2, '110–139 or 55–69'), o(3, '140–179 or 40–54'), o(4, '180 or more, or below 40')] },
      { key: 'respiratoryRate', label: 'Respiratory rate', options: [o(0, '12–24'), o(1, '25–34 or 10–11'), o(2, '6–9'), o(3, '35–49'), o(4, '50 or more, or below 6')] },
      { key: 'oxygenation', label: 'Oxygenation (mmHg)', options: [o(0, 'PaO₂ above 70, or A-a gradient below 200'), o(1, 'PaO₂ 61–70'), o(2, 'A-a gradient 200–349'), o(3, 'PaO₂ 55–60, or A-a gradient 350–499'), o(4, 'PaO₂ below 55, or A-a gradient 500 or more')], hint: 'A-a gradient when FiO₂ is 50% or more, otherwise PaO₂' },
      { key: 'ph', label: 'Arterial pH', options: [o(0, '7.33–7.49'), o(1, '7.50–7.59'), o(2, '7.25–7.32'), o(3, '7.60–7.69 or 7.15–7.24'), o(4, '7.70 or more, or below 7.15')] },
      { key: 'sodium', label: 'Sodium (mmol/L)', options: [o(0, '130–149'), o(1, '150–154'), o(2, '155–159 or 120–129'), o(3, '160–179 or 111–119'), o(4, '180 or more, or below 111')] },
      { key: 'potassium', label: 'Potassium (mmol/L)', options: [o(0, '3.5–5.4'), o(1, '5.5–5.9 or 3.0–3.4'), o(2, '2.5–2.9'), o(3, '6.0–6.9'), o(4, '7 or more, or below 2.5')] },
      { key: 'creatinine', label: 'Creatinine (mg/dL)', options: [o(0, '0.6–1.4'), o(2, '1.5–1.9 or below 0.6'), o(3, '2.0–3.4'), o(4, '3.5 or more; or 1.5–1.9 with acute kidney failure'), o(6, '2.0–3.4 with acute kidney failure'), o(8, '3.5 or more with acute kidney failure')] },
      { key: 'haematocrit', label: 'Haematocrit (%)', options: [o(0, '30–45.9'), o(1, '46–49.9'), o(2, '50–59.9 or 20–29.9'), o(4, '60 or more, or below 20')] },
      { key: 'wbc', label: 'White cells (×10³/µL)', options: [o(0, '3–14.9'), o(1, '15–19.9'), o(2, '20–39.9 or 1–2.9'), o(4, '40 or more, or below 1')] },
      { key: 'gcs', label: 'Consciousness (15 minus GCS)', options: Array.from({ length: 13 }, (_, i) => o(i, `GCS ${15 - i}`)) },
      { key: 'age', label: 'Age', options: [o(0, 'up to 44'), o(2, '45–54'), o(3, '55–64'), o(5, '65–74'), o(6, '75 or older')] },
      { key: 'chronic', label: 'Severe chronic organ disease', options: [o(0, 'none'), o(2, 'yes, after planned surgery'), o(5, 'yes, without surgery or after emergency surgery')] },
    ],
  },
  GCS: {
    label: 'GCS', max: 15, about: 'Level of consciousness. 8 or less: assess the airway.',
    parts: [
      { key: 'eye', label: 'Eye opening', options: [o(4, 'on their own'), o(3, 'to voice'), o(2, 'to pain'), o(1, 'none')] },
      { key: 'verbal', label: 'Verbal response', options: [o(5, 'oriented'), o(4, 'confused'), o(3, 'words only'), o(2, 'sounds only'), o(1, 'none, or tube in place')] },
      { key: 'motor', label: 'Motor response', options: [o(6, 'obeys commands'), o(5, 'localises pain'), o(4, 'withdraws from pain'), o(3, 'abnormal flexion'), o(2, 'extension'), o(1, 'none')] },
    ],
  },
};

/**
 * What the chart already says about each line of a score, so nobody has to look it up twice.
 * SOFA looks at the last 24 hours, APACHE II at the first 24 hours in the ICU. The clinician still confirms every line.
 */
export function suggestPoints(type, chart) {
  const HOUR = 3600000, time = v => new Date(v).getTime();
  const start = time(chart.stay.admittedAt), now = Date.now();
  const [from, to] = type === 'APACHE_II' ? [start - HOUR, start + 24 * HOUR] : [now - 24 * HOUR, now + HOUR];
  const within = list => list.filter(r => time(r.recordedAt) >= from && time(r.recordedAt) <= to);
  const flow = within(chart.flowsheet), gases = within(chart.abg);
  const readings = (list, key) => list.map(r => r[key]).filter(v => v !== null && v !== undefined);
  const lowest = values => (values.length ? Math.min(...values) : null);
  const found = {};
  const put = (key, points, text) => { found[key] = { points, text }; };

  if (type === 'SOFA') {
    const pf = lowest(readings(gases, 'pfRatio')), helped = ['INVASIVE', 'NIV', 'HFNC'].includes(chart.ventilation[0]?.support) && chart.ventilation[0]?.event !== 'STOP';
    if (pf !== null) put('respiration', pf >= 400 ? 0 : pf >= 300 ? 1 : pf >= 200 || !helped ? 2 : pf >= 100 ? 3 : 4, `lowest P/F ${pf}`);
    const running = chart.infusions.filter(i => !i.stoppedAt && i.category === 'VASOPRESSOR');
    const strong = running.filter(i => /adrenaline|epinephrine/i.test(i.drug));
    const map = lowest(readings(flow, 'map'));
    if (strong.length) put('cardiovascular', strong.some(i => i.rate > 0.1 && /kg/.test(i.rateUnit || '')) ? 4 : 3, strong.map(i => `${i.drug} ${i.rate} ${i.rateUnit ?? ''}`).join(', '));
    else if (running.length) put('cardiovascular', 2, running.map(i => i.drug).join(', '));
    else if (map !== null) put('cardiovascular', map < 70 ? 1 : 0, `lowest MAP ${map}`);
    const gcs = lowest(readings(flow, 'gcs'));
    if (gcs !== null) put('cns', gcs >= 15 ? 0 : gcs >= 13 ? 1 : gcs >= 10 ? 2 : gcs >= 6 ? 3 : 4, `lowest GCS ${gcs}`);
    const urine = readings(flow, 'urineMl').reduce((a, b) => a + b, 0);
    if (now - start > 24 * HOUR && readings(flow, 'urineMl').length > 6 && urine < 500) put('renal', urine < 200 ? 4 : 3, `urine ${urine} mL in 24 hours`);
  }
  if (type === 'APACHE_II') {
    const worst = (key, values, unit = '') => {
      const top = values.map(value => ({ value, points: pointsFor(key, value) })).sort((a, b) => b.points - a.points)[0];
      if (top) put(key, top.points, `${top.value}${unit}`);
    };
    worst('temperature', readings(flow, 'temperature'), ' °C'); worst('map', readings(flow, 'map')); worst('heartRate', readings(flow, 'heartRate')); worst('respiratoryRate', readings(flow, 'respiratoryRate'));
    worst('ph', readings(gases, 'ph')); worst('sodium', readings(gases, 'sodium')); worst('potassium', readings(gases, 'potassium'));
    const oxygen = gases.filter(g => g.po2 && g.fio2).map(g => {
      const gradient = Math.round(g.fio2 * 7.13 - g.pco2 / 0.8 - g.po2);
      return g.fio2 >= 50 ? { points: gradient >= 500 ? 4 : gradient >= 350 ? 3 : gradient >= 200 ? 2 : 0, text: `A-a gradient ${gradient}` } : { points: g.po2 > 70 ? 0 : g.po2 > 60 ? 1 : g.po2 >= 55 ? 3 : 4, text: `PaO₂ ${g.po2}` };
    }).sort((a, b) => b.points - a.points)[0];
    if (oxygen) put('oxygenation', oxygen.points, oxygen.text);
    const gcs = lowest(readings(flow, 'gcs'));
    if (gcs !== null) put('gcs', 15 - gcs, `lowest GCS ${gcs}`);
    const born = chart.stay.admission.patient.dateOfBirth;
    if (born) { const years = Math.floor((start - time(born)) / 31557600000); put('age', years < 45 ? 0 : years < 55 ? 2 : years < 65 ? 3 : years < 75 ? 5 : 6, `${years} years`); }
  }
  return found;
}
