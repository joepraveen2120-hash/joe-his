import {
  Ambulance, Archive, BedDouble, CalendarClock, Droplet, FileText, FlaskConical, Gauge, HeartPulse, ListChecks, MessageCircleQuestion, Package, PackageX, PhoneCall, Pill, ScanLine, ScanSearch, Stethoscope,
} from 'lucide-react';
import { fmtDay, fmtSince, fmtWhen, inText, plural, span, words } from '../../components/module/format';
import { criticalValue } from '../../components/module/results';

/** "Asha Rao", "Asha Rao and Imran Khan", "Asha Rao, Imran Khan and 3 more" */
export const listed = names => (names.length <= 2 ? names.join(' and ') : `${names[0]}, ${names[1]} and ${names.length - 2} more`);
/** "General Ward – Male" as people write it in a sentence. */
export const wardName = name => String(name).replace(/\s+[–-]\s+/, ', ');
const place = (...parts) => parts.filter(Boolean).join(', ');
const department = code => (code === 'OT' ? 'Operation Theatre' : words(code));

/** The value that makes a result critical: "Potassium 6.1". A result in words is shown as it was written. */
function reading({ test, result, unit, range, at }) {
  const worst = criticalValue({ testName: test, result, unit, referenceRange: range, reportedAt: at });
  return worst ? `${worst.name} ${worst.value}` : `${test.replace(/^Serum /, '')}: ${result ? String(result).slice(0, 60) : 'critical result'}`;
}

/** What each kind of line says and where its button leads. x: the line from the server (HomeService), may: does the user have one of these rights. */
const KINDS = {
  LAB_CRITICAL: (x, may) => ({
    icon: FlaskConical, what: `${reading(x)}, nobody has confirmed it`, where: place(x.patient, x.bed ?? 'not in a bed', x.released ? `${span(x.at)} ago` : 'not released yet'),
    ...(x.stayId ? { act: 'Open chart', to: `/icu?id=${x.stayId}` } : may('LAB_VIEW') ? { act: 'Open result', to: `/lab?order=${x.orderId}` } : { act: 'Open chart', to: may('EMR_VIEW') && `/emr?id=${x.patientId}&section=labs` }),
  }),
  EMERGENCY_TRIAGE: x => ({ icon: Ambulance, what: `${plural(x.count, 'emergency patient')} ${x.count === 1 ? 'has' : 'have'} no triage yet`, where: `${x.patients[0]} since ${fmtSince(x.at)}`, act: 'Open triage', to: x.visitId ? `/emergency?id=${x.visitId}&section=triage` : '/emergency' }),
  EMERGENCY_DOCTOR: x => ({ icon: Ambulance, what: `${plural(x.count, 'emergency patient')} ${x.count === 1 ? 'waits' : 'wait'} too long for a doctor`, where: `${x.patients[0]} since ${fmtSince(x.at)}`, act: x.visitId ? 'Open visit' : 'Open list', to: x.visitId ? `/emergency?id=${x.visitId}` : '/emergency' }),
  EMERGENCY_BED: (x, may) => ({
    icon: BedDouble, what: `${plural(x.count, 'emergency patient')} ${x.count === 1 ? 'waits' : 'wait'} too long for a bed`, where: x.count === 1 ? `${x.patients[0]}, here since ${fmtSince(x.at)}` : listed(x.patients),
    ...(may('ADT_EDIT') ? { act: x.count === 1 ? 'Choose a bed' : 'Choose beds', to: '/adt?tab=pending' } : { act: x.visitId ? 'Open visit' : 'Open list', to: x.visitId ? `/emergency?id=${x.visitId}` : '/emergency' }),
  }),
  ICU_REQUEST: x => ({ icon: BedDouble, what: 'An ICU bed is requested', where: place(x.patient, x.from && `from ${x.from}`, x.at && fmtWhen(x.at)), act: 'Decide', to: `/icu?id=${x.stayId}` }),
  ICU_ALARM: x => ({ icon: HeartPulse, what: x.count === 1 ? x.alerts[0] : `${x.count} ICU patients are outside their alarm limits`, where: x.count === 1 ? place(x.patients[0], 'ICU') : listed(x.patients), ...chartOrIcu(x) }),
  ICU_VITALS: x => ({ icon: HeartPulse, what: x.count === 1 ? 'Vital signs are due' : `Vital signs are due for ${x.count} ICU patients`, where: place(listed(x.patients), x.at && `last entry ${fmtWhen(x.at)}`), ...chartOrIcu(x) }),
  MEDICINES: x => ({
    icon: Pill, what: `${plural(x.count, 'medicine')} ${x.count === 1 ? 'was' : 'were'} not given on time`, where: place(listed(x.wards.map(wardName)), x.wards.length === 1 && (x.patients.length === 1 ? x.patients[0] : plural(x.patients.length, 'patient')), `since ${fmtSince(x.at)}`),
    act: 'Open list', to: x.admissionId ? `/nursing?id=${x.admissionId}` : '/nursing',
  }),
  MY_CLINIC: x => ({ icon: Stethoscope, what: x.count === 1 ? `${x.patients[0]} is waiting for you` : `${x.count} patients are waiting for you`, where: x.count === 1 ? `Since ${fmtSince(x.at)}` : `${x.patients[0]} since ${fmtSince(x.at)}`, act: 'Open clinic', to: '/opd' }),
  TRIAGE: x => ({ icon: Stethoscope, what: `${plural(x.count, 'patient')} ${x.count === 1 ? 'waits' : 'wait'} for triage`, where: `${x.patients[0]} since ${fmtSince(x.at)}`, act: 'Open triage', to: '/triage' }),
  BEDS: x => ({ icon: BedDouble, what: `${plural(x.count, 'patient')} ${x.count === 1 ? 'needs' : 'need'} a bed`, where: listed(x.patients), act: x.count === 1 ? 'Choose a bed' : 'Choose beds', to: '/adt?tab=pending' }),
  SUMMARY: x => ({ icon: FileText, what: 'Discharge summary is missing', where: place(x.patient, x.bed, leaves(x.at)), act: 'Write it', to: `/discharge?id=${x.caseId}&section=summary` }),
  CLEARANCE: x => ({
    icon: ListChecks, what: x.departments.length === 1 ? `${department(x.departments[0])} has not cleared a discharge` : `${x.departments.length} departments have not cleared a discharge`, where: place(x.patient, x.bed, leaves(x.at)),
    act: 'Open', to: `/discharge?id=${x.caseId}&section=clearances`,
  }),
  INSURER_ASKS: x => ({ icon: MessageCircleQuestion, what: `${x.payer ?? 'The insurer'} asks for more`, where: place(x.patient, x.at && `answer by ${fmtDay(x.at)}`), hint: x.question, act: 'Answer', to: `/insurance?id=${x.caseId}&section=queries` }),
  DISPENSE: x => ({ icon: Pill, what: `${plural(x.count, 'prescription')} to dispense`, where: `${x.patients[0]} since ${fmtSince(x.at)}`, act: 'Open list', to: '/pharmacy' }),
  LAB_URGENT: x => ({ icon: FlaskConical, what: `${plural(x.count, 'urgent test')} ${x.count === 1 ? 'is' : 'are'} not finished`, where: `${x.patients[0]} since ${fmtSince(x.at)}`, act: 'Open list', to: '/lab' }),
  CONTROL_REJECTED: x => ({ icon: Gauge, what: x.count === 1 ? `The control of ${inText(x.values[0])} was rejected` : `${x.count} controls were rejected`, where: x.count === 1 ? 'Put the analyser right and measure the control again' : listed(x.values), act: 'Open control', to: `/lab/quality?id=${x.controlId}` }),
  CONTROL_DUE: x => ({ icon: Gauge, what: `${plural(x.count, 'control')} ${x.count === 1 ? 'is' : 'are'} not measured today`, where: listed(x.values), act: 'Open list', to: '/lab/quality' }),
  SCAN_CRITICAL: x => ({ icon: ScanLine, what: `${x.finding}, no doctor was told yet`, where: place(x.patient, 'critical finding on a scan', x.at && fmtWhen(x.at)), act: 'Open report', to: `/radiology?id=${x.scanId}&section=report` }),
  SCAN_URGENT: x => ({ icon: ScanLine, what: `${plural(x.count, 'urgent scan')} ${x.count === 1 ? 'has' : 'have'} no report`, where: `${x.patients[0]} since ${fmtSince(x.at)}`, act: 'Open list', to: '/radiology' }),
  SCAN_UNMATCHED: x => ({ icon: ScanSearch, what: `${plural(x.count, 'scan')} ${x.count === 1 ? 'belongs' : 'belong'} to no order`, where: 'Name or number on the images do not match', act: 'Assign', to: '/radiology?tab=conflicts' }),
  BLOOD_REQUESTS: x => ({ icon: Droplet, what: `${plural(x.count, 'request')} for blood ${x.count === 1 ? 'is' : 'are'} not answered yet`, where: place(listed(x.patients), x.at && `needed ${fmtWhen(x.at)}`), act: x.requestId ? 'Open request' : 'Open list', to: x.requestId ? `/blood-bank?id=${x.requestId}` : '/blood-bank' }),
  BLOOD_LOW: x => ({ icon: Droplet, what: `Too little blood of ${plural(x.count, 'group')}`, where: listed(x.values), act: 'Open stock', to: '/blood-bank?tab=stock' }),
  BLOOD_EXPIRY: x => ({ icon: CalendarClock, what: `${plural(x.count, 'blood unit')} ${x.count === 1 ? 'ends' : 'end'} soon or ${x.count === 1 ? 'has' : 'have'} ended`, where: x.at && `The first one ${fmtWhen(x.at)}`, act: 'Open stock', to: '/blood-bank?tab=stock' }),
  FOLLOW_UPS: x => ({ icon: PhoneCall, what: `${plural(x.count, 'follow-up call')} ${x.count === 1 ? 'is' : 'are'} due`, where: x.late ? `${x.late} should have been made before today` : 'Planned for today', act: 'Open list', to: '/followup' }),
  FILES: x => ({ icon: Archive, what: `${plural(x.count, 'file')} ${x.count === 1 ? 'was' : 'were'} not returned on time`, where: listed(x.holders), act: 'Open', to: x.fileId ? `/mrd?id=${x.fileId}&section=movement` : '/mrd' }),
  REORDER: x => ({ icon: Package, what: `${plural(x.count, 'item')} ${x.count === 1 ? 'is' : 'are'} running low`, where: listed(x.items), act: 'Order', to: '/inventory?tab=items&stock=low' }),
  EXPIRY: x => ({ icon: x.level === 'LATE' ? PackageX : CalendarClock, what: `${plural(x.count, 'batch', 'batches')} ${x.level === 'LATE' ? 'expired or expire soon' : `${x.count === 1 ? 'expires' : 'expire'} within 30 days`}`, where: listed(x.items), act: 'Open list', to: '/inventory?tab=batches&expiry=all' }),
};
const chartOrIcu = x => (x.stayId ? { act: 'Open chart', to: `/icu?id=${x.stayId}` } : { act: 'Open ICU', to: '/icu' });
const leaves = at => at && `should go home ${fmtWhen(at)}`;

const LEVELS = { CRITICAL: { tone: 'red', word: 'Critical.' }, LATE: { tone: 'orange', word: 'Late.' }, TODO: { tone: 'blue' } };

/** The lines the server sends as they are shown. A kind this page does not know is left out. */
export const attentionLines = (list, may) => list.filter(x => KINDS[x.kind]).map((x, i) => ({ key: `${x.kind}${x.orderId ?? x.stayId ?? x.caseId ?? i}`, ...LEVELS[x.level], ...KINDS[x.kind](x, may) }));
