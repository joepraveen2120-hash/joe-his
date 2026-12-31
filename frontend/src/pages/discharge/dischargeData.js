// Discharge types, steps and departments, and the printed summary and gate pass.
import { html, printDocument } from '../../components/module/print';
import { ageSex, doctorName, fmtDate, fmtDateTime, personName, span, words } from '../../components/module/format';

export const TYPE = {
  REGULAR: { label: 'Regular', tone: 'green' }, AGAINST_MEDICAL_ADVICE: { label: 'Against medical advice', tone: 'orange' }, TRANSFERRED: { label: 'To another hospital', tone: 'purple' },
  EXPIRED: { label: 'Death', tone: 'gray' }, ABSCONDED: { label: 'Absconded', tone: 'red' },
};
export const TYPE_OPTIONS = Object.entries(TYPE).map(([value, { label }]) => ({ value, label }));
export const goesHome = type => ['REGULAR', 'AGAINST_MEDICAL_ADVICE'].includes(type);

export const DEPARTMENT = {
  NURSING: { label: 'Nursing', about: 'Doses recorded, lines removed', path: '/nursing', perm: 'NURSING_VIEW' },
  PHARMACY: { label: 'Pharmacy', about: 'All dispensed, the rest returned', path: '/pharmacy', perm: 'PHARMACY_VIEW' },
  LAB: { label: 'Laboratory', about: 'All reports released', path: '/lab', perm: 'LAB_VIEW' },
  RADIOLOGY: { label: 'Radiology', about: 'All reports approved, films handed over', path: '/radiology', perm: 'RADIOLOGY_VIEW' },
  OT: { label: 'Operation Theatre', about: 'No operation is still planned', path: '/ot', perm: 'OT_VIEW' },
  DIETARY: { label: 'Dietary', about: 'Diet advice for home' },
  INSURANCE: { label: 'Insurance', about: 'Final approval of the insurer', path: '/insurance', perm: 'INSURANCE_VIEW' },
  BILLING: { label: 'Billing', about: 'Bill finalized, dues paid or refunded', path: '/billing', perm: 'BILLING_VIEW' },
};
/** The section of the chart where each step is done. */
export const STEP_SECTION = { ORDER: 'overview', SUMMARY: 'summary', DETAILS: 'details', CLEARANCE: 'clearances', COUNSELLING: 'counselling', GATE_PASS: 'leave', EXIT: 'leave', BED: 'leave' };

/** What happens next, in words. */
export function nextStep({ case: c, steps, pendingDepartments }) {
  if (c.status === 'CANCELLED') return { label: 'Cancelled', tone: 'gray' };
  const next = steps.find(s => !s.done);
  if (!next) return { label: 'Finished', tone: 'green' };
  const waiting = (pendingDepartments || []).map(d => DEPARTMENT[d]?.label ?? d);
  return {
    SUMMARY: { label: c.dischargeType === 'EXPIRED' ? 'Death summary needed' : 'Summary needed', tone: 'orange' },
    DETAILS: { label: c.dischargeType === 'EXPIRED' ? 'Record the death details' : 'Name the receiving hospital', tone: 'orange' },
    CLEARANCE: { label: waiting.length > 1 ? `${waiting.length} departments to clear` : `Waiting for ${waiting[0] ?? 'departments'}`, tone: 'blue' },
    COUNSELLING: { label: 'Explain medicines and care', tone: 'blue' }, GATE_PASS: { label: 'Issue the gate pass', tone: 'green' }, EXIT: { label: c.dischargeType === 'ABSCONDED' ? 'Close the stay' : 'Patient can leave', tone: 'green' }, BED: { label: 'Clean the bed', tone: 'orange' },
  }[next.key] ?? { label: next.label, tone: 'gray' };
}

export const CONDITIONS = ['STABLE', 'IMPROVED', 'UNCHANGED', 'DETERIORATED', 'EXPIRED'].map(value => ({ value, label: { STABLE: 'Stable', IMPROVED: 'Improved', UNCHANGED: 'Unchanged', DETERIORATED: 'Worse', EXPIRED: 'Died' }[value] }));

/** Fields of the summary, in the order they are written and printed. */
export const summaryFields = (type, planned) => [
  { name: 'finalDiagnosis', label: 'Final diagnosis', required: true, span: 2, maxLength: 1000 }, { name: 'icd10Code', label: 'ICD-10 code', maxLength: 20 }, { name: 'conditionAtDischarge', label: 'Condition', type: 'select', required: true, options: CONDITIONS.filter(o => (o.value === 'EXPIRED') === (type === 'EXPIRED')) },
  { name: 'chiefPresentingComplaints', label: 'Complaints at admission', type: 'textarea', rows: 2 }, { name: 'hospitalCourse', label: 'Course in the hospital', type: 'textarea', required: true, rows: 6 },
  { name: 'significantFindings', label: 'Important findings', type: 'textarea', rows: 5, span: 2 }, { name: 'proceduresPerformed', label: 'Procedures', type: 'textarea', rows: 5, span: 2 },
  ...(goesHome(type) ? [
    { name: 'medicationsOnDischarge', label: 'Medicines to take at home', type: 'textarea', required: true, rows: 5, span: 2, placeholder: 'One medicine on each line: name, dose, how often, how long' }, { name: 'returnToHospitalWarnings', label: 'When to come back at once', type: 'textarea', rows: 5, span: 2 },
    { name: 'dietaryAdvice', label: 'Diet', type: 'textarea', rows: 2, span: 2, hint: 'Needed for the dietary clearance' }, { name: 'activityRestrictions', label: 'Activity', type: 'textarea', rows: 2, span: 2 },
    { name: 'followUpInstructions', label: 'Follow-up', required: true, span: 3 }, { name: 'followUpDate', label: 'Follow-up date', type: 'date', min: planned },
  ] : type === 'TRANSFERRED' ? [{ name: 'medicationsOnDischarge', label: 'Medicines given now', type: 'textarea', rows: 4 }] : []),
  { name: 'additionalNotes', label: 'Other notes', type: 'textarea', rows: 2 },
];

const stayFacts = c => {
  const a = c.admission, p = a.patient, bed = a.bed ?? c.releasedBed;
  return [
    ['Patient', `${p.title ? `${p.title} ` : ''}${personName(p)}`], ['MRN', p.mrn], ['Age and sex', ageSex(p)], ['Admission', a.admissionNumber], ['Admitted', fmtDateTime(a.admissionDate)], ['Discharged', c.exitedAt ? fmtDateTime(c.exitedAt) : `${fmtDate(c.plannedAt ?? new Date())} (planned)`],
    ['Doctor', doctorName(a.doctor)], ['Department', a.department?.name], ['Ward and bed', [bed?.ward?.wardName ?? a.ward?.wardName, bed?.bedNumber].filter(Boolean).join(', ')],
  ];
};

/** Who signs: the doctor of the stay with the title, somebody else by name only. */
const signer = c => (c.summaryApprovedBy === personName(c.admission.doctor) ? doctorName(c.admission.doctor) : c.summaryApprovedBy);

/** c: the discharge, or what is known of a stay that ended without one: { admission, dischargeType, exitedAt, summaryApprovedAt }. s: the texts of the summary. */
export function summaryPaper(c, s) {
  const part = (title, text) => text && html`<h2>${title}</h2><p>${text}</p>`;
  const lines = String(s.medicationsOnDischarge || '').split('\n').map(x => x.trim()).filter(Boolean);
  return {
    title: c.dischargeType === 'EXPIRED' ? 'Death summary' : c.dischargeType === 'TRANSFERRED' ? 'Referral summary' : 'Discharge summary', number: c.admission.admissionNumber,
    facts: [...stayFacts(c), ['Type', TYPE[c.dischargeType]?.label], ['Condition', CONDITIONS.find(o => o.value === s.conditionAtDischarge)?.label], ['Stay', span(c.admission.admissionDate, c.exitedAt ?? new Date())]],
    body: html`${!c.summaryApprovedAt && html`<p style="margin-top:10px;font-weight:700">DRAFT, not approved by the doctor yet</p>`}
      ${part('Final diagnosis', `${s.finalDiagnosis ?? ''}${s.icd10Code ? ` (ICD-10 ${s.icd10Code})` : ''}`)}
      ${c.dischargeType === 'EXPIRED' && c.deathAt && part('Death', `${fmtDateTime(c.deathAt)}\nCause: ${c.causeOfDeath ?? ''}\nCertificate: ${c.deathCertificateNumber ?? ''}`)}
      ${c.referredTo && part('Referred to', `${c.referredTo}${c.transportMode ? `, by ${words(c.transportMode).toLowerCase()}` : ''}`)}
      ${part('Complaints at admission', s.chiefPresentingComplaints)}${part('Course in the hospital', s.hospitalCourse)}${part('Important findings', s.significantFindings)}${part('Procedures', s.proceduresPerformed)}
      ${lines.length > 0 && html`<h2>${goesHome(c.dischargeType) ? 'Medicines to take at home' : 'Medicines given now'}</h2><table><tbody>${lines.map((x, i) => html`<tr><td width="30">${i + 1}</td><td>${x}</td></tr>`)}</tbody></table>`}
      ${part('Diet', s.dietaryAdvice)}${part('Activity', s.activityRestrictions)}${part('Follow-up', [s.followUpInstructions, s.followUpDate && `On ${fmtDate(s.followUpDate)}`].filter(Boolean).join('\n'))}${part('Come back at once if there is', s.returnToHospitalWarnings)}${part('Other notes', s.additionalNotes)}`,
    signatures: [c.dischargeType === 'EXPIRED' ? 'Received by the family' : 'Patient or attendant', c.summaryApprovedBy ? signer(c) : 'Doctor'],
  };
}
export const printSummary = (c, s) => printDocument(summaryPaper(c, s));

export function printGatePass(c) {
  printDocument({
    title: 'Gate pass', number: c.gatePassNumber, facts: [...stayFacts(c), ['Issued', fmtDateTime(c.gatePassAt)], ['Issued by', c.gatePassBy]],
    body: html`<p style="margin-top:14px;font-size:13px">${c.dischargeType === 'EXPIRED' ? html`The body is handed over to <strong>${c.bodyHandedTo}</strong>${c.bodyHandedRelation && ` (${c.bodyHandedRelation})`}.` : html`The patient may leave the hospital with <strong>${c.escortName}</strong>.`} All departments have cleared the discharge.</p>`,
    signatures: ['Received by', 'Nurse in charge', 'Security'],
  });
}
