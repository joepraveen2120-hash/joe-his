// Stages of a medical record file, code types and audit points, and what the department prints.
import { html, printDocument } from '../../components/module/print';
import { ageSex, daysBetween, doctorName, fmtDate, fmtDateTime, personName } from '../../components/module/format';
import { TYPE } from '../discharge/dischargeData';

export const STAGE = {
  AWAITED: { label: 'Waiting for the file', tone: 'orange' }, RECEIVED: { label: 'To code', tone: 'blue' }, CODED: { label: 'To audit', tone: 'purple' },
  AUDITED: { label: 'To archive', tone: 'orange' }, ARCHIVED: { label: 'Archived', tone: 'green' },
};
export const KIND = { PRIMARY: 'Primary diagnosis', SECONDARY: 'Other diagnosis', COMPLICATION: 'Complication', PROCEDURE: 'Procedure', CAUSE_OF_DEATH: 'Cause of death' };
export const DOCUMENT = { PRESENT: { label: 'Present', tone: 'green' }, MISSING: { label: 'Missing', tone: 'red' }, NOT_APPLICABLE: { label: 'Not needed', tone: 'gray' } };

export const AUDIT_POINTS = [
  ['identity', 'Name and MRN are on every page'], ['signed', 'Every entry has a date, a time and a signature'], ['legible', 'The handwriting can be read'], ['corrections', 'Corrections are crossed out once and signed'],
  ['allergies', 'Allergies are noted'], ['consents', 'Consents are signed and witnessed'], ['medicines', 'Every medicine dose is recorded'], ['summary', 'Summary, notes and codes agree'],
];
/** Share of the points that were met, out of those that apply. */
export const auditScore = values => {
  const answers = AUDIT_POINTS.map(([key]) => values[key]), counted = answers.filter(a => a === 'YES' || a === 'NO');
  return answers.some(a => !a) || !counted.length ? null : Math.round((counted.filter(a => a === 'YES').length / counted.length) * 100);
};

// The paper file should reach the department in 2 days and be archived in 10.
const DUE_DAYS = { AWAITED: 2, RECEIVED: 10, CODED: 10, AUDITED: 10 };
export const isLate = file => file.status !== 'ARCHIVED' && daysBetween(file.admission.dischargeDate) > DUE_DAYS[file.status];
export const daysOverdue = movement => (movement && !movement.returnedAt ? Math.max(0, daysBetween(movement.dueBack)) : 0);
export const place = f => (f.rack ? [`Rack ${f.rack}`, `shelf ${f.shelf}`, f.box && `box ${f.box}`].filter(Boolean).join(', ') : null);
export const dischargeType = a => TYPE[a.dischargeType || 'REGULAR'] ?? { label: a.dischargeType, tone: 'gray' };

const facts = f => {
  const a = f.admission;
  return [['Patient', personName(a.patient)], ['MRN', a.patient.mrn], ['Age and sex', ageSex(a.patient)], ['Admission', a.admissionNumber], ['Admitted', fmtDate(a.admissionDate)], ['Discharged', fmtDate(a.dischargeDate)], ['Doctor', doctorName(a.doctor)], ['Department', a.department?.name], ['Discharge', dischargeType(a).label]];
};

/** Cover page of the paper file, with its contents and codes. */
export function printCover({ file: f, documents, codes }) {
  printDocument({
    title: 'Medical record file', number: f.fileNumber, facts: [...facts(f), ['Pages', f.pageCount], ['Place', place(f)], ['Keep until', f.retainUntil && fmtDate(f.retainUntil)]],
    body: html`${f.medicoLegal && html`<p style="margin-top:12px;font-weight:700">MEDICO-LEGAL CASE: only the officer in charge may release this file</p>`}
      <h2>Codes</h2>${codes.length ? html`<table><tbody>${codes.map(c => html`<tr><td width="150">${KIND[c.kind] ?? c.kind}</td><td width="70">${c.code}</td><td>${c.description}</td></tr>`)}</tbody></table>` : html`<p>Not coded yet</p>`}
      <h2>Contents</h2><table><thead><tr><th>Document</th><th>Status</th><th>Remarks</th></tr></thead><tbody>${documents.map(d => html`<tr><td>${d.document}</td><td>${DOCUMENT[d.status]?.label}</td><td>${d.remarks}</td></tr>`)}</tbody></table>`,
  });
}

/** Slip that asks a doctor or a department to complete the file. */
export function printMissing({ file: f, documents }) {
  const missing = documents.filter(d => d.status === 'MISSING');
  printDocument({
    title: 'Incomplete record', number: f.fileNumber, facts: facts(f),
    body: html`<p style="margin-top:14px">These documents are missing or incomplete in the file of this patient. Please complete them in the medical records department within 7 days.</p>
      <table><thead><tr><th>Document</th><th>To be completed by</th><th>Remarks</th><th width="120">Signature</th></tr></thead><tbody>${missing.map(d => html`<tr><td>${d.document}</td><td>${d.responsible}</td><td>${d.remarks}</td><td style="height:34px"></td></tr>`)}</tbody></table>`,
    signatures: ['Medical records officer', 'Received by'],
  });
}

export function printIssue(f, m) {
  printDocument({
    title: 'File issue slip', number: f.fileNumber, facts: [...facts(f), ['Issued', fmtDateTime(m.issuedAt)], ['Issued by', m.issuedBy], ['Due back', fmtDate(m.dueBack)]],
    body: html`<p style="margin-top:14px;font-size:13px">Issued to <strong>${m.issuedTo}</strong>${m.department && `, ${m.department}`}, for ${String(m.purpose).replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}. The file stays the property of the hospital and must not be copied or taken outside.</p>`,
    signatures: ['Issued by', 'Received by'],
  });
}
