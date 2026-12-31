// States of a follow-up, why a patient has to be called, and what to ask in each specialty.
import { daysBetween, daysFromNow, isoDate, plural } from '../../components/module/format';

export const STATE = {
  OVERDUE: { label: 'Overdue', tone: 'red' }, TODAY: { label: 'Due today', tone: 'orange' }, UPCOMING: { label: 'Upcoming', tone: 'blue' }, BOOKED: { label: 'Booked', tone: 'green' }, VISITED: { label: 'Patient came', tone: 'purple' },
  MISSED: { label: 'Did not come', tone: 'red' }, COMPLETED: { label: 'Completed', tone: 'green' }, CLOSED: { label: 'Closed', tone: 'gray' },
};
export const SOURCE = { IPD: 'After discharge', OPD: 'After OPD visit', EMERGENCY: 'After emergency visit', MANUAL: 'Planned review' };
export const CHANNEL = { CALL: 'Phone call', WHATSAPP: 'WhatsApp', SMS: 'SMS', HOME_VISIT: 'Home visit' };
export const RESULT = { REACHED: { label: 'Reached', tone: 'green' }, NO_ANSWER: { label: 'No answer', tone: 'orange' }, CALL_BACK: { label: 'Call back later', tone: 'blue' }, WRONG_NUMBER: { label: 'Wrong number', tone: 'red' } };
export const CONDITION = { BETTER: { label: 'Better', tone: 'green' }, SAME: { label: 'Same', tone: 'orange' }, WORSE: { label: 'Worse', tone: 'red' } };
export const MEDICINES = { TAKING: 'Takes all medicines', PARTLY: 'Misses some doses', STOPPED: 'Stopped the medicines' };
export const choices = map => Object.entries(map).map(([value, x]) => ({ value, label: x.label ?? x }));

export const isOpen = state => state !== 'COMPLETED' && state !== 'CLOSED';
/** The last call found a problem that a doctor has not looked at yet. */
export const needsDoctor = ({ state, lastContact: last }) => isOpen(state) && state !== 'VISITED' && !!last && (last.escalated || last.condition === 'WORSE');

/** Why this patient should be called today, or null. */
export function callReason({ followUp: f, state, lastContact: last }) {
  if (!isOpen(state) || state === 'VISITED') return null;
  const today = isoDate(), silent = last ? daysBetween(last.contactedAt) : Infinity;
  if (last?.nextContactOn) return last.nextContactOn <= today ? { text: 'Agreed to call again', tone: 'blue', rank: 1 } : null;
  if (silent === 0) return null;
  if (f.source === 'EMERGENCY' && f.priority === 'HIGH' && !last && state !== 'BOOKED') return { text: 'Left against advice', tone: 'red', rank: 0 };
  if (state === 'MISSED') return silent > 1 ? { text: 'Missed the appointment', tone: 'red', rank: 0 } : null;
  if (state === 'OVERDUE') return silent > 1 ? { text: 'Review overdue', tone: 'red', rank: 2 } : null;
  if (state === 'BOOKED') return f.appointment.appointmentDate <= daysFromNow(1) && silent > 2 ? { text: 'Remind of the visit', tone: 'green', rank: 4 } : null;
  if (f.dueDate <= daysFromNow(1)) return { text: 'Not booked yet', tone: 'orange', rank: 2 };
  if (f.source === 'IPD' && !last && daysBetween(f.admission.dischargeDate) >= 1) return { text: 'First call after discharge', tone: 'blue', rank: 3 };
  return null;
}

export const dueText = date => { const n = daysBetween(new Date(), date); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${plural(n, 'day')}` : `${plural(-n, 'day')} ago`; };

const SIGNS = [
  [/cardi|heart/i, ['Chest pain', 'Breathless when walking or lying flat', 'Swollen feet or sudden weight gain', 'Palpitations or fainting']],
  [/neuro/i, ['New weakness or numbness', 'Fits', 'Trouble speaking or swallowing', 'Severe headache or drowsiness']],
  [/ortho/i, ['Pain getting worse', 'Swollen, numb or blue fingers or toes', 'Discharge from the wound', 'Cannot move as advised']],
  [/obst|gyna|gyne/i, ['Heavy bleeding', 'Fever or bad-smelling discharge', 'Severe headache or blurred vision', 'Trouble with breastfeeding']],
  [/paed|pedia|neonat/i, ['Fever again', 'Not feeding or drinking well', 'Fast breathing', 'Very sleepy or irritable']],
  [/pulmo|respir|chest/i, ['More breathless', 'Fever or yellow phlegm', 'Trouble using the inhaler', 'Blood in the phlegm']],
  [/nephro|kidney/i, ['Passing less urine', 'Swelling of the face or feet', 'Breathless', 'Bleeding or redness at the dialysis access']],
  [/gastro|hepat|liver/i, ['Vomiting blood or black stools', 'Yellow eyes', 'Swollen abdomen', 'Confused or very drowsy']],
  [/endo|diabet/i, ['Sugar below 70 or above 300', 'Sweating, trembling or giddiness', 'Wound on the foot', 'Trouble with the insulin']],
  [/onco|cancer/i, ['Fever above 38 °C', 'Vomiting or cannot eat', 'Mouth ulcers', 'Bleeding']],
  [/^uro|urolog/i, ['Cannot pass urine', 'Blood or clots in the urine', 'Fever with chills', 'Catheter is blocked']],
  [/^ent\b|ear|otorhino/i, ['Bleeding from nose, ear or mouth', 'Trouble breathing or swallowing', 'Fever', 'Pain getting worse']],
  [/ophth|eye/i, ['Eye pain', 'Sudden loss of vision', 'Redness or discharge', 'Not using the eye drops']],
  [/derma|skin/i, ['Rash is spreading', 'Blisters or peeling skin', 'Fever', 'Swelling of face or lips']],
  [/surg/i, ['Redness or discharge of the wound', 'Fever', 'Vomiting or swollen abdomen', 'Pain getting worse']],
];
/** Warning signs to ask about, by specialty. */
export const warningSigns = department => SIGNS.find(([name]) => name.test(department || ''))?.[1] ?? ['Fever', 'Pain getting worse', 'Vomiting or cannot eat', 'Breathless'];
