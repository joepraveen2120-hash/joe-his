// Papers that are made from the record of a stay: the chart of vital signs, the medicine chart, the day in the ICU and the summary of the stay so far.
import { html, table } from '../../components/module/print';
import { resultTables } from '../../components/module/resultPaper';
import { ageSex, degrees, doctorName, fmtDate, fmtDateTime, fmtDay, fmtShort, fmtTime, isoDate, personName, plural, signed, span, toDate, words } from '../../components/module/format';
import { GIVEN, isLate } from '../../components/module/care';
import { asResult } from '../../components/module/results';
import { SUPPORT, fixed, withUnit } from '../icu/icuData';
import { assessmentFacts } from './WardCare';
import { ROUNDS, nameIn } from './stayData';

const HOUR = 3600000, DAY = 24 * HOUR;
const time = v => toDate(v).getTime();
const known = v => v !== null && v !== undefined && v !== '';
const raw = text => ({ isHtml: true, text }), count = n => n.toLocaleString('en-IN');
const part = (title, text) => known(text) && text !== false && html`<h2>${title}</h2><p>${text}</p>`;

const about = (stay, allergies) => {
  const p = stay.patient;
  return [
    ['Patient', personName(p)], ['MRN', p.mrn], ['Age and sex', ageSex(p)], ['Blood group', p.bloodGroup], ['Admission', stay.admissionNumber], ['Admitted', fmtDateTime(stay.admissionDate)], ['Ward and bed', [stay.ward?.wardName, stay.bed?.bedNumber].filter(Boolean).join(', ')], ['Doctor', stay.doctor && doctorName(stay.doctor)],
    ['Allergies', !allergies ? 'Could not be loaded, ask the patient' : allergies.join(', ') || 'None on record'],
  ];
};

// ─── Vital signs ─────────────────────────────────────────────────────────────

const valueOf = ({ key, second, unit }, r) => withUnit(`${r[key]}${second ? `/${r[second] ?? '—'}` : ''}`, unit);
/** The course of one sign as a line in black, with the last value and the lowest and the highest one. */
function curve({ key, second, label, unit }, list) {
  const rows = list.filter(r => known(r[key])).reverse();
  if (rows.length < 2) return null;
  const values = rows.flatMap(r => [r[key], r[second]]).filter(known), low = Math.min(...values), high = Math.max(...values), from = time(rows[0].recordedAt), to = time(rows.at(-1).recordedAt), last = rows.at(-1);
  const line = k => rows.filter(r => known(r[k])).map((r, i) => `${i ? 'L' : 'M'}${(2 + ((time(r.recordedAt) - from) / (to - from || 1)) * 296).toFixed(1)} ${(high === low ? 31 : 58 - ((r[k] - low) / (high - low)) * 54).toFixed(1)}`).join('');
  return html`<div><b>${label}</b> ${valueOf({ key, second, unit }, last)} ${!second && high > low && html`<small>(${low} to ${high})</small>`}${raw(`<svg viewBox="0 0 300 62" preserveAspectRatio="none"><path d="M0 61.5H300" stroke="#bbb" vector-effect="non-scaling-stroke"/><path d="${line(key)}${second ? line(second) : ''}" fill="none" stroke="#1a1a1a" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`)}</div>`;
}
const curves = (signs, list) => { const all = signs.map(s => curve(s, list)).filter(Boolean); return all.length > 0 && html`<div class="curves">${all}</div>`; };
const recent = (list, length, key = 'recordedAt') => { const newest = list[0] ? time(list[0][key]) : 0; return list.filter(r => time(r[key]) >= newest - length); };

/** list: the readings of the ward from new to old, signs: as SignsCard wants them. */
export function signsPaper({ stay, allergies, list, signs }) {
  const shown = recent(list, 3 * DAY), used = signs.filter(s => shown.some(r => known(r[s.key]))), SHORT = { systolic: 'Pressure' };
  return {
    title: 'Chart of vital signs', number: stay.admissionNumber, facts: about(stay, allergies),
    body: html`<h2>${fmtDate(shown.at(-1).recordedAt)} to ${fmtDate(shown[0].recordedAt)}, ${plural(shown.length, 'reading')}</h2>${curves(used, shown)}
      ${table(null, ['Time', ...used.map(s => `#${SHORT[s.key] ?? s.label}`), 'By'], shown.map(r => [fmtShort(r.recordedAt), ...used.map(s => (known(r[s.key]) ? `${r[s.key]}${s.second ? `/${r[s.second] ?? '—'}` : ''}` : '')), r.recordedBy]))}`,
  };
}

// ─── Medicines ───────────────────────────────────────────────────────────────

const doseText = (m, now) => {
  const at = fmtTime(m.scheduledTime), who = m.administeredBy && ` (${m.administeredBy})`;
  if (['ADMINISTERED', 'COMPLETED'].includes(m.status)) return html`<b>${at}</b> given${m.administeredTime && fmtTime(m.administeredTime) !== at && ` at ${fmtTime(m.administeredTime)}`}${who}`;
  return m.status === 'DUE' ? html`<b>${at}</b> ${isLate(m, now) ? 'LATE' : 'planned'}` : html`<b>${at}</b> ${GIVEN[m.status]?.toLowerCase()}${m.reasonIfMissed && `: ${m.reasonIfMissed}`}`;
};
/** The doses of the last days and what is planned, one column for each day. */
export function medicinesPaper({ stay, allergies, list, infusions = [] }) {
  const now = Date.now(), day = m => String(m.scheduledTime).slice(0, 10), days = [...new Set(list.map(day))].sort().slice(-4), rows = new Map();
  list.filter(m => days.includes(day(m))).forEach(m => { const key = [m.medicationName, m.dose, m.route].join('|'); rows.set(key, [...(rows.get(key) ?? []), m]); });
  return {
    title: 'Medicine chart', number: stay.admissionNumber, wide: true, facts: about(stay, allergies),
    body: html`${table('Medicines', ['Medicine', ...days.map(d => (d === isoDate() ? `Today, ${fmtDay(d)}` : fmtDate(d)))], [...rows.values()].sort((a, b) => a[0].medicationName.localeCompare(b[0].medicationName)).map(doses => [
      html`<b>${doses[0].medicationName}</b><br>${[doses[0].dose, doses[0].route].filter(Boolean).join(', ')}`,
      ...days.map(d => doses.filter(m => day(m) === d).sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime)).map((m, i) => html`${i > 0 && html`<br>`}${doseText(m, now)}`)),
    ]))}${infusionTable(infusions)}`,
    signatures: ['Doctor', 'Nurse in charge'],
  };
}
const infusionTable = list => table('Infusions', ['Drug', 'Mixture', 'Rate', 'Goal', 'Started', 'Stopped'], list.map(i => [html`<b>${i.drug}</b>`, i.concentration, known(i.rate) ? `${i.rate} ${i.rateUnit ?? ''}` : 'not recorded', i.target, fmtShort(i.recordedAt), i.stoppedAt ? fmtShort(i.stoppedAt) : 'running']));

// ─── Summary of the stay ─────────────────────────────────────────────────────

const scanTable = scans => table('Examinations', ['Date', 'Examination', 'Impression'], scans.filter(s => ['APPROVED', 'DELIVERED'].includes(s.status)).map(s => [fmtDate(s.approvedAt ?? s.createdDate), s.procedure, s.impression]));
// The name, the number and its unit stay on one line
const signLine = (signs, r) => r && signs.filter(s => known(r[s.key])).map(s => `${s.label} ${valueOf(s, r)}`.replace(/ /g, '\u00a0')).join(', ');

/** What happened so far, for the doctor of another department or another hospital. record: what the ward chart has loaded. */
export function stayPaper({ stay, allergies, record, signs, labs = [], scans = [] }) {
  const { rounds, requests, assessments, vitals, mar } = record, last = rounds[0], since = String(stay.admissionDate).slice(0, 10), here = o => String(o.createdDate) >= since;
  const medicines = [...new Set(mar.filter(m => time(m.scheduledTime) > Date.now() - DAY && m.status !== 'MISSED').map(m => [m.medicationName, m.dose, m.route].filter(Boolean).join(', ')))].sort();
  return {
    title: 'Summary of the stay', number: stay.admissionNumber, facts: [...about(stay, allergies), stay.dischargeDate && ['Left', fmtDateTime(stay.dischargeDate)], ['Length of stay', span(stay.admissionDate, stay.dischargeDate ?? new Date())]].filter(Boolean),
    body: html`${part('Reason for the admission', stay.admissionReason)}${part('Diagnosis', stay.finalDiagnosis)}
      ${table('Rounds', ['Date', 'Doctor', 'Assessment', 'Plan'], rounds.slice(0, 12).reverse().map(r => [fmtShort(r.roundAt), html`${r.doctor && doctorName(r.doctor)}<br>${nameIn(ROUNDS, r.roundType, 'Round')}`, r.assessment || r.clinicalFindings, r.plan]))}
      ${table('Operations', ['Asked for', 'Operation', 'State'], requests.map(o => [fmtDate(o.createdDate), o.proposedProcedure, words(o.status)]))}
      ${resultTables(labs.filter(here).map(asResult), stay.patient)}${scanTable(scans.filter(here))}
      ${part('Medicines of the last 24 hours', medicines.join('\n'))}${vitals[0] && part(`Vital signs, ${fmtShort(vitals[0].recordedAt)}`, signLine(signs, vitals[0]))}
      ${assessments[0] && part('Care', assessmentFacts(assessments[0]).filter(([, text]) => known(text) && text && text !== '—').map(([label, text]) => `${label}: ${text}`).join('\n'))}
      ${last && part('Plan', [last.plan, last.newOrders && `New orders: ${last.newOrders}`, last.dischargePlan && `Discharge: ${last.dischargePlan}`].filter(Boolean).join('\n'))}`,
    signatures: ['Doctor'], foot: 'Made from the record of the ward. It is not the discharge summary.',
  };
}

// ─── ICU ─────────────────────────────────────────────────────────────────────

const HOURLY = [['heartRate', 'Pulse'], ['pressure', 'BP'], ['map', 'MAP'], ['spo2', 'SpO₂'], ['respiratoryRate', 'Breaths'], ['temperature', 'Temp.'], ['cvp', 'CVP'], ['gcs', 'GCS'], ['rass', 'RASS'], ['painScore', 'Pain'], ['bloodSugar', 'Sugar'], ['intakeMl', 'In, mL'], ['urineMl', 'Urine, mL'], ['otherOutputMl', 'Drains, mL']];
export const ICU_SIGNS = [
  { key: 'heartRate', label: 'Heart rate', unit: '/min' }, { key: 'systolic', second: 'diastolic', label: 'Blood pressure', unit: 'mmHg' }, { key: 'map', label: 'Mean pressure', unit: 'mmHg' },
  { key: 'spo2', label: 'Oxygen', unit: '%' }, { key: 'respiratoryRate', label: 'Breaths', unit: '/min' }, { key: 'temperature', label: 'Temperature', unit: '°C' },
];
const machine = v => v && v.event !== 'STOP' && [SUPPORT[v.support], v.mode, known(v.fio2) && `FiO₂ ${v.fio2}%`, known(v.peep) && `PEEP ${v.peep}`, known(v.tidalVolume) && `tidal volume ${v.tidalVolume} mL`, known(v.rateSet) && `rate ${v.rateSet}`, v.airway].filter(Boolean).join(', ');
const gasTable = list => table('Blood gases', ['Time', '#pH', '#PaCO₂, mmHg', '#PaO₂, mmHg', '#HCO₃, mmol/L', '#Lactate, mmol/L', '#P/F', 'Reading'], list.map(g => [fmtShort(g.recordedAt), fixed(g.ph, 2), g.pco2, g.po2, g.hco3, g.lactate, g.pfRatio, g.interpretation]));
const lineTable = list => table('Lines and tubes', ['Kind', 'Place', 'In since', 'Out'], list.map(d => [words(d.type), [d.site, d.size].filter(Boolean).join(', '), fmtShort(d.insertedAt), d.removedAt ? fmtShort(d.removedAt) : 'in place']));
const icuFacts = ({ stay }, allergies) => [...about({ ...stay.admission, bed: stay.bed ?? stay.admission.bed, ward: stay.bed?.ward ?? stay.admission.ward, doctor: stay.intensivist ?? stay.admission.doctor }, allergies), ['In the ICU since', fmtDateTime(stay.admittedAt)], stay.endedAt && ['Left the ICU', fmtDateTime(stay.endedAt)], ['Treatment limit', stay.codeStatus && words(stay.codeStatus)]].filter(Boolean);

/** The last 24 hours of the ICU chart, hour by hour. */
export function icuDayPaper({ chart, allergies }) {
  const hours = recent(chart.flowsheet, DAY), from = hours.length ? time(hours[0].recordedAt) - DAY : Date.now() - DAY, inside = r => time(r.recordedAt) >= from, sum = key => hours.reduce((all, r) => all + (r[key] || 0), 0), out = sum('urineMl') + sum('otherOutputMl');
  const used = HOURLY.filter(([key]) => key === 'pressure' || hours.some(r => known(r[key])));
  return {
    title: '24-hour chart of the ICU', number: chart.stay.stayNumber, wide: true, facts: icuFacts(chart, allergies),
    body: html`${curves(ICU_SIGNS, hours)}${table(null, ['Time', ...used.map(([, label]) => `#${label}`), 'By'], [...hours].reverse().map(r => [fmtShort(r.recordedAt), ...used.map(([key]) => (key === 'pressure' ? (r.systolic ? `${r.systolic}/${r.diastolic ?? '—'}` : '') : key === 'temperature' ? degrees(r[key]) : r[key])), r.recordedBy]))}
      ${part('Fluids of these 24 hours', `In ${count(sum('intakeMl'))} mL, out ${count(out)} mL (urine ${count(sum('urineMl'))} mL), balance ${signed(sum('intakeMl') - out)} mL`)}
      ${table('Breathing support', ['Time', 'Setting', 'By'], [...chart.ventilation.filter(inside), ...(chart.ventilation.some(inside) ? [] : chart.ventilation.slice(0, 1))].map(v => [fmtShort(v.recordedAt), machine(v) || 'Stopped', v.recordedBy]))}
      ${infusionTable(chart.infusions.filter(i => !i.stoppedAt || time(i.stoppedAt) >= from))}${gasTable(chart.abg.filter(inside))}${lineTable(chart.devices.filter(d => !d.removedAt))}`,
    signatures: ['Nurse in charge', 'Doctor'],
  };
}

/** The stay in the ICU on a page or two. */
export function icuPaper({ chart, allergies, labs = [], scans = [] }) {
  const { stay, rounds, scores, counselling, summary } = chart, patient = stay.admission.patient, last = rounds[0], since = String(stay.admission.admissionDate).slice(0, 10), here = o => String(o.createdDate) >= since;
  const score = type => scores.filter(s => s.type === type).map(s => `${s.total} (${fmtDay(s.recordedAt)})`).slice(0, 5).reverse().join(', '), now = chart.flowsheet[0];
  return {
    title: 'ICU summary', number: stay.stayNumber, facts: icuFacts(chart, allergies),
    body: html`${part('Why the patient needs the ICU', stay.reason)}${part('Diagnosis', stay.diagnosis)}
      ${table('Rounds', ['Date', 'Doctor', 'Last 24 hours', 'Plan and goals'], rounds.slice(0, 12).reverse().map(r => [fmtShort(r.recordedAt), r.doctor ? doctorName(r.doctor) : r.recordedBy, r.events, html`${r.plan}${r.goals && html`${r.plan && html`<br>`}Goals: ${r.goals}`}`]))}
      ${part('Breathing support', [machine(chart.ventilation[0]) || 'None now', summary.ventilatorDays > 0 && `${plural(summary.ventilatorDays, 'day')} on a ventilator`].filter(Boolean).join('. '))}
      ${part('Scores', [['SOFA', score('SOFA')], ['APACHE II', score('APACHE_II')], ['GCS', score('GCS')]].filter(([, text]) => text).map(([name, text]) => `${name}: ${text}`).join('\n') || null)}
      ${infusionTable(chart.infusions)}${lineTable(chart.devices)}${gasTable(chart.abg.slice(0, 4))}${resultTables(labs.filter(here).map(asResult), patient)}${scanTable(scans.filter(here))}
      ${now && part(`Vital signs, ${fmtShort(now.recordedAt)}`, signLine(ICU_SIGNS, now))}
      ${table('Talks with the family', ['Date', 'With', 'What was said', 'Decision'], counselling.slice(0, 6).reverse().map(c => [fmtShort(c.recordedAt), [c.familyMember, c.relation && `(${c.relation.toLowerCase()})`].filter(Boolean).join(' '), c.discussion, c.decision]))}
      ${stay.endedAt ? html`${part('Summary at the end', stay.transferSummary)}${part('Instructions for the next team', stay.transferInstructions)}` : last && part('Plan', [last.plan, last.goals && `Goals: ${last.goals}`].filter(Boolean).join('\n'))}`,
    signatures: [stay.intensivist ? doctorName(stay.intensivist) : 'Doctor of the ICU'], foot: stay.endedAt ? undefined : 'Made from the ICU chart while the patient is still in the ICU.',
  };
}
