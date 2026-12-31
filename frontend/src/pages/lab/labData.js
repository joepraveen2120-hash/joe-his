// Steps, waiting times and papers of the laboratory
import { ClipboardCheck, Microscope, Send, Syringe, TestTubes } from 'lucide-react';
import { age, ageSex, course, doctorName, fmtDateTime, personName, span, toDate, words } from '../../components/module/format';
import { html, table } from '../../components/module/print';
import { resultRows, withBefore } from '../../components/module/results';
import { normalText } from '../../components/module/scale';
import { callMinutes, minutesFor, minutesText, sampleName, substance, testOf } from '../../components/module/labtests';

/** What a page says about a result while a control of the same substance is rejected: the first such control of the order, or nothing. controls: the list of the quality control. */
export function stoppedControl(o, controls) {
  const measured = new Set((testOf(o.testName)?.parts ?? []).map(p => substance(p.name)));
  return controls?.find(c => (c.state === 'STOPPED' || c.state === 'REPEAT') && measured.has(substance(c.control.analyte)));
}

/** The way of a sample. A rejected one starts again: a new sample has to be taken. */
export const STEPS = [
  { key: 'collect', label: 'To collect', icon: Syringe, states: ['ORDERED', 'PENDING_PAYMENT', 'AUTHORIZED', 'COLLECTION_PENDING', 'REJECTED'] },
  { key: 'test', label: 'To test', icon: TestTubes, states: ['COLLECTED', 'LABELED', 'RECEIVED'] },
  { key: 'testing', label: 'Testing', icon: Microscope, states: ['PROCESSING', 'TESTING'] },
  { key: 'verify', label: 'To verify', icon: ClipboardCheck, states: ['RESULT_ENTERED'] },
  { key: 'release', label: 'To release', icon: Send, states: ['VERIFIED', 'VALIDATED', 'APPROVED'] },
];
const STATE = {
  REJECTED: ['New sample', 'red'], COLLECTED: ['Collected'], LABELED: ['Collected'], RECEIVED: ['Received'], PROCESSING: ['Testing', 'blue'], TESTING: ['Testing', 'blue'],
  RESULT_ENTERED: ['To verify', 'orange'], VERIFIED: ['To validate', 'orange'], VALIDATED: ['To approve', 'orange'], APPROVED: ['To release', 'green'], RELEASED: ['Released', 'green'],
};
export const stepOf = o => STEPS.find(s => s.states.includes(o.status))?.key ?? 'done';
export const stateOf = o => STATE[o.status] ?? ['To collect'];
/** What a doctor asks for and a nurse does. It has no sample and no result. */
export const isProcedure = o => o.testCategory === 'Procedures';
export const mustCall = o => !!o.isCritical && !o.criticalAcknowledgedAt;
export const isOpen = o => o.status !== 'RELEASED' || mustCall(o);
export const hasResult = o => !!String(o.result ?? '').trim();
export const labelNumber = o => o.barcode || o.specimenNumber || String(o.orderNumber).replace(/^LAB-/, 'SPEC-');

export const PRIORITY = { ROUTINE: ['Routine'], URGENT: ['Urgent', 'orange'], STAT: ['STAT', 'red'] };
/** The time limits in words. They are changed on the page "Test catalogue". */
export const limitsText = ({ STAT, URGENT, ROUTINE, call }) => `Counted from the order. STAT ${minutesText(STAT)}, urgent ${minutesText(URGENT)}, routine ${minutesText(ROUTINE)}. Some tests, like cultures, have their own limit. A critical result is told within ${minutesText(call)}.`;

/** { text: "12 min", limit: "1 h", share: 0.2, late }: how long an order waits, measured against its limit. */
export function waitOf(o, now) {
  const call = mustCall(o), from = (call && (o.resultEnteredAt ?? o.techVerifiedAt ?? o.releasedAt)) || o.createdDate;
  const limit = call ? callMinutes() : minutesFor(o), share = Math.max(0, now - toDate(from)) / 60000 / limit;
  const minutes = Math.max(0, Math.round((now - toDate(from)) / 60000)), text = minutes < 180 || minutes >= 48 * 60 ? span(from, new Date(Math.max(now, toDate(from)))) : `${Math.floor(minutes / 60)} h`;
  return { text, limit: minutesText(limit), share, late: share > 1 };
}
/** Critical results first, then what has used up most of its time. */
export const byUrgency = now => (a, b) => Number(mustCall(b)) - Number(mustCall(a)) || waitOf(b, now).share - waitOf(a, now).share;

// ── Results ──

const dated = o => ({ ...o, critical: o.isCritical, orderedAt: o.createdDate, reportedAt: o.resultEnteredAt ?? o.releasedAt });
/** The measured values with their limits, what was measured before, and a word for what is not normal. */
export const readings = (o, earlier) => withBefore(dated(o), (earlier || []).map(dated), o.patient);
/** "6.4 mEq/L" or "WBC 16.8, Hb 12.9": a result in one line. */
export const resultLine = o => (!hasResult(o) ? '' : [String(o.result).replace(/\s*\n\s*/g, ', '), /^[\d.]+$/.test(String(o.result).trim()) && o.unit].filter(Boolean).join(' '));

export function trailOf(o) {
  const by = name => name && name !== 'Lab Staff' && name, machine = testOf(o.testName)?.parts;
  return course([
    ['Ordered', o.doctor && doctorName(o.doctor), o.createdDate], ['Collected', by(o.collectedBy), o.collectionDate], ['Received in the laboratory', by(o.receivedBy), o.receivedAt],
    [o.rejectionReason ? `Rejected: ${o.rejectionReason}` : 'Rejected', by(o.receivedBy), o.rejectedAt, 'red'], [machine ? 'Put on the analyser' : 'Test started', !/^\w+ analy[sz]er$/i.test(o.analyzerUsed) && by(o.analyzerUsed), o.testStartedAt], ['Result entered', o.resultEnteredBy, o.resultEnteredAt], ['Verified', o.technician, o.techVerifiedAt],
    ['Validated', o.pathologist, o.medValidatedAt], ['Approved', o.approvedBy, o.approvedAt], ['Released', null, o.releasedAt], [`${o.criticalAcknowledgedBy || 'The ward'} was told`, o.criticalToldBy && `by ${o.criticalToldBy}`, o.criticalAcknowledgedAt],
  ]);
}

// ── Papers ──

export function reportPaper(o) {
  const values = resultRows(dated(o), o.patient), done = o.status === 'RELEASED' || o.status === 'APPROVED';
  return {
    title: 'Laboratory report', number: o.orderNumber,
    facts: [
      ['Patient', personName(o.patient)], ['MRN', o.patient?.mrn], ['Age and sex', ageSex(o.patient)], ['Asked for by', o.doctor && doctorName(o.doctor)], ['Sample', [sampleName(o.sampleType), o.collectionDate && fmtDateTime(o.collectionDate)].filter(Boolean).join(', ')],
      ['Reported', fmtDateTime(o.releasedAt ?? o.approvedAt ?? o.resultEnteredAt)],
    ],
    body: html`<h2>${[o.testName, o.testCategory].filter(Boolean).join(' · ')}</h2>
      ${values.length
        ? table(null, ['Test', '#Result', 'Unit', 'Normal', ''], values.map(v => [v.name, html`<b>${v.written}</b>`, v.unit, v.low === undefined && v.high === undefined ? '' : normalText(v.low, v.high), html`<b>${v.flag}</b>`]))
        : html`<p style="font-size:13px"><b>${o.result || 'No result yet'}</b> ${o.unit}</p>${o.referenceRange && html`<p>Expected: ${o.referenceRange}</p>`}`}
      ${o.isCritical && html`<p style="margin-top:10px"><b>Critical result.</b> ${o.criticalAcknowledgedAt && `${o.criticalAcknowledgedBy} was told on ${fmtDateTime(o.criticalAcknowledgedAt)}.`}</p>`}
      ${o.remarks && html`<h2>Comment</h2><p>${o.remarks}</p>`}`,
    signatures: [o.technician && `${o.technician}, laboratory`, o.approvedBy ?? o.pathologist ?? 'Doctor in charge'].filter(Boolean),
    foot: done ? 'Approved result.' : 'Not approved yet.',
  };
}

/** Questions to the AI service name neither the patient nor the hospital number. */
export const aiQuestion = (o, v) => `You are a clinical laboratory assistant. Interpret this laboratory result for the doctor who asked for it.

PATIENT: ${age(o.patient?.dateOfBirth) ?? 'age unknown'}, ${words(o.patient?.gender)}
TEST: ${o.testName} (${o.testCategory || 'Laboratory'}), priority ${o.priority || 'ROUTINE'}
RESULT: ${v.result} ${v.unit || ''}
NORMAL: ${v.referenceRange || 'not given'}
ASKED BECAUSE OF: ${o.clinicalNotes || 'not given'}

Respond ONLY with this JSON, no markdown and no text outside of it:
{
  "status": "NORMAL or ABNORMAL or CRITICAL",
  "interpretation": "One clear sentence on what the result shows",
  "unit": "Unit of the result, empty when there is none",
  "referenceRange": "Normal range for this patient, like 70-100",
  "remarks": "One or two short sentences for the comment on the report",
  "abnormalValues": ["Each value out of its range and what it means"],
  "clinicalSignificance": "What this means in two or three sentences",
  "possibleCauses": ["Cause 1", "Cause 2", "Cause 3"],
  "recommendations": ["Step 1", "Step 2", "Step 3"],
  "followUpTests": ["Test 1", "Test 2"],
  "patientAdvice": "One plain sentence for the patient"
}`;
