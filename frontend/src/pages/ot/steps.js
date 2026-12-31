// The steps of an operation in the order in which they happen: what is asked, what is known already, and what a record says.
// The chart shows all of them with the same part, Step.jsx. x carries what the steps know: { id, stay, patient, me, doctors, last(key), names }, and for a plan of the rooms { rooms, roomPart }.
import { Activity, BedDouble, Box, CalendarCheck, CalendarDays, ClipboardCheck, ClipboardList, FileSignature, FileText, HeartPulse, ListChecks, ReceiptText, Scissors, ShieldCheck, Syringe, Undo2, Wind } from 'lucide-react';
import { doctorName, fmtDate, fmtDay, fmtShort, fmtTime, fmtWhen, isoDate, isoMinute, money, options, personName, plural, span, toDate, words } from '../../components/module/format';
import { allergyOf, bmiOf, bmiWord, celsius, painWord, pressure } from '../../components/module/vitals';
import { answer, or } from '../ipd/stayData';
import { freeAt, inTheWay, wantedTime } from './roomTimes';

// ─── Words for the codes ─────────────────────────────────────────────────────

export const STATE = { PENDING: ['Not planned', 'orange'], SCHEDULED: ['Planned', 'blue'], IN_PROGRESS: ['In progress', 'blue'], COMPLETED: ['Done', 'green'], CANCELLED: ['Cancelled', 'gray'] };
export const PRIORITY = { ELECTIVE: ['Elective', null], URGENT: ['Urgent', 'orange'], EMERGENCY: ['Emergency', 'red'] };
const FIELD = { GENERAL: 'General surgery', ORTHO: 'Orthopaedics', NEURO: 'Neurosurgery', CARDIAC: 'Heart surgery', PEDIATRIC: 'Paediatric surgery', ENT: 'ENT', OPHTHALMOLOGY: 'Eye surgery', GYNAE: 'Gynaecology', UROLOGY: 'Urology' };
const SLEEP = { GENERAL: 'General', SPINAL: 'Spinal', EPIDURAL: 'Epidural', LOCAL: 'Local', REGIONAL: 'Regional block', COMBINED: 'Combined', SEDATION: 'Sedation' };
export const FIT = { FIT: ['Fit', 'green'], FIT_WITH_PRECAUTIONS: ['Fit with precautions', 'orange'], NOT_FIT: ['Not fit', 'red'] };
const ASA = { I: 'I, healthy', II: 'II, mild illness', III: 'III, severe illness', IV: 'IV, constant threat to life', V: 'V, not expected to survive without it', VI: 'VI, organ donor' };
const MALLAMPATI = { I: 'I, whole throat visible', II: 'II, uvula visible', III: 'III, only the soft palate', IV: 'IV, only the hard palate' };
const AIRWAY = { ETT: 'Tracheal tube', LMA: 'Laryngeal mask', MASK: 'Face mask', AWAKE_INTUBATION: 'Awake intubation', TRACHEOSTOMY: 'Tracheostomy' };
const POSITION = { SUPINE: 'On the back', PRONE: 'On the belly', LATERAL: 'On the side', LITHOTOMY: 'Lithotomy', TRENDELENBURG: 'Trendelenburg', REVERSE_TRENDELENBURG: 'Reverse Trendelenburg', SITTING: 'Sitting' };
export const AWAKE = { ALERT: 'Alert', VERBAL: 'Answers to voice', PAIN: 'Reacts to pain', UNRESPONSIVE: 'No reaction' };
export const BLEEDING = { NONE: 'None', MINIMAL: 'A little', MODERATE: 'Moderate', SEVERE: 'Heavy' };
export const READY = { FIT_FOR_WARD: ['May go to the ward', 'green'], FIT_FOR_ICU: ['Goes to the ICU', 'orange'], REQUIRES_VENTILATOR: ['Needs a ventilator', 'red'], NEEDS_MONITORING: ['Needs monitoring', 'orange'] };
const PAID = { PENDING: 'orange', PARTIAL: 'orange', PAID: 'green', WAIVED: 'gray' };
const say = (map, code) => (code ? [map[code] ?? words(code)].flat()[0] : null);
const from = map => Object.entries(map).map(([value, label]) => ({ value, label: [label].flat()[0] }));
const tag = (map, code, ok) => { const [text, tone] = [map[code] ?? words(code)].flat(); return code && !(ok ?? []).includes(code) ? [text, tone] : null; };
/** The text, unless it only says that there is nothing. */
export const something = text => allergyOf(text);

// ─── Kinds of fields ─────────────────────────────────────────────────────────

const text = (name, label, more) => ({ name, label, maxLength: 100, ...more });
const long = (name, label, more) => ({ name, label, type: 'textarea', rows: 2, ...more });
const pick = (name, label, map, more) => ({ name, label, type: 'select', options: Array.isArray(map) ? options(map) : from(map), ...more });
const tick = (name, label, more) => ({ name, label, type: 'checkbox', ...more });
const at = (name, label, more) => ({ name, label, type: 'datetime', ...more });
const heading = label => ({ type: 'heading', label });
const number = (name, label, unit, min, max, more) => ({ name, label, unit, type: 'number', min, max, step: 1, check: v => (Number.isInteger(Number(v)) ? null : 'Enter a whole number'), ...more });
const broken = (name, label, unit, min, max, more) => ({ ...number(name, label, unit, min, max, more), step: 'any', check: undefined });
const rupees = (name, label, more) => ({ name, label, unit: '₹', type: 'number', min: 0, ...more });
const later = (name, label, first, word) => at(name, label, { check: (v, all) => (all[first] && v < all[first] ? `Before ${word}` : null) });
/** Somebody of the staff: names from this record as suggestions */
const person = (name, label, x, more) => text(name, label, { suggestions: x.names, ...more });
/** A doctor from the list, the fitting ones first, or any other name */
const doctor = (name, label, x, first, more) => ({ name, label, type: 'combo', free: true, maxLength: 100, placeholder: 'Choose or type a name', options: doctorsFor(x.doctors, first), ...more });
const SURGEON = /surg|gyn|obst|ortho|urol|ent\b|ophthal/i, SLEEPER = /an(a)?esth/i;
const doctorsFor = (doctors, first) => (doctors || []).map(d => ({ value: doctorName(d), label: doctorName(d), detail: d.specialization, fits: first.test(d.specialization || '') })).sort((a, b) => b.fits - a.fits || a.label.localeCompare(b.label));
const marks = (list, more) => list.map(([name, label]) => tick(name, label, more));
/** What the blood bank says, above the points about blood */
const bank = x => (x.blood ? [{ type: 'note', tone: x.blood.tone, label: `Blood bank: ${x.blood.text}` }] : []);

const minutes = (a, b) => (a && b ? Math.round((toDate(b) - toDate(a)) / 60000) : null);
/** 130 reads "2 h 10 min" */
const took = time => span(new Date(0), new Date(time * 60000));
const mL = v => (v || v === 0 ? `${Number(v).toLocaleString('en-IN')} mL` : null);
const both = (...parts) => parts.filter(Boolean).join(', ') || null;

// ─── Points to tick ──────────────────────────────────────────────────────────

const CONFIRMED = [['otAvailabilityConfirmed', 'Room'], ['surgeonAvailabilityConfirmed', 'Surgeon'], ['anesthetistAvailabilityConfirmed', 'Anesthetist'], ['equipmentAvailabilityConfirmed', 'Equipment'], ['implantAvailabilityConfirmed', 'Implants']];
const BOOKED = [['preOpChecklistDone', 'Pre-op checklist done'], ['consentObtained', 'Consent signed'], ['bloodArranged', 'Blood arranged'], ['specialEquipmentReady', 'Special equipment ready']];
const CLEARED = [['labClearance', 'Laboratory fine'], ['radiologyClearance', 'Imaging fine'], ['fastingConfirmed', 'Fasting confirmed'], ['bloodAvailable', 'Blood available']];
const RISKS = [['anticipatedDifficultAirway', 'Difficult airway expected'], ['rapidSequenceInduction', 'Rapid sequence induction']];
const CHECKED = [['equipmentChecked', 'Equipment checked'], ['machineChecked', 'Machine checked'], ['drugsChecked', 'Drugs checked']];
const EXPLAINED = [['risksExplained', 'Risks explained'], ['benefitsExplained', 'Benefits explained'], ['alternativesExplained', 'Alternatives explained'], ['patientUnderstood', 'Patient understood it']];
const SIGNED = [['patientSigned', 'Patient signed'], ['guardianSigned', 'Guardian signed'], ['witnessSigned', 'Witness signed']];
const BODY = [['skinPreparation', 'Skin prepared'], ['siteMarked', 'Site marked'], ['patientGownOn', 'Gown on'], ['idBandVerified', 'ID band checked'], ['patientWeighed', 'Weighed']];
const OFF = [['jewelryRemoved', 'Jewellery taken off'], ['nailPolishRemoved', 'Nail polish removed'], ['dentalProsthesisRemoved', 'Dentures taken out'], ['hearingAidRemoved', 'Hearing aid taken out']];
const LINES = [['ivLineInserted', 'IV line in place'], ['foleyInserted', 'Urinary catheter in place'], ['ngtInserted', 'Stomach tube in place'], ['bloodGroupVerified', 'Blood group checked'], ['crossmatchDone', 'Crossmatch done'], ['premedicationGiven', 'Premedication given']];
const ONWAY = [['oxygenAdministered', 'Oxygen given'], ['ivRunning', 'Drip running'], ['monitorAttached', 'Monitor attached'], ['handoverGiven', 'Handover given']];
export const SIGN_IN = [['signInPatientIdentityConfirmed', 'Identity confirmed'], ['signInSiteMarked', 'Site marked'], ['signInConsentConfirmed', 'Consent confirmed'], ['signInAnesthesiaMachineChecked', 'Anesthesia machine checked'], ['signInPulseOximeter', 'Pulse oximeter works'],
  ['signInKnownAllergy', 'Allergies checked'], ['signInDifficultAirway', 'Difficult airway considered'], ['signInRiskOfBloodLoss', 'Blood loss considered']];
export const TIME_OUT = [['timeOutTeamIntroduced', 'Team introduced'], ['timeOutPatientNameConfirmed', 'Name of the patient confirmed'], ['timeOutSiteConfirmed', 'Site confirmed'], ['timeOutProcedureConfirmed', 'Operation confirmed'],
  ['timeOutAntibioticGiven', 'Antibiotic given'], ['timeOutEssentialImagingDisplayed', 'Images on the screen'], ['timeOutSpecialConcerns', 'Special concerns discussed']];
export const SIGN_OUT = [['signOutProcedureRecorded', 'Operation written down'], ['signOutSpecimenLabeled', 'Specimen labelled'], ['signOutEquipmentCounted', 'Instruments and swabs counted'], ['signOutPatientRecoveryAddressed', 'Recovery plan discussed']];
const DURING = [['drainInserted', 'Drain placed'], ['packingDone', 'Packing left in'], ['electrocauteryUsed', 'Electrocautery used'], ['tourniquet', 'Tourniquet used'], ['specimenSent', 'Specimen sent']];
const AFTER = [['nausea', 'Nausea'], ['vomiting', 'Vomiting'], ['shivering', 'Shivering'], ['hypotension', 'Low blood pressure'], ['desaturation', 'Low oxygen']];
const COSTS = [['otCharges', 'Theatre'], ['surgeonCharges', 'Surgeon'], ['anesthesiologistCharges', 'Anesthetist'], ['nursingCharges', 'Nursing'], ['consumableCharges', 'Consumables'], ['implantCharges', 'Implants'], ['miscCharges', 'Other']];
const sumOf = v => COSTS.reduce((sum, [name]) => sum + (Number(v[name]) || 0), 0);

// ─── The request, which the wards write as well ──────────────────────────────

export const requestFields = (x, old) => [
  { name: 'proposedProcedure', label: 'Operation', required: true, span: 2, maxLength: 150 }, text('surgeryType', 'Type of surgery', { suggestions: ['General', 'Orthopaedic', 'Laparoscopic', 'Cardiac', 'Neurosurgery', 'Urology', 'Obstetric', 'ENT', 'Eye'] }),
  doctor('surgeonName', 'Surgeon', x, SURGEON), doctor('anesthesiologistName', 'Anesthetist', x, SLEEPER), doctor('requestingDoctor', 'Asked for by', x, SURGEON),
  { name: 'requestDate', label: 'Wanted on', type: 'date', required: true, min: old ? undefined : isoDate() }, pick('priority', 'Priority', PRIORITY, { required: true }), old && pick('status', 'State', STATE, { required: true }),
  long('specialRequirements', 'Special needs', { placeholder: 'Blood, implants, ICU bed after the operation…' }), long('remarks', 'Remarks'),
].filter(Boolean);
export const requestFacts = r => [['Surgeon', r.surgeonName], ['Anesthetist', r.anesthesiologistName], ['Asked for by', r.requestingDoctor], ['Type of surgery', r.surgeryType], ['Wanted on', r.requestDate && fmtDate(r.requestDate)], ['Special needs', r.specialRequirements, true], ['Remarks', r.remarks, true]];
export const requestTags = r => [tag(PRIORITY, r.priority, ['ELECTIVE']), tag(STATE, r.status)];

/** Why nothing can be planned: every operation has its own request, and one plan. Nothing when it can. The server decides in the same way: TheatreRooms.java. */
function noneWanted(x) {
  const { id, status } = x.last('request');
  if (!id) return x.all('request').length ? 'The operation was cancelled. Save a new request first.' : 'Save the request for the operation first.';
  return ['IN_PROGRESS', 'COMPLETED'].includes(status) ? 'For another operation, save a new request first.' : null;
}
/** The plans or bookings that have become an operation, by their id: each operation belongs to the one made before it that was meant for the nearest time. */
export function usedBy(step, list, operations) {
  const time = v => toDate(v).getTime(), ready = list.filter(r => r[step.end.field] !== 'CANCELLED' && step.meant(r));
  return new Set(operations.filter(o => o.startTime).map(o => ready.filter(r => r.createdDate <= o.createdDate).sort((a, b) => Math.abs(time(step.meant(a)) - time(o.startTime)) - Math.abs(time(step.meant(b)) - time(o.startTime)))[0]?.id));
}

// ─── All steps ───────────────────────────────────────────────────────────────

const PLAN = 'Workflow', BEFORE = 'Pre-Operative', DURING_IT = 'Intra-Operative', AFTER_IT = 'Post-Operative';

export const STEPS = [
  {
    key: 'request', path: 'request', label: 'Surgery Request', icon: ClipboardList, group: PLAN, title: 'Ask for an operation', button: 'New request', empty: 'No operation was asked for.', saved: 'Request saved',
    initial: () => ({ requestDate: isoDate(), priority: 'ELECTIVE' }), fields: requestFields, when: r => fmtDay(r.requestDate),
    name: r => r.proposedProcedure || 'Operation not named', sub: r => r.requestNumber, tags: requestTags, facts: requestFacts,
    end: { field: 'status', what: 'operation', over: ['CANCELLED', 'IN_PROGRESS', 'COMPLETED'], done: 'The operation is cancelled', also: x => { const s = x.last('schedule'); return s.id && !x.last('procedure').id ? `Its time in ${s.otRoom} on ${fmtDay(s.scheduledDate)}, ${s.scheduledTime}, becomes free for others.` : null; } },
  },
  {
    key: 'schedule', path: 'schedule', label: 'OT Scheduling', icon: CalendarDays, group: PLAN, title: 'Plan the date and the room', button: 'New plan', empty: 'No date and no room yet.', saved: 'The operation is planned', rooms: true, remove: true, columns: 5, shut: noneWanted,
    meant: r => r.scheduledDate && r.scheduledTime && `${r.scheduledDate}T${r.scheduledTime}`,
    initial: x => { const r = x.last('request'); return { scheduledDate: r.requestDate >= isoDate() ? r.requestDate : '', surgeonName: r.surgeonName, anesthesiologistName: r.anesthesiologistName }; },
    fields: (x, old) => [
      { name: 'scheduledDate', label: 'Date', type: 'date', required: true, min: old ? undefined : isoDate() }, { name: 'scheduledTime', label: 'Time', type: 'time', required: true }, number('estimatedDurationMinutes', 'Expected to take', 'min', 5, 1440, { required: true }),
      { name: 'otRoom', label: 'Room', type: 'select', required: true, disabled: v => !wantedTime(v) || !x.rooms.data, placeholder: x.rooms.loading ? 'Looking at the rooms…' : 'Select…', options: v => roomsFor(v, x.rooms.data), hint: v => (wantedTime(v) ? null : 'Enter date, time and length first'), check: (room, v) => taken(v, x.rooms.data) }, pick('otType', 'Field', FIELD),
      { type: 'part', render: x.roomPart },
      doctor('surgeonName', 'Surgeon', x, SURGEON, { required: true }), doctor('anesthesiologistName', 'Anesthetist', x, SLEEPER), person('scrubNurse', 'Scrub nurse', x), person('circulatingNurse', 'Circulating nurse', x),
      heading('Confirmed'), ...marks(CONFIRMED), long('remarks', 'Remarks'),
    ],
    base: x => ({ status: 'SCHEDULED', priority: x.last('request').priority, requestedDate: x.last('request').requestDate }),
    when: r => both(fmtDay(r.scheduledDate), r.scheduledTime),
    name: r => both(fmtDate(r.scheduledDate), r.scheduledTime), sub: r => both(r.otRoom, r.estimatedDurationMinutes && `about ${took(r.estimatedDurationMinutes)}`), tags: r => [['CONFIRMED', 'SCHEDULED'].includes(r.status) ? null : tag(STATE, r.status), say(FIELD, r.otType) && [say(FIELD, r.otType)]],
    facts: r => [['Surgeon', r.surgeonName], ['Anesthetist', r.anesthesiologistName], ['Coordinator', r.otCoordinator], ['Scrub nurse', r.scrubNurse], ['Circulating nurse', r.circulatingNurse], ['Remarks', r.remarks, true]], checks: [['Confirmed', CONFIRMED]],
    end: { field: 'status', what: 'plan', over: ['CANCELLED'], done: 'The plan is cancelled', final: true },
  },
  {
    key: 'booking', path: 'booking', label: 'OT Booking', icon: CalendarCheck, group: PLAN, title: 'Confirm the booking', button: 'New booking', empty: 'The booking is not confirmed yet.', saved: 'Booking saved', shut: noneWanted, meant: r => r.bookingDateTime,
    initial: x => { const s = x.last('schedule'), r = x.last('request'); return { bookingDateTime: s.scheduledDate ? `${s.scheduledDate}T${s.scheduledTime || '08:00'}` : '', otRoom: s.otRoom, surgeonName: s.surgeonName ?? r.surgeonName, anesthesiologistName: s.anesthesiologistName ?? r.anesthesiologistName, confirmedBy: x.me, bookingStatus: 'CONFIRMED', bloodArranged: x.blood?.ready }; },
    fields: x => [
      at('bookingDateTime', 'Date and time', { required: true }), text('otRoom', 'Room', { maxLength: 50 }), text('tableNumber', 'Table', { maxLength: 20 }), doctor('surgeonName', 'Surgeon', x, SURGEON), doctor('anesthesiologistName', 'Anesthetist', x, SLEEPER), person('confirmedBy', 'Confirmed by', x),
      pick('bookingStatus', 'State', ['CONFIRMED', 'TENTATIVE', 'RESCHEDULED', 'CANCELLED'], { required: true }), pick('patientReadiness', 'Patient', { READY: 'Ready', PARTIAL: 'Partly ready', NOT_READY: 'Not ready' }), heading('Prepared'), ...bank(x), ...marks(BOOKED), long('remarks', 'Remarks'),
    ],
    when: r => fmtShort(r.bookingDateTime), name: r => fmtDate(r.bookingDateTime) === '—' ? 'Booking' : both(fmtDate(r.bookingDateTime), fmtTime(r.bookingDateTime)), sub: r => both(r.otRoom, r.tableNumber && `table ${r.tableNumber}`),
    tags: r => [r.patientReadiness === 'NOT_READY' ? ['Patient not ready', 'red'] : r.patientReadiness === 'PARTIAL' ? ['Patient partly ready', 'orange'] : null, r.bookingStatus && [words(r.bookingStatus), { CONFIRMED: 'green', CANCELLED: 'gray' }[r.bookingStatus] ?? 'orange']],
    facts: r => [['Surgeon', r.surgeonName], ['Anesthetist', r.anesthesiologistName], ['Confirmed by', r.confirmedBy], ['Remarks', r.remarks, true]], checks: [['Prepared', BOOKED]],
    end: { field: 'bookingStatus', what: 'booking', over: ['CANCELLED'], done: 'The booking is cancelled' },
  },
  {
    key: 'preop', path: 'pre-op-assessment', label: 'Pre-Op Assessment', icon: HeartPulse, group: BEFORE, columns: 4, title: 'Assess the patient before the operation', button: 'New assessment', empty: 'The patient is not assessed yet.', saved: 'Assessment saved',
    initial: x => { const s = x.last('schedule'), p = x.patient; return { assessmentDate: isoDate(), conductedBy: s.anesthesiologistName ?? x.me, bloodGroup: p.bloodGroup, allergies: x.known.allergies, comorbidities: x.known.problems, currentMedications: x.known.medicines, bloodAvailable: x.blood?.ready }; },
    fields: x => [
      { name: 'assessmentDate', label: 'Date', type: 'date', required: true, max: isoDate() }, doctor('conductedBy', 'Assessed by', x, SLEEPER, { required: true, span: 2 }), pick('fitForAnesthesia', 'For the anesthesia', FIT, { required: true }),
      heading('Measurements'), broken('height', 'Height', 'cm', 20, 250), broken('weight', 'Weight', 'kg', 0.3, 400, { hint: v => { const bmi = bmiOf(v.height, v.weight); return bmi && `BMI ${bmi}, ${bmiWord(bmi).toLowerCase()}`; } }),
      text('bloodPressure', 'Blood pressure', { unit: 'mmHg', maxLength: 20, placeholder: '120/80', check: v => (pressure(v).systolic ? null : 'Write it like 120/80') }), number('pulse', 'Pulse', '/min', 20, 300),
      number('respiratoryRate', 'Breaths', '/min', 0, 120), broken('temperature', 'Temperature', '°C', 25, 113, { hint: v => (v.temperature > 50 ? `This is ${celsius(Number(v.temperature))} °C` : null) }), number('spo2', 'Oxygen', '%', 0, 100), text('bloodGroup', 'Blood group', { maxLength: 10 }),
      heading('Airway and risk'), pick('asaGrade', 'Risk grade (ASA)', ASA), pick('mallampatiScore', 'Mallampati', MALLAMPATI), pick('airwayAssessment', 'Airway', ['EASY', 'MODERATE', 'DIFFICULT']), pick('mouthOpening', 'Mouth opening', ['ADEQUATE', 'RESTRICTED']),
      pick('neckMobility', 'Neck', { FULL: 'Moves freely', RESTRICTED: 'Restricted' }), pick('dentition', 'Teeth', { NORMAL: 'Normal', LOOSE_TEETH: 'Loose teeth', CAPS_CROWNS: 'Caps or crowns', EDENTULOUS: 'No teeth' }),
      heading('History'), long('allergies', 'Allergies', { span: 2 }), long('currentMedications', 'Medicines now', { span: 2 }), long('comorbidities', 'Other illnesses', { span: 2 }), long('previousAnesthesia', 'Earlier anesthesia and problems with it', { span: 2 }), long('previousSurgery', 'Earlier operations', { span: 2 }), long('diagnosis', 'Diagnosis', { span: 2 }),
      heading('Findings'), long('labFindings', 'Laboratory', { span: 2 }), long('ecgFindings', 'ECG', { span: 2 }), long('echoFindings', 'Echo', { span: 2 }), long('xrayFindings', 'X-ray', { span: 2 }),
      heading('Cleared'), ...bank(x), ...marks(CLEARED), long('remarks', 'Summary of the risk', { rows: 3 }),
    ],
    send: body => ({ temperature: body.temperature && celsius(body.temperature) }),
    ai: {
      title: 'Draft of the risk summary', names: [['remarks', 'Summary of the risk']],
      question: v => `You are an experienced anesthetist writing the pre-operative risk summary of a patient before surgery. Be precise and concise.

ASA grade: ${or(v.asaGrade)} | Mallampati: ${or(v.mallampatiScore)} | Airway: ${or(v.airwayAssessment)} | Mouth opening: ${or(v.mouthOpening)} | Neck: ${or(v.neckMobility)}
BP: ${or(v.bloodPressure)} mmHg | Pulse: ${or(v.pulse)}/min | SpO2: ${or(v.spo2)}% | Height: ${or(v.height)} cm | Weight: ${or(v.weight)} kg
Allergies: ${or(v.allergies)}
Medicines: ${or(v.currentMedications)}
Other illnesses: ${or(v.comorbidities)}
Earlier anesthesia: ${or(v.previousAnesthesia)}
Laboratory: ${or(v.labFindings)} | ECG: ${or(v.ecgFindings)} | Echo: ${or(v.echoFindings)} | X-ray: ${or(v.xrayFindings)}

${answer({ remarks: '3-4 sentences: the overall risk, what makes it higher, and what to prepare' })}`,
    },
    when: r => fmtDay(r.assessmentDate), name: r => `Assessed on ${fmtDate(r.assessmentDate)}`, sub: r => r.conductedBy ?? r.assessedBy, tags: r => [r.asaGrade && [`ASA ${r.asaGrade}`, ['IV', 'V', 'VI'].includes(r.asaGrade) ? 'orange' : undefined], tag(FIT, r.fitForAnesthesia)],
    facts: r => [
      ['Blood pressure', r.bloodPressure && `${r.bloodPressure} mmHg`], ['Pulse', r.pulse && `${r.pulse} /min`], ['Oxygen', r.spo2 && `${r.spo2}%`], ['Breaths', r.respiratoryRate && `${r.respiratoryRate} /min`], ['Temperature', r.temperature && `${r.temperature} °C`],
      ['Height and weight', both(r.height && `${r.height} cm`, r.weight && `${r.weight} kg`)], ['Blood group', r.bloodGroup], ['Airway', say({}, r.airwayAssessment)], ['Mallampati', r.mallampatiScore], ['Mouth opening', say({}, r.mouthOpening)], ['Neck', say({ FULL: 'Moves freely' }, r.neckMobility)], ['Teeth', say({}, r.dentition)],
      ['Diagnosis', r.diagnosis, true], ['Allergies', r.allergies, true], ['Medicines now', r.currentMedications, true], ['Other illnesses', r.comorbidities, true], ['Earlier anesthesia', r.previousAnesthesia, true], ['Earlier operations', r.previousSurgery, true],
      ['Laboratory', r.labFindings, true], ['ECG', r.ecgFindings, true], ['Echo', r.echoFindings, true], ['X-ray', r.xrayFindings, true], ['Fitness', r.fitnessRemarks, true], ['Summary of the risk', r.remarks, true],
    ],
    wide: 4, checks: [['Cleared', CLEARED]],
  },
  {
    key: 'preanesthesia', path: 'pre-anesthesia', label: 'Pre-Anesthesia', icon: Wind, group: BEFORE, title: 'Plan the anesthesia', button: 'New plan', empty: 'The anesthesia is not planned yet.', saved: 'Anesthesia plan saved',
    initial: x => { const p = x.last('preop'); return { assessmentDate: isoDate(), anesthesiologist: x.last('schedule').anesthesiologistName ?? x.last('request').anesthesiologistName, airwayAssessment: p.airwayAssessment, asaClassification: p.asaGrade, anticipatedDifficultAirway: p.airwayAssessment === 'DIFFICULT', fastingStatus: p.fastingConfirmed ? 'FASTED' : '' }; },
    fields: x => [
      { name: 'assessmentDate', label: 'Date', type: 'date', required: true }, doctor('anesthesiologist', 'Anesthetist', x, SLEEPER, { required: true }), pick('plannedAnesthesiaType', 'Kind of anesthesia', SLEEP, { required: true }),
      pick('asaClassification', 'Risk grade (ASA)', ASA), pick('airwayAssessment', 'Airway', ['EASY', 'MODERATE', 'DIFFICULT']), pick('fastingStatus', 'Fasting', { FASTED: 'Fasted', PARTIAL: 'Partly', NOT_FASTED: 'Not fasted' }),
      number('fastingDuration', 'Fasting for', 'h', 0, 72), pick('ivAccess', 'IV line', { PERIPHERAL: 'Peripheral', CENTRAL: 'Central', BOTH: 'Both', NONE: 'None' }), text('ivAccessSite', 'Where the line is'), long('anesthesiaPlan', 'Plan', { rows: 3 }),
      long('premedication', 'Premedication', { span: 1 }), long('alternativePlan', 'Plan B', { span: 1 }), long('regionalAnesthesiaPlan', 'Regional block', { span: 1 }), heading('Risks and checks'), ...marks([...RISKS, ...CHECKED]), long('remarks', 'Remarks'),
    ],
    ai: {
      title: 'Draft of the anesthesia plan', names: [['anesthesiaPlan', 'Plan'], ['plannedAnesthesiaType', 'Kind of anesthesia', Object.keys(SLEEP)]],
      question: (v, x) => `You are an experienced anesthetist planning the anesthesia for an operation.

Operation: ${or(x.last('request').proposedProcedure)}
ASA: ${or(v.asaClassification)} | Airway: ${or(v.airwayAssessment)} | Difficult airway expected: ${v.anticipatedDifficultAirway ? 'yes' : 'no'}
Fasting: ${or(v.fastingStatus)}, ${or(v.fastingDuration)} hours | IV access: ${or(v.ivAccess)} | Premedication: ${or(v.premedication)}
Allergies: ${or(x.last('preop').allergies)} | Other illnesses: ${or(x.last('preop').comorbidities)}

${answer({ anesthesiaPlan: '3-4 sentences: induction, maintenance, monitoring, pain relief afterwards', plannedAnesthesiaType: Object.keys(SLEEP).join(' | ') })}`,
    },
    when: r => fmtDay(r.assessmentDate), name: r => `${say(SLEEP, r.plannedAnesthesiaType) ?? 'Kind not chosen'}${r.plannedAnesthesiaType && r.plannedAnesthesiaType !== 'SEDATION' ? ' anesthesia' : ''}`, sub: r => both(r.anesthesiologist, r.assessmentDate && `planned on ${fmtDate(r.assessmentDate)}`),
    tags: r => [r.anticipatedDifficultAirway && ['Difficult airway expected', 'orange'], r.rapidSequenceInduction && ['Rapid sequence', 'orange'], r.fastingStatus === 'NOT_FASTED' && ['Not fasted', 'orange'], tag(FIT, r.fitnessStatus)],
    facts: r => [['Fasting', both(say({ NOT_FASTED: 'Not fasted', PARTIAL: 'Partly' }, r.fastingStatus), r.fastingDuration && `for ${r.fastingDuration} h`)], ['IV line', both(say({}, r.ivAccess), r.ivAccessSite)], ['Risk grade', r.asaClassification && `ASA ${r.asaClassification}`], ['Airway', say({}, r.airwayAssessment)],
      ['Plan', r.anesthesiaPlan, true], ['Plan B', r.alternativePlan, true], ['Premedication', r.premedication, true], ['Regional block', r.regionalAnesthesiaPlan, true], ['Earlier anesthesia', r.previousAnesthesiaHistory, true], ['Allergies', r.drugAllergies, true], ['Other illnesses', r.medicalHistory, true], ['Fitness', r.fitnessRemarks, true], ['Remarks', r.remarks, true]],
    checks: [['Checked', CHECKED]],
  },
  {
    key: 'consent', path: 'consent', label: 'Consent', icon: FileSignature, group: BEFORE, title: 'Consent to the operation', button: 'New consent', empty: 'Nobody has consented yet.', saved: 'Consent saved',
    initial: x => { const p = x.patient, child = p.dateOfBirth && toDate(p.dateOfBirth) > new Date().setFullYear(new Date().getFullYear() - 18); return { consentDate: isoDate(), consentObtainedBy: x.last('request').surgeonName ?? x.me, patientName: personName(p), consentFor: x.last('request').proposedProcedure, languageUsed: 'ENGLISH', ...(child ? { guardianName: p.emergencyContactName, relationship: p.emergencyContactRelationship } : {}) }; },
    fields: x => [
      { name: 'consentFor', label: 'Consent to', required: true, span: 2, maxLength: 200 }, { name: 'consentDate', label: 'Date', type: 'date', required: true }, doctor('consentObtainedBy', 'Explained by', x, SURGEON, { required: true }),
      text('patientName', 'Patient', { required: true }), pick('languageUsed', 'Language', ['ENGLISH', 'HINDI', 'TAMIL', 'TELUGU', 'KANNADA', 'MALAYALAM', 'OTHER']), text('guardianName', 'Guardian, if there is one', { required: v => v.guardianSigned }), text('relationship', 'Relation of the guardian', { maxLength: 50 }), text('witnessName', 'Witness', { required: v => v.witnessSigned }),
      heading('Explained and signed'), ...marks([...EXPLAINED, ...SIGNED]), tick('interpreterRequired', 'With an interpreter'), long('remarks', 'Remarks'),
    ],
    when: r => fmtDay(r.consentDate), name: r => r.consentFor || 'Consent', sub: r => both(fmtDate(r.consentDate), r.consentObtainedBy && `explained by ${r.consentObtainedBy}`), tags: r => [r.interpreterRequired && ['With an interpreter'], r.patientSigned || r.guardianSigned ? ['Signed', 'green'] : ['Not signed', 'orange']],
    facts: r => [['Patient', r.patientName], ['Guardian', both(r.guardianName, r.guardianName && r.relationship?.toLowerCase())], ['Witness', r.witnessName ?? r.witness], ['Language', say({}, r.languageUsed)], ['Remarks', r.remarks, true]], checks: [['Explained', EXPLAINED], ['Signed', SIGNED]],
  },
  {
    key: 'preparation', path: 'preparation', label: 'Patient Preparation', icon: ClipboardCheck, group: BEFORE, title: 'Prepare the patient', button: 'New preparation', empty: 'The patient is not prepared yet.', saved: 'Preparation saved',
    initial: x => ({ preparedAt: isoMinute(), preparedBy: x.me }),
    fields: x => [
      person('preparedBy', 'Prepared by', x, { required: true }), at('preparedAt', 'Time', { required: true }), heading('Patient'), ...marks(BODY), person('siteMarkingBy', 'Site marked by', x, { show: v => v.siteMarked, required: true }),
      heading('Taken off'), ...marks(OFF), heading('Lines and blood'), ...bank(x), ...marks(LINES), long('premedicationDetails', 'Premedication: what and when', { show: v => v.premedicationGiven }), long('remarks', 'Remarks'),
    ],
    when: r => fmtShort(r.preparedAt), name: r => `Prepared ${fmtWhen(r.preparedAt)}`, sub: r => r.preparedBy, tags: () => [], facts: r => [['Site marked by', r.siteMarkingBy], ['Premedication', r.premedicationDetails], ['Notes', r.checklistNotes, true], ['Remarks', r.remarks, true]], checks: [['Patient', BODY], ['Taken off', OFF], ['Lines and blood', LINES]],
  },
  {
    key: 'shift', path: 'patient-shift', label: 'Patient Shift', icon: BedDouble, group: BEFORE, title: 'Bring the patient to the theatre', button: 'New entry', empty: 'The patient has not left the ward yet.', saved: 'The way to the theatre is saved',
    initial: x => ({ shiftDateTime: isoMinute(), shiftedFrom: x.stay.ward?.wardName, shiftedBy: x.me, transportMode: 'STRETCHER', patientCondition: 'STABLE' }),
    fields: x => [
      at('shiftDateTime', 'Left the ward at', { required: true }), text('shiftedFrom', 'From'), pick('transportMode', 'How', { STRETCHER: 'Stretcher', WHEELCHAIR: 'Wheelchair', BED: 'Bed', AMBULATORY: 'On foot' }), pick('patientCondition', 'Condition', ['STABLE', 'ANXIOUS', 'SEDATED', 'CRITICAL']),
      person('shiftedBy', 'Brought by', x), person('escortedBy', 'With', x), person('receivedBy', 'Received in the theatre by', x), heading('On the way'), ...marks(ONWAY), long('remarks', 'Remarks'),
    ],
    when: r => fmtShort(r.shiftDateTime), name: r => `Left the ward ${fmtWhen(r.shiftDateTime)}`, sub: r => both(r.shiftedFrom, r.transportMode && say({ AMBULATORY: 'on foot' }, r.transportMode).toLowerCase()), tags: r => [r.patientCondition && [words(r.patientCondition), { STABLE: 'green', CRITICAL: 'red' }[r.patientCondition] ?? 'orange']],
    facts: r => [['Brought by', r.shiftedBy], ['With', r.escortedBy], ['Received by', r.receivedBy], ['Remarks', r.remarks, true]], checks: [['On the way', ONWAY]],
  },
  {
    key: 'checklist', path: 'safety-checklist', label: 'Safety Checklist', icon: ShieldCheck, group: DURING_IT, title: 'Surgical safety checklist (WHO)', heading: 'WHO Surgical Safety Checklist', about: 'Three stops of the whole team. You can save after each one and go on later.', button: 'New checklist', again: 'Go on', empty: 'The checklist is not started yet.', saved: 'Checklist saved',
    initial: x => ({ checklistDate: isoDate(), conductedBy: x.me }),
    fields: x => [
      person('conductedBy', 'Led by', x, { required: true }), { name: 'checklistDate', label: 'Date', type: 'date', required: true }, heading('Sign in, before the anesthesia'), ...marks(SIGN_IN), heading('Time out, before the first cut'), ...marks(TIME_OUT), heading('Sign out, before the patient leaves the theatre'), ...marks(SIGN_OUT), long('remarks', 'Remarks'),
    ],
    when: r => fmtDay(r.checklistDate), name: r => `Checklist of ${fmtDate(r.checklistDate)}`, sub: r => r.conductedBy && `Led by ${r.conductedBy}`, tags: () => [], facts: r => [['Remarks', r.remarks, true]], checks: [['Sign in', SIGN_IN, 'before the anesthesia'], ['Time out', TIME_OUT, 'before the first cut'], ['Sign out', SIGN_OUT, 'before leaving the theatre']],
  },
  {
    key: 'anesthesia', path: 'anesthesia', label: 'Anesthesia', icon: Syringe, group: DURING_IT, title: 'Record the anesthesia', button: 'New record', empty: 'No anesthesia yet.', saved: 'Anesthesia saved',
    initial: x => { const p = x.last('preanesthesia'); return { anesthesiologist: p.anesthesiologist ?? x.last('schedule').anesthesiologistName, anesthesiaType: p.plannedAnesthesiaType, startTime: isoMinute() }; },
    fields: x => [
      doctor('anesthesiologist', 'Anesthetist', x, SLEEPER, { required: true }), pick('anesthesiaType', 'Kind of anesthesia', SLEEP, { required: true }), pick('airwayManagement', 'Airway', AIRWAY), at('startTime', 'Start', { required: true }), later('endTime', 'End', 'startTime', 'the start'), number('intubationAttempts', 'Attempts to intubate', '', 0, 10, { show: v => ['ETT', 'AWAKE_INTUBATION'].includes(v.airwayManagement) }),
      heading('Drugs'), text('inductionAgent', 'Induction'), text('inductionDose', 'Dose', { maxLength: 50 }), text('reversalAgent', 'Reversal'), text('maintenanceAgent', 'Maintenance'), text('maintenanceDose', 'Dose', { maxLength: 50 }), text('monitoringDetails', 'Monitoring', { maxLength: undefined }), text('muscleRelaxant', 'Muscle relaxant'), text('muscleRelaxantDose', 'Dose', { maxLength: 50 }),
      long('complications', 'Complications'), long('remarks', 'Remarks'),
    ],
    send: (body, x, old) => ({ totalDuration: minutes(body.startTime, body.endTime) ?? old?.totalDuration ?? null }),
    when: r => fmtShort(r.startTime), name: r => `${say(SLEEP, r.anesthesiaType) ?? 'Anesthesia'}${r.anesthesiaType && r.anesthesiaType !== 'SEDATION' ? ' anesthesia' : ''}`, sub: r => r.anesthesiologist, tags: r => [something(r.complications) && ['Complications', 'orange'], !r.endTime && ['Not ended', 'blue']],
    facts: r => [['Start', r.startTime && fmtShort(r.startTime)], ['End', r.endTime && fmtShort(r.endTime)], ['Duration', length(r)], ['Airway', both(say(AIRWAY, r.airwayManagement ?? r.airwayDevice), r.intubationAttempts && plural(r.intubationAttempts, 'attempt'))], ['Induction', both(r.inductionAgent, r.inductionDose)], ['Maintenance', both(r.maintenanceAgent, r.maintenanceDose)],
      ['Muscle relaxant', both(r.muscleRelaxant, r.muscleRelaxantDose)], ['Reversal', both(r.reversalAgent, r.reversal)], ['Monitoring', r.monitoringDetails], ['Other drugs', r.drugsUsed, true], ['Complications', r.complications, true], ['Remarks', r.remarks, true]],
  },
  {
    key: 'procedure', path: 'procedure', label: 'Surgical Procedure', icon: Scissors, group: DURING_IT, title: 'Record the operation', button: 'New record', empty: 'The operation has not started yet.', saved: 'Operation saved',
    initial: x => { const s = x.last('schedule'), r = x.last('request'); return { procedureName: r.proposedProcedure, surgeon: s.surgeonName ?? r.surgeonName, scrubNurse: s.scrubNurse, circulatingNurse: s.circulatingNurse, startTime: isoMinute() }; },
    fields: x => [
      { name: 'procedureName', label: 'Operation', required: true, span: 'all', maxLength: 200 }, doctor('surgeon', 'Surgeon', x, SURGEON, { required: true }), doctor('assistantSurgeon', 'Assistant', x, SURGEON), person('scrubNurse', 'Scrub nurse', x), person('circulatingNurse', 'Circulating nurse', x),
      text('approach', 'Approach', { suggestions: ['Open', 'Laparoscopic', 'Endoscopic', 'Robotic'] }), pick('position', 'Position of the patient', POSITION),
      heading('Times'), at('startTime', 'Start', { required: true }), later('skinIncisionTime', 'First cut', 'startTime', 'the start'), later('closureTime', 'Wound closed', 'startTime', 'the start'), later('endTime', 'End', 'startTime', 'the start'), pick('patientConditionAtEnd', 'Condition at the end', ['STABLE', 'GUARDED', 'CRITICAL'], { show: v => v.endTime }),
      heading('Course'), ...marks(DURING), text('drainDetails', 'Drain: kind and place', { show: v => v.drainInserted, maxLength: 200 }), number('tourniquetTime', 'Tourniquet time', 'min', 0, 600, { show: v => v.tourniquet }), text('specimenDetails', 'Specimen', { show: v => v.specimenSent, maxLength: undefined }),
      long('intraOpFindings', 'Findings'), long('procedureDetails', 'What was done', { rows: 3 }), long('complications', 'Complications'),
      heading('Fluids'), number('bloodLossMl', 'Blood loss', 'mL', 0, 20000), number('urineOutputMl', 'Urine', 'mL', 0, 20000), number('fluidIn', 'Fluids given', 'mL', 0, 50000), number('fluidOut', 'Other fluids lost', 'mL', 0, 50000), long('remarks', 'Remarks'),
    ],
    send: (body, x, old) => ({ primarySurgeon: body.surgeon, anesthesiologist: old?.anesthesiologist ?? x.last('schedule').anesthesiologistName, procedureStatus: body.endTime ? 'COMPLETED' : 'IN_PROGRESS' }),
    when: r => fmtShort(r.startTime), name: r => r.procedureName || 'Operation', sub: r => both(r.surgeon ?? r.primarySurgeon, r.startTime && `${fmtShort(r.startTime)}${r.endTime ? ` to ${fmtTime(r.endTime)}` : ''}`), tags: r => [something(r.complications) && ['Complications', 'orange'], r.endTime ? tag({ SUCCESSFUL: ['Successful', 'green'] }, r.outcome) : ['Not ended', 'blue']],
    facts: r => [['Duration', length(r)], ['First cut', r.skinIncisionTime && fmtTime(r.skinIncisionTime)], ['Wound closed', r.closureTime && fmtTime(r.closureTime)], ['Assistant', r.assistantSurgeon], ['Scrub nurse', r.scrubNurse], ['Circulating nurse', r.circulatingNurse], ['Approach', r.approach], ['Position', say(POSITION, r.position)], ['Condition at the end', say({}, r.patientConditionAtEnd)],
      ['Blood loss', mL(r.bloodLossMl)], ['Urine', mL(r.urineOutputMl)], ['Fluids given', mL(r.fluidIn)], ['Other fluids lost', mL(r.fluidOut)], ['Tourniquet', r.tourniquet && (r.tourniquetTime ? `${r.tourniquetTime} min` : 'Used')], ['Drain', r.drainInserted && (something(r.drainDetails) || 'Placed')], ['Specimen', r.specimenSent && (r.specimenDetails || 'Sent')],
      ['Diagnosis', r.diagnosisOnTable, true], ['Findings', r.intraOpFindings, true], ['What was done', r.procedureDetails, true], ['Complications', r.complications, true], ['Remarks', r.remarks, true]],
  },
  {
    key: 'implants', path: 'implant-consumable', label: 'Implants & Consumables', icon: Box, group: DURING_IT, optional: true, view: 'items', title: 'Add an item', button: 'Add item', empty: 'No implant and no item was used.', saved: 'Item saved', remove: true,
    initial: () => ({ itemType: 'IMPLANT', quantity: 1, unit: 'Piece' }),
    fields: x => [
      { name: 'itemName', label: 'Item', required: true, span: 2, maxLength: 200 }, pick('itemType', 'Kind', ['IMPLANT', 'CONSUMABLE'], { required: true }), text('manufacturer', 'Maker'), text('batchNumber', 'Batch number', { maxLength: 50 }), text('serialNumber', 'Serial number', { maxLength: 50 }),
      number('quantity', 'Quantity', '', 1, 10000, { required: true }), rupees('unitCost', 'Price of one'), rupees('totalCost', 'Price together'), text('implantSite', 'Place in the body', { show: v => v.itemType === 'IMPLANT' }), person('implantedBy', 'Put in by', x, { show: v => v.itemType === 'IMPLANT' }), text('unit', 'Unit', { maxLength: 20 }), long('remarks', 'Remarks'),
    ],
    change: (v, name) => (['quantity', 'unitCost'].includes(name) && v.unitCost !== '' ? { totalCost: String(Math.round(Number(v.quantity || 1) * Number(v.unitCost) * 100) / 100) } : null),
    name: r => r.itemName || 'Item', when: () => null,
  },
  {
    key: 'recovery', path: 'recovery', label: 'Recovery (PACU)', icon: Activity, group: AFTER_IT, view: 'signs', always: true, columns: 4, title: 'Record the condition', empty: 'Nothing recorded in the recovery room yet.', saved: 'Condition saved', remove: true,
    initial: x => ({ recordedAt: isoMinute(), consciousness: 'ALERT', bleeding: 'NONE', recordedBy: x.me }),
    fields: x => [
      number('bloodPressureSystolic', 'Upper pressure', 'mmHg', 0, 300), { ...number('bloodPressureDiastolic', 'Lower pressure', 'mmHg', 0, 200), check: (v, all) => (all.bloodPressureSystolic && Number(v) > Number(all.bloodPressureSystolic) ? 'Higher than the upper one' : null) }, number('pulse', 'Pulse', '/min', 0, 300), number('spo2', 'Oxygen', '%', 0, 100),
      number('respiratoryRate', 'Breaths', '/min', 0, 120), broken('temperature', 'Temperature', '°C', 25, 113, { hint: v => (v.temperature > 50 ? `This is ${celsius(Number(v.temperature))} °C` : null) }), number('painScore', 'Pain, 0 to 10', '', 0, 10, { hint: v => painWord(v.painScore) }), number('aldretteScore', 'Aldrete score, 0 to 10', '', 0, 10, { hint: v => (v.aldretteScore === '' ? '9 or more: ready to leave' : v.aldretteScore >= 9 ? 'Ready to leave' : 'Not ready to leave yet') }),
      pick('consciousness', 'Awake', AWAKE), pick('bleeding', 'Bleeding', BLEEDING), at('recordedAt', 'Time', { required: true, span: 2 }), text('drainStatus', 'Drain'), person('recordedBy', 'Recorded by', x), long('remarks', 'Remarks', { rows: 1, span: 2 }),
    ],
    send: body => ({ temperature: body.temperature && celsius(body.temperature) }), when: r => fmtShort(r.recordedAt), name: r => `the reading of ${fmtShort(r.recordedAt)}`,
  },
  {
    key: 'postanesthesia', path: 'post-anesthesia', label: 'Post-Anesthesia', icon: ListChecks, group: AFTER_IT, title: 'Assess the patient after the anesthesia', button: 'New assessment', empty: 'Not assessed after the anesthesia yet.', saved: 'Assessment saved',
    initial: x => { const r = x.last('recovery'); return { anesthesiologist: x.last('anesthesia').anesthesiologist, assessmentTime: isoMinute(), airwayStatus: 'PATENT', consciousnessLevel: 'ALERT', painScore: r.painScore, decision: '' }; },
    fields: x => [
      doctor('anesthesiologist', 'Anesthetist', x, SLEEPER, { required: true }), at('assessmentTime', 'Time', { required: true }), pick('decision', 'Decision', READY, { required: true }), pick('airwayStatus', 'Airway', { PATENT: 'Free', MAINTAINED: 'Kept open', PROTECTED: 'Protected by a tube' }), pick('consciousnessLevel', 'Awake', ['ALERT', 'DROWSY', 'SEDATED', 'UNCONSCIOUS']),
      number('painScore', 'Pain, 0 to 10', '', 0, 10, { hint: v => painWord(v.painScore) }), heading('Problems'), ...marks(AFTER), long('complications', 'Complications'), long('remarks', 'Remarks'),
    ],
    when: r => fmtShort(r.assessmentTime), name: r => `Assessed ${fmtWhen(r.assessmentTime)}`, sub: r => r.anesthesiologist, tags: r => [...AFTER.filter(([name]) => r[name]).map(([, label]) => [label, 'orange']), tag(READY, r.decision)],
    facts: r => [['Airway', say({ PATENT: 'Free', MAINTAINED: 'Kept open', PROTECTED: 'Protected by a tube' }, r.airwayStatus)], ['Awake', say({}, r.consciousnessLevel)], ['Pain', (r.painScore || r.painScore === 0) && `${r.painScore} of 10`], ['Complications', r.complications, true], ['Remarks', r.remarks, true]],
  },
  {
    key: 'return', path: 'return-transfer', label: 'Return Transfer', icon: Undo2, group: AFTER_IT, title: 'Bring the patient back', button: 'New entry', empty: 'The patient has not left the theatre yet.', saved: 'The way back is saved',
    initial: x => ({ destination: { FIT_FOR_ICU: 'ICU', REQUIRES_VENTILATOR: 'ICU' }[x.last('postanesthesia').decision] ?? 'WARD', destinationDetail: both(x.stay.ward?.wardName, x.stay.bed?.bedNumber), transferTime: isoMinute(), transferredBy: x.me, patientCondition: 'STABLE' }),
    fields: x => [
      pick('destination', 'To', { WARD: 'Ward', ICU: 'ICU', NICU: 'NICU', PICU: 'PICU', STEP_DOWN_UNIT: 'Step-down unit', HDU: 'HDU' }, { required: true }), text('destinationDetail', 'Ward and bed'), at('transferTime', 'Left the theatre at', { required: true }), pick('patientCondition', 'Condition', ['STABLE', 'GUARDED', 'CRITICAL'], { required: true }), person('transferredBy', 'Brought by', x), person('receivedBy', 'Received by', x), long('remarks', 'Remarks'),
    ],
    when: r => fmtShort(r.transferTime), name: r => `Left the theatre ${fmtWhen(r.transferTime)}`, sub: r => both(r.destination && `to ${/^(ICU|NICU|PICU|HDU)$/.test(r.destination) ? `the ${r.destination}` : `the ${words(r.destination).toLowerCase()}`}`, r.destinationDetail), tags: r => [r.patientCondition && [words(r.patientCondition), { STABLE: 'green', CRITICAL: 'red' }[r.patientCondition] ?? 'orange']],
    facts: r => [['Brought by', r.transferredBy], ['Received by', r.receivedBy], ['Remarks', r.remarks, true]],
  },
  {
    key: 'opnote', path: 'operative-note', label: 'Operative Notes', icon: FileText, group: AFTER_IT, title: 'Write the operative note', button: 'New note', empty: 'No operative note yet.', saved: 'Operative note saved',
    initial: x => { const p = x.last('procedure'); return { completedBy: p.surgeon ?? p.primarySurgeon ?? x.last('request').surgeonName, completedAt: isoMinute(), procedurePerformed: p.procedureName ?? x.last('request').proposedProcedure, findings: p.intraOpFindings, operationNote: p.procedureDetails, complications: p.complications, bloodLossMl: p.bloodLossMl, specimenDetails: p.specimenDetails }; },
    fields: x => [
      doctor('completedBy', 'Written by', x, SURGEON, { required: true }), at('completedAt', 'Time', { required: true }), number('bloodLossMl', 'Blood loss', 'mL', 0, 20000), long('procedurePerformed', 'Operation', { rows: 1, required: true }), long('findings', 'Findings'), long('operationNote', 'Course of the operation', { rows: 6, required: true }), long('complications', 'Complications'), long('specimenDetails', 'Specimen'), long('postOpOrders', 'Orders for the ward', { rows: 3 }),
    ],
    ai: {
      title: 'Draft of the operative note', names: [['operationNote', 'Course of the operation'], ['postOpOrders', 'Orders for the ward']],
      question: v => `You are a surgeon writing the operative note for the medical record. Use only what is given here; do not invent instruments, sutures or values.

Operation: ${or(v.procedurePerformed)}
Findings: ${or(v.findings)}
Course so far: ${or(v.operationNote)}
Blood loss: ${or(v.bloodLossMl)} mL | Specimen: ${or(v.specimenDetails)} | Complications: ${or(v.complications)}

${answer({ operationNote: '4-5 sentences on the course of the operation in the style of a hospital record', postOpOrders: 'Orders for the first day after the operation: position, diet, pain relief, watching, drains' })}`,
    },
    when: r => fmtShort(r.completedAt), name: r => r.procedurePerformed || 'Operative note', sub: r => both(r.completedBy, fmtShort(r.completedAt)), tags: r => [something(r.complications) && ['Complications', 'orange']],
    facts: r => [['Findings', r.findings, true], ['Course of the operation', r.operationNote, true], ['Orders for the ward', r.postOpOrders, true], ['Blood loss', mL(r.bloodLossMl)], ['Specimen', r.specimenDetails], ['Complications', r.complications]],
  },
  {
    key: 'billing', path: 'billing', label: 'OT Billing', icon: ReceiptText, group: AFTER_IT, view: 'bill', title: 'Charges of the operation', button: 'New charges', empty: 'No charges yet.', saved: 'Charges saved',
    initial: x => { const cost = kind => x.all('implants').filter(i => i.itemType === kind).reduce((sum, i) => sum + (i.totalCost || 0), 0) || ''; return { billingDate: isoDate(), paymentStatus: 'PENDING', billedBy: x.me, implantCharges: cost('IMPLANT'), consumableCharges: cost('CONSUMABLE') }; },
    fields: x => [{ name: 'billingDate', label: 'Date', type: 'date', required: true }, person('billedBy', 'Entered by', x), pick('paymentStatus', 'Payment', { PENDING: 'Not paid', PARTIAL: 'Partly paid', PAID: 'Paid', WAIVED: 'Waived' }, { required: true }), heading('Amounts'), ...COSTS.map(([name, label]) => rupees(name, label)), long('remarks', 'Remarks')],
    send: body => ({ totalAmount: sumOf(body) }), submit: v => (sumOf(v) ? `Save ${money(sumOf(v))}` : 'Save'),
    when: r => money(r.totalAmount ?? sumOf(r)), name: r => `Charges of ${fmtDate(r.billingDate)}`, sub: r => r.billedBy && `Entered by ${r.billedBy}`, tags: r => [[{ PENDING: 'Not paid', PARTIAL: 'Partly paid' }[r.paymentStatus] ?? words(r.paymentStatus), PAID[r.paymentStatus]]],
    lines: r => COSTS.filter(([name]) => r[name]).map(([name, label]) => [label, r[name]]), total: r => r.totalAmount ?? sumOf(r), facts: r => [['Remarks', r.remarks, true]],
  },
];
export const GROUPS = [PLAN, BEFORE, DURING_IT, AFTER_IT];

/** All rooms; those that are taken at the wanted time cannot be chosen. */
const roomsFor = (v, plan) => (plan?.rooms || []).map(r => { const other = inTheWay(plan, r.id, wantedTime(v)); return { value: r.id, label: `${r.id}, ${r.name}${other ? `: taken to ${freeAt(other, v.scheduledDate)}` : ''}`, disabled: !!other }; });
function taken(v, plan) {
  const other = inTheWay(plan, v.otRoom, wantedTime(v));
  return other ? `Taken from ${fmtTime(other.start)} to ${freeAt(other, v.scheduledDate)}` : null;
}
/** The booking confirms a plan. When the plan was moved afterwards, somebody has to confirm it again: what is planned and what is booked, or null. */
export function oldBooking(x) {
  const plan = x.last('schedule'), booking = x.last('booking'), planned = plan.id && `${plan.scheduledDate}T${plan.scheduledTime}`;
  if (!planned || !booking.bookingDateTime || x.last('procedure').id || (booking.bookingDateTime.slice(0, 16) === planned.slice(0, 16) && (!booking.otRoom || booking.otRoom === plan.otRoom))) return null;
  return `Planned for ${both(fmtShort(planned), plan.otRoom)}, but booked for ${both(fmtShort(booking.bookingDateTime), booking.otRoom)}.`;
}
/** How long a step took: from its times, or as it was written down. */
function length(r) {
  const time = minutes(r.startTime, r.endTime) ?? r.totalDuration;
  return time > 0 ? took(time) : null;
}
