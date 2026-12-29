// What the clinical record needs to read results, group medicines and print a summary.
import { html, printDocument } from '../../components/module/print';
import { ageSex, doctorName, fmtDate, fmtDateTime, isoDate, personName } from '../../components/module/format';

export const EVENT = {
  OPD: { label: 'OPD', tone: 'blue' }, ADMISSION: { label: 'Admission', tone: 'purple' }, ROUND: { label: 'Ward round', tone: 'gray' }, LAB: { label: 'Laboratory', tone: 'green' }, RADIOLOGY: { label: 'Radiology', tone: 'green' },
  SURGERY: { label: 'Surgery', tone: 'red' }, ICU: { label: 'ICU', tone: 'red' }, REFERRAL: { label: 'Specialist opinion', tone: 'orange' }, DISCHARGE: { label: 'Discharge', tone: 'purple' },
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

// ── Laboratory results ──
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

const SHORT = { platelets: 'plt', platelet: 'plt', plateletcount: 'plt', hgb: 'hb', haemoglobin: 'hb', hemoglobin: 'hb', sodium: 'na', potassium: 'k', sgot: 'ast', sgpt: 'alt', tlc: 'wbc', triglycerides: 'tg' };
const short = name => { const key = name.toLowerCase().replace(/[^a-z0-9]/g, ''); return SHORT[key] ?? key; };
const side = ({ value, low, high }) => (high !== undefined && value > high ? 'high' : low !== undefined && value < low ? 'low' : null);
const number = text => Number(text.replace(/,/g, ''));

/** The numbers in a result with their limits. A single value has no name; a result in words gives an empty list. */
export function valuesOf(lab, patient) {
  const text = String(lab.result ?? '').trim();
  const one = text.match(/^(?:[a-z ]+[,:]\s*)?(\d+(?:,\d{2,3})*(?:\.\d+)?)(?:\s*%|\s+\S+\/\S+)?$/i);
  if (one) { const v = { name: null, value: number(one[1]), ...limitsOf(rangeFor(lab.referenceRange, patient)) }; return [{ ...v, side: side(v) }]; }
  const parts = text.split(/[,;|\n]+/).map(x => x.trim()).filter(Boolean).map(x => x.match(/^([a-z][\w ./()-]*?)\s*[:=]?\s+(\d+(?:\.\d+)?)(?:\s*%|\s+\S+\/\S+)?$/i));
  if (!parts.length || !parts.every(Boolean)) return [];
  const ranges = String(lab.referenceRange || '').split('|').map(x => x.trim().match(/^([a-z][\w./()-]*(?: [a-z][\w./()-]*)*?)(?::\s*|\s+)((?:M:?\s*)?[<>≤≥]?\s*\d.*)$/i)).filter(Boolean);
  return parts.map(([, name, value]) => { const range = ranges.find(r => short(r[1]) === short(name)); const v = { name, value: Number(value), ...limitsOf(range && rangeFor(range[2], patient)) }; return { ...v, side: side(v) }; });
}

/** What stands out in a result: High, Low, "LDL high", Abnormal or Critical. */
export function labFlags(lab, patient) {
  if (lab.result === null || lab.result === undefined) return [];
  const flags = valuesOf(lab, patient).filter(v => v.side).map(v => ({ label: v.name ? `${v.name} ${v.side}` : v.side === 'high' ? 'High' : 'Low', tone: 'orange' }));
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
      return { part, points, low: points[0].low, high: points[0].high };
    }).filter(x => x.points.length > 1);
    return { name, category: all[0].testCategory, done, latest: done[0], waiting: all.filter(l => !['RELEASED', 'REJECTED', 'CANCELLED'].includes(l.status)).length, series };
  });
}

export const activeAllergies = d => d.allergies.filter(a => a.status === 'ACTIVE');
/** What nurses wrote about allergies beyond the list: "Penicillin (Skin rash)" is covered when Penicillin is on it, "Penicillin, sulfa" is not. */
export function notesLeft(d) {
  const known = d.allergies.flatMap(a => [a.allergen, a.reaction]).filter(Boolean).map(x => x.toLowerCase());
  return d.allergyNotes.filter(note => /[a-z]/.test(known.reduce((text, x) => text.split(x).join(' '), note.toLowerCase()).replace(/\b(and|with|severe|moderate|mild|allergy|to|allergic|reaction)\b/g, '')));
}
export const activeProblems = d => d.problems.filter(p => p.status === 'ACTIVE');

/** Medicines the patient takes now: the ward's when in the hospital, otherwise the latest list from OPD or discharge. */
export function currentMedicines(d) {
  if (d.currentAdmission) return d.medications.filter(m => m.source === 'WARD' && m.current);
  const home = d.medications.filter(m => m.source !== 'WARD');
  return home.length ? home.filter(m => m.date === home[0].date) : [];
}
export const medicineText = m => (m.text ? m.text.split('\n').map(x => x.trim()).filter(Boolean) : [[m.name, m.strength && !String(m.name).includes(m.strength) && m.strength, m.directions].filter(Boolean).join(', ')]);

/** "BP 128/80, pulse 82, oxygen 98%": one reading in a line. */
export const vitalsText = v => [v.systolic && `BP ${v.systolic}/${v.diastolic ?? '—'}`, v.pulse && `pulse ${v.pulse}`, v.spo2 && `oxygen ${v.spo2}%`, v.temperature && `${v.temperature} °C`, v.respiratoryRate && `${v.respiratoryRate} breaths`, v.bloodSugar && `sugar ${v.bloodSugar}`, v.weight && `${v.weight} kg`].filter(Boolean).join(', ');

/** What another specialist needs to know, as a first draft for the request. */
export function summaryText(d, tests) {
  const p = d.patient, stay = d.currentAdmission, visit = d.consultations[0], signs = d.vitals[d.vitals.length - 1], allergies = [...activeAllergies(d).map(a => a.allergen), ...notesLeft(d)], problems = activeProblems(d).map(x => x.problem), medicines = currentMedicines(d).flatMap(medicineText);
  const results = tests.filter(t => t.latest?.flags.length).slice(0, 6).map(t => `${t.name} ${t.latest.result} ${t.latest.unit ?? ''}`.trim());
  return [
    `${ageSex(p).replace(' · ', ' ')}${stay ? `, admitted on ${fmtDate(stay.admissionDate)}: ${stay.admissionReason}` : visit ? `, seen on ${fmtDate(visit.consultedAt)}: ${visit.diagnosisDescription || visit.subjective || ''}` : ''}`,
    problems.length && `Known: ${problems.join(', ')}`, `Allergies: ${allergies.join(', ') || 'none on record'}`, signs && `Latest vital signs (${fmtDateTime(signs.at)}): ${vitalsText(signs)}`, results.length && `Results: ${results.join('; ')}`, medicines.length && `Medicines: ${medicines.slice(0, 10).join('; ')}`,
  ].filter(Boolean).join('\n');
}

/** Every specialty that has treated the patient, with its last doctor. */
export function specialties(timeline) {
  const seen = new Map();
  timeline.forEach(e => { if (e.department && !['LAB', 'RADIOLOGY'].includes(e.type)) { const s = seen.get(e.department) ?? { name: e.department, last: e.at, by: e.by, count: 0 }; s.count++; seen.set(e.department, s); } });
  return [...seen.values()];
}

/** Two-page summary for the patient or another hospital. */
export function printRecord(d) {
  const p = d.patient, tests = byTest(d.labs, p).filter(t => t.latest).slice(0, 25), medicines = currentMedicines(d).flatMap(medicineText);
  const list = (title, rows) => html`<h2>${title}</h2>${rows.length ? html`<table><tbody>${rows}</tbody></table>` : html`<p>None recorded</p>`}`;
  printDocument({
    title: 'Clinical Record Summary', number: p.mrn,
    facts: [['Patient', `${p.title ? `${p.title} ` : ''}${personName(p)}`], ['Age / sex', ageSex(p)], ['Blood group', p.bloodGroup], ['Phone', p.phone], ['Date', fmtDate(isoDate())], ['In hospital', d.currentAdmission && `${d.currentAdmission.admissionNumber}, ${doctorName(d.currentAdmission.doctor)}`]],
    body: html`
      ${list('Allergies', activeAllergies(d).map(a => html`<tr><td width="180"><b>${a.allergen}</b></td><td>${a.reaction}</td><td width="90">${a.severity && SEVERITY[a.severity]?.label}</td></tr>`))}
      ${list('Current problems', activeProblems(d).map(x => html`<tr><td width="70">${x.icd10Code}</td><td>${x.problem}</td><td width="150">${x.specialty}</td><td width="100">${x.onsetDate && `since ${fmtDate(x.onsetDate)}`}</td></tr>`))}
      ${list(d.currentAdmission ? 'Medicines in the ward' : 'Medicines', medicines.map((x, i) => html`<tr><td width="30">${i + 1}</td><td>${x}</td></tr>`))}
      ${list('Admissions', d.admissions.map(a => html`<tr><td width="170">${fmtDate(a.admissionDate)} to ${a.dischargeDate ? fmtDate(a.dischargeDate) : 'now'}</td><td>${a.finalDiagnosis || a.admissionReason}</td><td width="150">${a.department?.name}</td></tr>`))}
      ${list('Operations', d.surgeries.map(s => html`<tr><td width="110">${s.startTime && fmtDate(s.startTime)}</td><td>${s.procedureName}</td><td width="150">${s.primarySurgeon}</td></tr>`))}
      ${list('Latest results', tests.map(t => html`<tr><td>${t.name}</td><td width="110">${t.latest.result} ${t.unit}</td><td width="110">${t.latest.referenceRange}</td><td width="110">${fmtDate(t.latest.reportedAt)}</td></tr>`))}
      ${list('Imaging', d.radiology.filter(r => r.impression).slice(0, 10).map(r => html`<tr><td width="110">${fmtDate(r.approvedAt ?? r.createdDate)}</td><td width="170">${r.procedure}</td><td>${r.impression}</td></tr>`))}
      ${list('Specialist opinions', d.referrals.filter(r => r.status === 'RESPONDED').map(r => html`<tr><td width="110">${fmtDate(r.respondedAt)}</td><td width="150">${r.toDepartment?.name}</td><td>${r.opinion}</td></tr>`))}`,
    foot: `Printed from the clinical record on ${fmtDateTime(new Date())}.`,
  });
}
