// Words, choices and small calculations of the blood bank.
import { fmtDate, matches, mrnOf, personName, plural, span, toDate } from '../../components/module/format';

export const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
export const COMPONENT = { RED_CELLS: 'Red cells', PLASMA: 'Plasma', PLATELETS: 'Platelets', CRYO: 'Cryoprecipitate', WHOLE_BLOOD: 'Whole blood' };
export const COMPONENT_ABOUT = { RED_CELLS: 'Blood loss, low haemoglobin', PLASMA: 'Clotting factors are missing', PLATELETS: 'Too few platelets, bleeding', CRYO: 'Fibrinogen is low', WHOLE_BLOOD: 'Heavy bleeding' };
/** Needs a cross-match and must not get warm. */
export const hasCells = c => c === 'RED_CELLS' || c === 'WHOLE_BLOOD';
/** "2 units of red cells" */
export const amount = r => `${plural(r.units, 'unit')} of ${COMPONENT[r.component].toLowerCase()}`;

export const URGENCY = { EMERGENCY: ['At once', 'red', 'Life is in danger'], URGENT: ['Urgent', 'orange', 'Within the next hours'], ROUTINE: ['Planned', 'gray', 'For a certain time'] };
export const STEP = {
  SAMPLE: ['No sample yet', 'orange'], GROUP: ['Group to be tested', 'orange'], MATCH: ['Cross-match to do', 'orange'], READY: ['Ready', 'green'], ISSUED: ['In the ward', 'purple'], RUNNING: ['Transfusion runs', 'blue'],
  DONE: ['Finished', 'gray'], CANCELLED: ['Cancelled', 'gray'],
};
export const MATCH = { RESERVED: ['Kept in the bank', 'green'], REFUSED: ['Does not fit', 'gray'], FREED: ['Not kept any more', 'gray'], ISSUED: ['In the ward', 'purple'], RUNNING: ['Runs now', 'blue'], GIVEN: ['Given', 'green'], RETURNED: ['Came back', 'gray'] };
export const CROSSMATCH = { COMPATIBLE: ['Fits', 'green'], INCOMPATIBLE: ['Does not fit', 'red'], NOT_NEEDED: ['Not needed', 'gray'], NOT_DONE: ['Not done yet', 'orange'] };
export const UNIT = { QUARANTINE: ['Quarantine', 'orange'], AVAILABLE: ['Free', 'green'], RESERVED: ['Kept for a patient', 'blue'], ISSUED: ['In the ward', 'purple'], TRANSFUSED: ['Given', 'gray'], DISCARDED: ['Thrown away', 'gray'] };
/** The three parts of the questions for a donor */
export const QUESTIONS = { LATELY: 'In the last days and weeks', MONTHS: 'In the last months and years', EVER: 'At any time' };
export const DONATION = { CHECKED: ['May give blood', 'blue'], REFUSED: ['No blood taken', 'gray'], TAKEN: ['Tests are open', 'orange'], TESTED: ['Waits for the release', 'orange'], RELEASED: ['Released', 'green'], REJECTED: ['Thrown away', 'red'] };
export const KIND = { VOLUNTARY: 'Voluntary', REPLACEMENT: 'For a patient' };
export const DONOR = { READY: ['Can give now', 'green'], WAITS: ['Has to wait', 'gray'], DEFERRED: ['Sent away for now', 'orange'], EXCLUDED: ['Must not give', 'red'] };
export const REACTION = {
  FEVER: ['Fever or chills', 'Without another sign'], ALLERGY: ['Allergy', 'Rash, itching, swelling'], HAEMOLYSIS: ['Haemolysis', 'Pain in back or chest, dark urine'], OVERLOAD: ['Too much volume', 'Short of breath, high pressure'],
  LUNG: ['Lung injury', 'Short of breath, low oxygen'], BACTERIA: ['Bacteria in the bag', 'High fever, shock'], OTHER: ['Something else', 'Describe it below'],
};
export const TESTS = { hiv: 'HIV', hepatitisB: 'Hepatitis B', hepatitisC: 'Hepatitis C', syphilis: 'Syphilis', malaria: 'Malaria' };
export const RESULT = [{ value: 'NEGATIVE', label: 'Negative' }, { value: 'POSITIVE', label: 'Positive' }];
export const REASONS = ['Bleeding', 'Blood loss in an operation', 'Haemoglobin below 7 g/dL', 'Haemoglobin below 8 g/dL with heart disease', 'Reserve for an operation', 'Platelets below 10,000', 'Platelets below 50,000 with bleeding', 'Clotting disorder with bleeding', 'Dengue with bleeding', 'Thalassaemia', 'Chemotherapy', 'Bleeding after a birth'];
export const SPECIAL = ['Without white cells', 'Irradiated', 'Washed', 'CMV negative', 'Fresh, less than 7 days old'];
export const pairs = words => Object.entries(words).map(([value, text]) => ({ value, label: Array.isArray(text) ? text[0] : text }));

/** Where the patient is: what was written in the request, for example the theatre, and the bed. */
export function placeOf(r) {
  const bed = r.admission?.bed && r.admission.status !== 'DISCHARGED' && r.admission.bed.bedNumber;
  return (r.place ? `${r.place}${bed ? ` (${bed})` : ''}` : bed && [bed, r.admission.ward?.wardName].filter(Boolean).join(', ')) || '—';
}
export const fits = (search, r) => matches(search, personName(r.patient), r.patient.mrn, r.requestNumber, r.bloodGroup, COMPONENT[r.component], r.indication, placeOf(r));
export const isOpen = r => r.status === 'OPEN';
const time = v => toDate(v).getTime();
const HOUR = 3600000;

/** The way of a request, for the row of steps. d: the whole request as the server gives it. */
export function stepsOf(d) {
  const r = d.request, cells = hasCells(r.component), out = d.matches.filter(m => ['ISSUED', 'RUNNING', 'GIVEN'].includes(m.status)).length, over = !isOpen(r);
  return [
    { key: 'sample', label: 'Sample', done: !!r.sampleReceivedAt }, { key: 'group', label: 'Blood group', done: !!r.groupedAt }, { key: 'match', label: cells ? 'Cross-match' : 'Unit kept', done: d.missing === 0 },
    { key: 'issue', label: 'Handed out', done: out >= r.units || (over && out > 0) }, { key: 'give', label: 'Transfusion', done: d.given >= r.units || (over && d.given > 0) },
  ];
}

/** What the blood bank has for a patient, in a few words, for the theatre. list: the requests of the patient; nothing without them */
export function bankState(list) {
  const open = list?.filter(x => isOpen(x.request));
  if (!open) return null;
  if (!open.length) return { text: 'No blood was asked for', ready: false, tone: 'gray' };
  const here = x => x.ready + x.inWard + x.given >= x.request.units, ready = open.every(here);
  return { ready, tone: ready ? 'green' : 'orange', text: open.map(x => `${amount(x.request)} ${here(x) ? (x.ready ? 'ready' : 'handed out') : `asked for, ${x.ready + x.inWard + x.given} ready`}`).join('; ') };
}

/** When the next look at the patient is due: a quarter of an hour after the start, then every hour. A bag has to be empty after four hours. */
export function runOf(match, readings, now) {
  const since = time(match.startedAt), after = (readings || []).filter(x => time(x.recordedAt) > since + 60000), last = after.at(-1);
  const due = last ? time(last.recordedAt) + HOUR : since + HOUR / 4;
  return { due, late: now > due, minutes: Math.round((now - since) / 60000), tooLong: now - since > 4 * HOUR, first: !last };
}

/** "3 days left" or "since yesterday": how long a unit is good. row: a line of the stock */
export function endOf(unit, now = Date.now()) {
  const left = time(unit.expiresAt) - now;
  return left <= 0 ? `Ended ${fmtDate(unit.expiresAt)}` : left < 48 * HOUR ? `${span(new Date(0), new Date(left))} left` : `${Math.floor(left / (24 * HOUR))} days left`;
}
export const daysOld = unit => Math.max(0, Math.floor((Date.now() - time(unit.collectedAt)) / (24 * HOUR)));
export const donorName = d => [d.firstName, d.lastName].filter(Boolean).join(' ');
export const patientLine = p => `${personName(p)}, MRN ${mrnOf(p)}`;
/** Everything of a request that was handed out and came to the patient. */
export const givenOf = d => d.matches.filter(m => ['RUNNING', 'GIVEN'].includes(m.status));
