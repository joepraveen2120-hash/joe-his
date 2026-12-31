// What the clinical record needs to read results, group medicines and print a summary.
import { html, printDocument } from '../../components/module/print';
import { resultTables } from '../../components/module/resultPaper';
import { ageSex, doctorName, fmtDate, fmtDateTime, isoDate, mrnOf, personName } from '../../components/module/format';
import { activeAllergies, allergiesOf } from '../../components/module/vitals';
import { withUnits } from '../../components/module/results';
import { directionText, directionsOf } from '../../components/module/rx';
import { COMPONENT, REACTION } from '../bloodbank/bloodData';
import { OUTCOME } from '../emergency/erData';

export const EVENT = {
  OPD: { label: 'OPD', tone: 'blue' }, ADMISSION: { label: 'Admission', tone: 'purple' }, ROUND: { label: 'Ward round', tone: 'gray' }, LAB: { label: 'Laboratory', tone: 'green' }, RADIOLOGY: { label: 'Radiology', tone: 'green' },
  EMERGENCY: { label: 'Emergency', tone: 'red' }, SURGERY: { label: 'Surgery', tone: 'red' }, BLOOD: { label: 'Transfusion', tone: 'red' }, ICU: { label: 'ICU', tone: 'red' }, REFERRAL: { label: 'Specialist opinion', tone: 'orange' }, DISCHARGE: { label: 'Discharge', tone: 'purple' },
};
export const REFERRAL = { REQUESTED: { label: 'Waiting', tone: 'orange' }, ACCEPTED: { label: 'Accepted', tone: 'blue' }, RESPONDED: { label: 'Answered', tone: 'green' }, DECLINED: { label: 'Declined', tone: 'red' }, CANCELLED: { label: 'Withdrawn', tone: 'gray' } };
export const PRIORITY = {
  ROUTINE: { label: 'Routine', tone: 'gray', when: 'within two days', within: 'A routine request is answered within two days.' }, URGENT: { label: 'Urgent', tone: 'orange', when: 'today', within: 'An urgent request is answered on the same day.' },
  EMERGENCY: { label: 'Emergency', tone: 'red', when: 'within the hour', within: 'An emergency is seen within the hour.' },
};
export const isWaiting = r => r.status === 'REQUESTED' || r.status === 'ACCEPTED';
const HOURS = { EMERGENCY: 1, URGENT: 12, ROUTINE: 48 };
export const isOverdue = r => isWaiting(r) && Date.now() - new Date(r.requestedAt) > HOURS[r.priority] * 3600000;
export const SEVERITY = { MILD: { label: 'Mild', tone: 'gray' }, MODERATE: { label: 'Moderate', tone: 'orange' }, SEVERE: { label: 'Severe', tone: 'red' } };
export const ALLERGY_TYPE = { DRUG: 'Medicine', FOOD: 'Food', ENVIRONMENT: 'Environment', OTHER: 'Other' };

export const activeProblems = d => d.problems.filter(p => p.status === 'ACTIVE');

/** Medicines the patient takes now: the ward's when in the hospital, otherwise the latest list from OPD or discharge. */
export function currentMedicines(d) {
  if (d.currentAdmission) return d.medications.filter(m => m.source === 'WARD' && m.current);
  const home = d.medications.filter(m => m.source !== 'WARD');
  return home.length ? home.filter(m => m.date === home[0].date) : [];
}
/** "twice daily, for 5 days": a prescription keeps "how often | how long", the ward the way it is given. */
export const howTo = m => (m.source === 'WARD' ? m.directions : directionText(directionsOf(m)));
export const medicineText = m => (m.text ? m.text.split('\n').map(x => x.trim()).filter(Boolean) : [[m.name, m.strength && !String(m.name).includes(m.strength) && m.strength, howTo(m)].filter(Boolean).join(', ')]);

/** Where a list of medicines for home comes from. */
export const FROM = { OPD: ['OPD prescription', 'the OPD visit', 'Prescribed'], EMERGENCY: ['Emergency', 'the emergency visit', 'Prescribed in the emergency'], DISCHARGE: ['At discharge', 'the discharge', 'Discharge'], WARD: ['Ward'] };
export const SOURCE = { IPD: 'Ward', EMERGENCY: 'Emergency' };

/** "BP 128/80, pulse 82, oxygen 98%": one reading in a line. */
export const vitalsText = v => [v.systolic && `BP ${v.systolic}/${v.diastolic ?? '—'}`, v.pulse && `pulse ${v.pulse}`, v.spo2 && `oxygen ${v.spo2}%`, v.temperature && `${v.temperature} °C`, v.respiratoryRate && `${v.respiratoryRate} breaths`, v.bloodSugar && `sugar ${v.bloodSugar}`, v.weight && `${v.weight} kg`].filter(Boolean).join(', ');

/** What another specialist needs to know, as a first draft for the request. */
export function summaryText(d, tests) {
  const p = d.patient, stay = d.currentAdmission, visit = d.consultations[0], signs = d.vitals[d.vitals.length - 1], allergies = allergiesOf(d), problems = activeProblems(d).map(x => x.problem), medicines = currentMedicines(d).flatMap(medicineText);
  const results = tests.filter(t => t.latest?.flags.length).slice(0, 6).map(t => `${t.name} ${withUnits(t.latest)}`);
  return [
    `${ageSex(p)}${stay ? `, admitted on ${fmtDate(stay.admissionDate)}: ${stay.admissionReason}` : visit ? `, seen on ${fmtDate(visit.consultedAt)}: ${visit.diagnosisDescription || visit.subjective || ''}` : ''}`,
    problems.length && `Known: ${problems.join(', ')}`, `Allergies: ${allergies.join(', ') || 'none on record'}`, signs && `Latest vital signs (${fmtDateTime(signs.at)}): ${vitalsText(signs)}`, results.length && `Results: ${results.join('; ')}`, medicines.length && `Medicines: ${medicines.slice(0, 10).join('; ')}`,
  ].filter(Boolean).join('\n');
}

/** Every specialty that has treated the patient, with its last doctor. */
export function specialties(timeline) {
  const seen = new Map();
  timeline.forEach(e => { if (e.department && !['LAB', 'RADIOLOGY', 'BLOOD'].includes(e.type)) { const s = seen.get(e.department) ?? { name: e.department, last: e.at, by: e.by, count: 0 }; s.count++; seen.set(e.department, s); } });
  return [...seen.values()];
}

/** Two-page summary for the patient or another hospital. */
export function printRecord(d) {
  const p = d.patient, medicines = currentMedicines(d).flatMap(medicineText);
  const list = (title, rows) => html`<h2>${title}</h2>${rows.length ? html`<table><tbody>${rows}</tbody></table>` : html`<p>None recorded</p>`}`;
  printDocument({
    title: 'Clinical record summary', number: `MRN ${mrnOf(p)}`,
    facts: [['Patient', `${p.title ? `${p.title} ` : ''}${personName(p)}`], ['Age and sex', ageSex(p)], ['Blood group', p.bloodGroup], ['Phone', p.phone], ['Date', fmtDate(isoDate())], ['In hospital', d.currentAdmission && `${d.currentAdmission.admissionNumber}, ${doctorName(d.currentAdmission.doctor)}`]],
    body: html`
      ${list('Allergies', activeAllergies(d).map(a => html`<tr><td width="180"><b>${a.allergen}</b></td><td>${a.reaction}</td><td width="90">${a.severity && SEVERITY[a.severity]?.label}</td></tr>`))}
      ${list('Current problems', activeProblems(d).map(x => html`<tr><td width="70">${x.icd10Code}</td><td>${x.problem}</td><td width="150">${x.specialty}</td><td class="t">${x.onsetDate && `since ${fmtDate(x.onsetDate)}`}</td></tr>`))}
      ${list(d.currentAdmission ? 'Medicines in the ward' : 'Medicines', medicines.map((x, i) => html`<tr><td width="30">${i + 1}</td><td>${x}</td></tr>`))}
      ${list('Admissions', d.admissions.map(a => html`<tr><td width="170">${fmtDate(a.admissionDate)} to ${a.dischargeDate ? fmtDate(a.dischargeDate) : 'now'}</td><td>${a.finalDiagnosis || a.admissionReason}</td><td width="150">${a.department?.name}</td></tr>`))}
      ${d.emergencies.length > 0 && list('Emergency visits', d.emergencies.map(v => html`<tr><td width="170">${fmtDate(v.arrivedAt)}</td><td>${v.diagnosis || v.complaint}</td><td width="150">${v.outcome && OUTCOME[v.outcome]?.label}</td></tr>`))}
      ${list('Operations', d.surgeries.map(s => html`<tr><td width="110">${s.startTime && fmtDate(s.startTime)}</td><td>${s.procedureName}</td><td width="150">${s.primarySurgeon}</td></tr>`))}
      ${d.transfusions.length > 0 && list('Transfusions', d.transfusions.map(m => html`<tr><td width="110">${fmtDate(m.startedAt)}</td><td>${COMPONENT[m.component]}, ${m.bloodGroup}</td><td width="250">${m.reaction ? `Reaction: ${REACTION[m.reaction]?.[0] ?? m.reaction}` : 'No reaction'}</td></tr>`))}
      ${d.labs.some(l => l.result) ? resultTables(d.labs, p, fmtDate) : list('Latest results', [])}
      ${list('Imaging', d.radiology.filter(r => r.impression).slice(0, 10).map(r => html`<tr><td width="110">${fmtDate(r.approvedAt ?? r.createdDate)}</td><td width="170">${r.procedure}</td><td>${r.impression}</td></tr>`))}
      ${list('Specialist opinions', d.referrals.filter(r => r.status === 'RESPONDED').map(r => html`<tr><td width="110">${fmtDate(r.respondedAt)}</td><td width="150">${r.toDepartment?.name}</td><td>${r.opinion}</td></tr>`))}`,
    foot: 'Made from the clinical record.',
  });
}
