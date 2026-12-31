// The steps of an insurance case, lists for its forms, and the printed request and claim letter.
import { html, printDocument } from '../../components/module/print';
import { ageSex, doctorName, fmtDate, fmtDateTime, moneyExact, moneyInWords, personName, plural, words } from '../../components/module/format';

/** group says whose turn it is: desk (we have to act), insurer (we wait), covered (approved, treatment goes on), done. */
export const STEP = {
  VERIFY_POLICY:     { label: 'Verify the policy',          tone: 'orange', group: 'desk',    section: 'policy',     open: 'Verify policy' },
  NOT_ELIGIBLE:      { label: 'Not covered',                tone: 'red',    group: 'desk',    section: 'policy',     open: 'Decide' },
  SEND_PREAUTH:      { label: 'Ask for approval',           tone: 'orange', group: 'desk',    section: 'preauth',    open: 'Send request' },
  WAITING_INSURER:   { label: 'Waiting for the insurer',    tone: 'blue',   group: 'insurer', section: 'preauth',    open: 'Record decision' },
  ANSWER_QUERY:      { label: 'Answer the insurer',         tone: 'red',    group: 'desk',    section: 'queries',    open: 'Answer query' },
  PREAUTH_REJECTED:  { label: 'Approval refused',           tone: 'red',    group: 'desk',    section: 'preauth',    open: 'Decide' },
  APPROVED:          { label: 'Approved, treatment goes on', tone: 'green', group: 'covered', section: 'overview',   open: 'Open case' },
  SEND_FINAL:        { label: 'Ask for final approval',     tone: 'orange', group: 'desk',    section: 'preauth',    open: 'Send request' },
  SUBMIT_CLAIM:      { label: 'Submit the claim',           tone: 'orange', group: 'desk',    section: 'claim',      open: 'Prepare claim' },
  CLAIM_SUBMITTED:   { label: 'Claim with the insurer',     tone: 'blue',   group: 'insurer', section: 'claim',      open: 'Record decision' },
  CLAIM_APPROVED:    { label: 'Payment expected',           tone: 'blue',   group: 'insurer', section: 'settlement', open: 'Record payment' },
  CLAIM_REJECTED:    { label: 'Claim rejected',             tone: 'red',    group: 'desk',    section: 'claim',      open: 'Appeal or close' },
  SETTLED:           { label: 'Settled',                    tone: 'green',  group: 'done',    section: 'settlement', open: 'Open case' },
  CLOSED:            { label: 'Closed without payment',     tone: 'gray',   group: 'done',    section: 'settlement', open: 'Open case' },
  CANCELLED:         { label: 'Cancelled, patient pays',    tone: 'gray',   group: 'done',    section: 'overview',   open: 'Open case' },
};
export const CLAIM_STEPS = ['SUBMIT_CLAIM', 'CLAIM_SUBMITTED', 'CLAIM_APPROVED', 'CLAIM_REJECTED', 'SETTLED', 'CLOSED'];

export const TYPE = { INITIAL: 'First approval', ENHANCEMENT: 'Enhancement', FINAL: 'Final approval' };
export const REQUEST = { SUBMITTED: { label: 'With the insurer', tone: 'blue' }, QUERY: { label: 'Query open', tone: 'red' }, APPROVED: { label: 'Approved', tone: 'green' }, REJECTED: { label: 'Refused', tone: 'red' }, CANCELLED: { label: 'Cancelled', tone: 'gray' } };
const RELATIONS = ['Self', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Father-in-law', 'Mother-in-law', 'Employee', 'Other'];
const TPAS = ['MedLink TPA', 'CareBridge TPA', 'HealthFirst TPA'];
export const DISALLOWED = [{ value: 'WRITE_OFF', label: 'Hospital writes it off' }, { value: 'RECOVER_FROM_PATIENT', label: 'Patient pays it' }];

/** What the insurer still owes on a claim. */
export const outstanding = c => ({ CLAIM_SUBMITTED: Number(c.claimAmount || 0), CLAIM_APPROVED: Number(c.claimApprovedAmount || 0) })[c.status] || 0;

/** What the patient's file already says about the policy. */
export const onFile = a => a && ({
  payerId: a.patient.insurancePayer?.payerType !== 'CASH' ? a.patient.insurancePayer?.id : '', policyNumber: a.patient.insurancePolicyNumber, memberId: a.patient.insuranceMemberId, policyValidTo: a.patient.insuranceValidityDate,
  policyHolder: personName(a.patient), relationToPatient: 'Self',
});

/** Fields of the policy; also used to correct them later. plans: the plans of the chosen insurer. */
export const policyFields = (payers, plans) => [
  { name: 'payerId', label: 'Insurer or corporate payer', type: 'select', numeric: true, required: true, options: payers.filter(p => p.payerType !== 'CASH').map(p => ({ value: p.id, label: p.payerName })) },
  { name: 'planId', label: 'Plan', type: 'select', numeric: true, options: plans.map(p => ({ value: p.id, label: p.planName })), placeholder: plans.length ? 'Select…' : 'No plans for this insurer' }, { name: 'tpaName', label: 'TPA', maxLength: 100, suggestions: TPAS },
  { name: 'policyNumber', label: 'Policy or employee number', maxLength: 50 }, { name: 'memberId', label: 'Member ID', maxLength: 50 }, { name: 'policyValidTo', label: 'Valid until', type: 'date' },
  { name: 'policyHolder', label: 'Policy holder', maxLength: 100 }, { name: 'relationToPatient', label: 'Relation to the patient', type: 'select', options: RELATIONS }, { name: 'sumInsured', label: 'Sum insured', type: 'number', min: 0, unit: '₹' },
  { name: 'availableBalance', label: 'Balance left on the policy', type: 'number', min: 0, unit: '₹', max: v => v.sumInsured || undefined, hint: 'Empty means the full sum insured' }, { name: 'copayPercent', label: 'Co-pay', type: 'number', min: 0, max: 100, unit: '%' }, { name: 'roomRentLimit', label: 'Room rent limit per day', type: 'number', min: 0, unit: '₹' },
  { name: 'remarks', label: 'Remarks', span: 'all', maxLength: 255 },
];
/** Choosing a plan fills in its limits; another insurer has other plans. */
export const planChange = plans => (v, name) => {
  if (name === 'payerId') return { planId: '' };
  const plan = name === 'planId' && plans.find(p => String(p.id) === v.planId);
  return plan ? { sumInsured: String(plan.ipdLimit ?? plan.annualLimit ?? v.sumInsured), copayPercent: plan.copayPercent !== null ? String(plan.copayPercent) : v.copayPercent } : null;
};

const caseFacts = c => {
  const a = c.admission, p = a.patient;
  return [
    ['Patient', `${p.title ? `${p.title} ` : ''}${personName(p)}`], ['MRN', p.mrn], ['Age and sex', ageSex(p)],
    ['Insurer', c.payer?.payerName], ['TPA', c.tpaName], ['Policy', c.policyNumber],
    ['Member ID', c.memberId], ['Policy holder', c.policyHolder && `${c.policyHolder}${c.relationToPatient ? ` (${words(c.relationToPatient)})` : ''}`], ['Case', c.caseNumber],
    ['Admission', a.admissionNumber], ['Admitted', fmtDateTime(a.admissionDate)], a.dischargeDate && ['Discharged', fmtDateTime(a.dischargeDate)],
  ];
};

export function printRequest(c, r) {
  const a = c.admission;
  printDocument({
    title: 'Pre-authorization request', number: r.requestNumber, facts: caseFacts(c),
    body: html`<h2>Treatment</h2><table><tbody>
        <tr><td width="180">Request</td><td>${TYPE[r.type]}</td></tr><tr><td>Diagnosis</td><td>${r.diagnosis} ${r.icd10Code && `(ICD-10 ${r.icd10Code})`}</td></tr>
        <tr><td>Reason for admission</td><td>${a.admissionReason}</td></tr><tr><td>Treatment plan</td><td>${r.treatmentPlan}</td></tr>
        <tr><td>Treating doctor</td><td>${r.treatingDoctor || doctorName(a.doctor)}, ${a.department?.name}</td></tr><tr><td>Room</td><td>${a.ward?.wardName} ${a.bed?.bedNumber}</td></tr>
        ${r.expectedStayDays && html`<tr><td>Expected stay</td><td>${plural(r.expectedStayDays, 'day')}</td></tr>`}</tbody></table>
      <table class="totals" style="margin-left:0;width:100%"><tbody><tr class="big"><td>Amount requested</td><td class="n">${moneyExact(r.requestedAmount)}</td></tr></tbody></table><p>${moneyInWords(r.requestedAmount)}</p>
      ${r.status === 'APPROVED' && html`<h2>Decision of the insurer</h2><p>Approved ${moneyExact(r.approvedAmount)}, reference ${r.approvalReference}, on ${fmtDate(r.decidedAt)}.</p>`}`,
    signatures: ['Patient or attendant', 'Treating doctor', 'Insurance desk'],
  });
}

export function printClaim({ case: c, bill, documents }) {
  const enclosed = documents.filter(d => d.stage === 'CLAIM' && d.received);
  printDocument({
    title: 'Insurance claim', number: c.claimNumber || c.caseNumber, facts: caseFacts(c),
    body: html`<h2>Claim</h2><table><tbody>
        <tr><td>Hospital bill ${bill?.billNumber}</td><td class="n">${moneyExact(bill?.netAmount)}</td></tr>
        <tr><td>Patient’s share</td><td class="n">${moneyExact(bill?.patientPayable)}</td></tr></tbody></table>
      <table class="totals" style="margin-left:0;width:100%"><tbody><tr class="big"><td>Amount claimed</td><td class="n">${moneyExact(c.claimAmount ?? bill?.insuranceAmount)}</td></tr></tbody></table><p>${moneyInWords(c.claimAmount ?? bill?.insuranceAmount)}</p>
      <h2>Documents enclosed</h2>${enclosed.length ? html`<table><tbody>${enclosed.map((d, i) => html`<tr><td width="30">${i + 1}</td><td>${d.name}</td></tr>`)}</tbody></table>` : html`<p>None yet.</p>`}`,
    signatures: ['Insurance desk', 'Authorised signatory'],
  });
}
