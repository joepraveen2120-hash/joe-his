import { age, doctorName, options, toDate, words } from '../../components/module/format';
import { daysIn } from '../../components/module/beds';

export const inHouse = stay => ['ADMITTED', 'TRANSFERRED'].includes(stay?.status);
/** Newest first by one of its times. */
export const newest = (list, key) => [...(list || [])].sort((a, b) => String(b[key] ?? '').localeCompare(String(a[key] ?? '')) || (b.id ?? 0) - (a.id ?? 0));

export const DIETS = ['Normal', 'Soft', 'Liquid', 'Diabetic', 'Renal', { value: 'NPO', label: 'Nil by mouth (NPO)' }, 'Tube Feeding'];
export const dietWord = diet => (diet === 'NPO' ? 'Nil by mouth' : diet);
export const ROUTES = ['Oral', 'IV', 'IM', 'SC', 'SL', 'Topical', 'Inhalation', 'Rectal', 'Other'];
export const ROUNDS = { DAILY: 'Daily round', INITIAL: 'First round', CONSULTANT: 'Consultant round', DUTY: 'Duty doctor' };
export const NOTES = { DOCTOR: 'Doctor', NURSE: 'Nurse', SHIFT: 'Shift', PROCEDURE: 'Procedure', CONSULTATION: 'Consultation', DIETICIAN: 'Dietician', PHYSIOTHERAPY: 'Physiotherapy' };
export const ENDINGS = [{ value: 'REGULAR', label: 'Regular discharge' }, ...options(['TRANSFERRED', 'AGAINST_MEDICAL_ADVICE', 'ABSCONDED', 'EXPIRED'])];
export const OT_TONE = { PENDING: 'orange', SCHEDULED: 'blue', IN_PROGRESS: 'blue', COMPLETED: 'green', CANCELLED: 'gray' };

/** "CONSULTANT" or, in records from other places, any text */
export const nameIn = (list, code, none) => list[code] ?? (code ? words(code) : none);

/** Two scales are in use: 0 to 10, and the Morse scale, whose steps are 15 and more. */
export const fallRisk = score => (score === null || score === undefined || score === '' ? null : score > 10 ? { text: `${score}, Morse scale`, word: score >= 45 ? 'high' : score >= 25 ? 'medium' : 'low' } : { text: `${score} of 10`, word: score >= 7 ? 'high' : score >= 4 ? 'medium' : 'low' });

/** Which care a patient needs, from the last nursing assessment: [text, tone]. An isolation comes first: everybody has to know it before going in. */
export const careFlags = a => (!a ? [] : [
  a.isolationStatus && !/^no(ne)?$/i.test(a.isolationStatus) && [`${words(a.isolationStatus)} isolation`, 'alert'], a.dietType === 'NPO' && ['Nil by mouth', 'orange'],
  fallRisk(a.fallRiskScore)?.word === 'high' && ['High risk of falling', 'orange'], a.bradenScore > 0 && a.bradenScore <= 12 && ['High risk of bedsores', 'orange'],
].filter(Boolean));

/** What happened during the stay, newest first. */
export function events({ stay, rounds, notes, vitals, assessments, receptions, requests }) {
  const one = (at, action, details, performedBy) => at && { id: `${action}${at}`, performedAt: at, action, details, performedBy };
  const short = (text, most = 160) => (text?.length > most ? `${text.slice(0, most)}…` : text);
  return [
    one(stay.dischargeDate, stay.dischargeType === 'EXPIRED' ? 'Died' : 'Left the hospital', stay.finalDiagnosis), one(stay.admissionDate, 'Admitted', stay.admissionReason, doctorName(stay.doctor)),
    ...rounds.map(r => one(r.roundAt, nameIn(ROUNDS, r.roundType, 'Doctor’s round'), short(r.assessment || r.plan), r.doctor && doctorName(r.doctor))),
    ...notes.map(n => one(n.noteAt, `Note: ${nameIn(NOTES, n.noteType, 'progress').toLowerCase()}`, short(n.assessment || n.subjective || n.plan), n.enteredBy)),
    ...vitals.slice(0, 3).map(v => one(v.recordedAt, 'Vital signs', v.remarks, v.recordedBy)),
    ...assessments.map(a => one(a.assessedAt, 'Nursing assessment', words(a.patientCondition), a.nurseName)), ...receptions.map(r => one(r.receivedDateTime, 'Received in the ward', r.sourceLocation && `From: ${r.sourceLocation}`, r.receivedBy)),
    ...requests.map(o => one(o.createdDate, 'Operation asked for', o.proposedProcedure, o.requestingDoctor)),
  ].filter(Boolean).sort((a, b) => b.performedAt.localeCompare(a.performedAt)).slice(0, 7);
}

const ML = { ml: 1, l: 1000, oz: 29.5735 };
export const litres = f => (f.volume || 0) * (ML[(f.unit || 'mL').toLowerCase()] ?? 1);
/** Intake, output and balance in mL since that time. ins and outs: how many entries there are. Without one nobody measured anything, and a page must not say 0 mL. */
export const fluids = (list, since = 0) => {
  const some = type => (list || []).filter(f => f.ioType === type && toDate(f.recordedDateTime).getTime() >= since), sum = part => Math.round(part.reduce((all, f) => all + litres(f), 0));
  const ins = some('INTAKE'), outs = some('OUTPUT'), intake = sum(ins), output = sum(outs);
  return { intake, output, balance: intake - output, ins: ins.length, outs: outs.length };
};

// ── Questions for the AI service. They never carry the name of the patient. ──

export const or = v => (v === null || v === undefined || v === '' ? 'not recorded' : v);
const yes = v => (v ? 'yes' : 'no');
const given = list => [...new Set(list.map(m => [m.medicationName, m.dose, m.route].filter(Boolean).join(' ')))];

const about = stay => `PATIENT: ${age(stay.patient?.dateOfBirth) ?? 'age unknown'}, ${stay.patient?.gender?.toLowerCase() ?? 'sex unknown'}, blood group ${stay.patient?.bloodGroup || 'unknown'}
ADMISSION: day ${daysIn(stay) + 1}, reason: ${or(stay.admissionReason)}, type: ${or(stay.admissionType)}, ward: ${or(stay.ward?.wardName)}`;
const signs = v => `LATEST VITAL SIGNS:
- Temperature: ${or(v?.temperature)} °C | Pulse: ${or(v?.pulseRate)}/min | BP: ${or(v?.bloodPressure)} mmHg | SpO2: ${or(v?.spo2)}% | Breaths: ${or(v?.respirationRate)}/min | Pain: ${or(v?.painScore)}/10 | Blood sugar: ${or(v?.bloodSugar)} mg/dL | Weight: ${or(v?.weight)} kg`;
export const answer = fields => `Respond ONLY with this JSON object. Plain text in every value, no markdown and nothing outside the JSON.\n{\n${Object.entries(fields).map(([key, what]) => `  "${key}": "${what}"`).join(',\n')}\n}`;

export const roundQuestion = ({ stay, vitals, assessments, mar, rounds }) => {
  const n = assessments[0], last = rounds[0], of = status => given(mar.filter(m => m.status === status)).slice(0, 8).join(', ') || 'none';
  return `You are an experienced hospital physician writing a round note for an inpatient. Write a concise, clinically precise note from this data.

${about(stay)}

${signs(vitals[0])}

NURSING ASSESSMENT:
- Condition: ${or(n?.patientCondition)} | Diet: ${or(n?.dietType)} | Mobility: ${or(n?.mobilityStatus)} | Fall risk: ${or(n?.fallRiskScore)} | Braden: ${or(n?.bradenScore)} | IV line: ${yes(n?.ivLinePresent)} | Catheter: ${yes(n?.catheterPresent)}
- Notes: ${or(n?.nursingNotes)}

MEDICINES: given: ${of('ADMINISTERED')}; missed: ${of('MISSED')}; due: ${of('DUE')}

LAST ROUND: ${last ? `assessment: ${or(last.assessment)}; plan: ${or(last.plan)}` : 'none yet'}

${answer({
    chiefComplaint: '2-3 sentences on the complaints and the condition now', clinicalFindings: 'What the vital signs and nursing findings mean', assessment: 'Clinical assessment', plan: 'Specific plan for today',
    medicationChanges: 'Medicines added, stopped or changed today, or None', newOrders: 'New tests, consults or procedures, or None', dischargePlan: 'Expected discharge and its conditions, or Not yet planned',
  })}`;
};

export const noteQuestion = ({ stay, vitals, rounds }) => {
  const last = rounds[0];
  return `You are a hospital physician writing a SOAP progress note for an inpatient. Be clinical, precise and concise.

${about(stay)}

${signs(vitals[0])}

LAST ROUND:
- Complaint: ${or(last?.chiefComplaint)}
- Findings: ${or(last?.clinicalFindings)}
- Assessment: ${or(last?.assessment)}
- Plan: ${or(last?.plan)}

${answer({
    subjective: 'Complaints now and any change since admission', objective: 'Vital signs with concerning values and trends', assessment: `Overall status on day ${daysIn(stay) + 1}`, plan: 'Monitoring, medicines to continue, tests needed, goals',
  })}`;
};

export const summaryQuestion = ({ stay, vitals, assessments, mar, rounds }) => {
  const n = assessments[0], course = rounds.slice(0, 10).reverse().map(r => `- ${String(r.roundAt).slice(0, 10)}, ${nameIn(ROUNDS, r.roundType, 'round')}: findings: ${or(r.clinicalFindings)}; assessment: ${or(r.assessment)}; plan: ${or(r.plan)}`);
  return `You are a hospital physician writing the discharge summary of a patient who goes home today. Write a complete, clinically accurate and concise summary from this data.

${about(stay)}

ROUNDS, oldest first:
${course.join('\n') || 'none recorded'}

MEDICINES GIVEN DURING THE STAY: ${given(mar.filter(m => m.status === 'ADMINISTERED')).slice(0, 15).join(', ') || 'none documented'}

${signs(vitals[0])}

NURSING: condition: ${or(n?.patientCondition)}; notes: ${or(n?.nursingNotes)}

${answer({
    chiefPresentingComplaints: 'Why the patient was admitted: symptoms, duration, severity', hospitalCourse: 'What happened during the stay: tests, treatment, response, complications', finalDiagnosis: 'Main and other diagnoses',
    significantFindings: 'Laboratory, imaging or examination findings that mattered', proceduresPerformed: 'Procedures and operations, or None', medicationsOnDischarge: 'Medicines to take at home with dose, frequency and duration',
    followUpInstructions: 'When to come back, to whom, what to watch', dietaryAdvice: 'Diet', activityRestrictions: 'Activity, rest and work', returnToHospitalWarnings: 'Signs that need an emergency return',
  })}`;
};
