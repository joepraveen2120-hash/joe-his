// Radiology: the way of a scan from the order to the hand-over, what can be examined, how to prepare for it, and the printed report.
import { BadgeCheck, CalendarCheck, CalendarClock, FilePen, FileCheck, Send } from 'lucide-react';
import { ageSex, doctorName, fmtDate, fmtDateTime, personName, unique, words } from '../../components/module/format';
import { html } from '../../components/module/print';

/** step: what is done with this state. state: the tag of an order. todo: the tile that counts the orders in this state. */
export const STEPS = [
  { key: 'ORDERED', step: 'Order', state: 'Ordered', tone: 'orange', todo: 'To plan', icon: CalendarClock },
  { key: 'SCHEDULED', step: 'Appointment', state: 'Planned', tone: 'blue', todo: 'Planned', icon: CalendarCheck },
  { key: 'IN_PROGRESS', step: 'Scan', state: 'Scan started', tone: 'blue', todo: 'To report', icon: FilePen },
  { key: 'REPORTED', step: 'Report', state: 'Reported', tone: 'blue', todo: 'To verify', icon: FileCheck },
  { key: 'VERIFIED', step: 'Check', state: 'Verified', tone: 'blue', todo: 'To approve', icon: BadgeCheck },
  { key: 'APPROVED', step: 'Approval', state: 'Approved', tone: 'green', todo: 'To hand over', icon: Send },
  { key: 'DELIVERED', step: 'Hand-over', state: 'Handed over', tone: 'gray' },
];
export const place = status => STEPS.findIndex(s => s.key === status);
export const stateOf = status => STEPS[place(status)] ?? { state: words(status), tone: 'gray' };
export const isOpen = o => o.status !== 'DELIVERED';
/** Whether the report is written, and whether it is signed so that nobody may change it any more */
export const hasReport = o => place(o.status) >= 3, isSigned = o => place(o.status) >= 4;

export const PRIORITY = { ROUTINE: ['Routine', null], URGENT: ['Urgent', 'orange'], STAT: ['STAT, at once', 'red'] };
/** A critical finding that no doctor was told yet */
export const notTold = o => !!o.criticalFinding && !o.criticalToldAt;
export const ROOMS = ['Radiology Room 1', 'Radiology Room 2', 'CT Suite', 'MRI Suite', 'USG Room 1', 'USG Room 2', 'Mammography Suite', 'Nuclear Medicine Suite'];

// ─── What can be examined ────────────────────────────────────────────────────

/** Used for the kinds that the list Radiology Procedures does not have. */
const BUILT_IN = {
  'X-Ray': ['Chest X-Ray (PA)', 'Chest X-Ray (AP)', 'Abdomen X-Ray', 'Skull X-Ray', 'Cervical Spine', 'Lumbar Spine', 'Pelvis X-Ray', 'Hand / Wrist', 'Foot / Ankle', 'Knee X-Ray', 'Shoulder X-Ray', 'Dental X-Ray'],
  'CT Scan': ['CT Brain (Plain)', 'CT Brain (Contrast)', 'CT Chest', 'CT Abdomen & Pelvis', 'CT KUB', 'CT Neck', 'CT Spine (Cervical)', 'CT Spine (Lumbar)', 'CT Angiography (Coronary)', 'CT Angiography (Brain)', 'CT Pulmonary Angiography', 'CT Sinus'],
  MRI: ['MRI Brain (Plain)', 'MRI Brain (Contrast)', 'MRI Spine (Cervical)', 'MRI Spine (Lumbar)', 'MRI Knee', 'MRI Shoulder', 'MRI Abdomen', 'MRI Pelvis', 'MRI Angiography (Brain)', 'MRI Cardiac', 'MRI Breast', 'MRI Brachial Plexus'],
  Ultrasound: ['USG Abdomen', 'USG Pelvis', 'USG Obstetrics', 'USG Thyroid', 'USG Neck', 'USG Breast', 'USG Scrotum', 'USG KUB', 'USG Guided FNAC', 'USG Doppler (Venous)', 'USG Doppler (Arterial)', 'USG Echocardiography'],
  Mammography: ['Screening Mammography (Bilateral)', 'Diagnostic Mammography', 'Tomosynthesis (3D Mammography)'],
  'PET-CT': ['PET-CT (Whole Body)', 'PET-CT (Brain)', 'PET-CT (Cardiac)'],
  Fluoroscopy: ['Barium Swallow', 'Barium Meal', 'Barium Enema', 'IVP (Intravenous Pyelogram)', 'HSG', 'Myelogram'],
  'Nuclear Medicine': ['Bone Scan', 'Thyroid Scan', 'Renal Scan (DTPA)', 'HIDA Scan', 'Myocardial Perfusion Scan'],
  'DEXA Scan': ['Bone Density (Spine & Hip)', 'Whole Body Composition'],
  Angiography: ['Coronary Angiography', 'Peripheral Angiography', 'Cerebral Angiography', 'Renal Angiography'],
};
/** Every examination: the hospital's own list first, and the built-in names of all other kinds. */
export function catalogue(own) {
  const list = (own || []).map(p => ({ name: p.procedureName, modality: p.modality, contrast: p.contrastRequired, preparation: p.preparationRequired, minutes: p.durationMinutes }));
  const kinds = new Set(list.map(p => p.modality));
  return [...list, ...Object.entries(BUILT_IN).filter(([kind]) => !kinds.has(kind)).flatMap(([modality, names]) => names.map(name => ({ name, modality })))];
}
export const kindsOf = list => unique([...Object.keys(BUILT_IN), ...list.map(p => p.modality)]);

const PREPARE = {
  'CT Scan': ['Ask about an allergy to contrast medium', 'Nothing to eat for 4 hours if contrast medium is given', 'Take off all metal and jewellery', 'Tell the radiologist how the kidneys work (eGFR)', 'Rule out a pregnancy'],
  MRI: ['Never with a pacemaker or a cochlear implant', 'Ask about implants, clips and metal splinters', 'Take off everything made of metal', 'Fear of narrow rooms: think of a sedation', 'Check the kidney values before gadolinium'],
  Ultrasound: ['Abdomen: nothing to eat for 6 to 8 hours', 'Pelvis: full bladder, except in an advanced pregnancy', 'Neck, thyroid and skin need no preparation', 'Doppler: no coffee or tea for 4 hours'],
  'X-Ray': ['Take off metal, jewellery and clothes with clasps', 'Cover other parts of the body with lead', 'Rule out a pregnancy', 'Explain the position and when to hold the breath'],
  Mammography: ['No deodorant, powder or lotion on this day', 'Best one week after the period', 'Ask about earlier operations and implants', 'Bring the earlier images to compare'],
  'PET-CT': ['Nothing to eat for 6 hours, water is allowed', 'No hard exercise on the day before', 'Blood sugar below 150 mg/dL before the injection', 'Diabetes: plan the insulin with the doctor', 'Rest for 60 minutes after the injection'],
  Fluoroscopy: ['Barium: nothing to eat after midnight', 'Barium enema: empty the bowel first', 'IVP: drink enough, check creatinine', 'Ask about earlier operations of the abdomen', 'Never in a pregnancy'],
  'Nuclear Medicine': ['Bone scan: drink a lot', 'Thyroid scan: stop thyroid medicines 4 to 6 weeks before', 'Kidney scan: drink enough before', 'Keep away from pregnant women and children for 24 hours'],
  'DEXA Scan': ['No calcium tablets for 24 hours', 'Not within 7 days after a contrast medium', 'No metal in the picture', 'Check the weight limit of the table'],
  Angiography: ['Nothing to eat for 4 to 6 hours', 'Check allergy to contrast medium and kidney values', 'IV line of 18 G or larger', 'Plan the blood thinners with the doctor', 'Bed rest afterwards, watch the puncture for 2 to 4 hours'],
};
PREPARE['PET Scan'] = PREPARE['PET-CT'];
export const preparation = modality => PREPARE[modality] ?? [];

// ─── Findings that cannot wait ───────────────────────────────────────────────

const CRITICAL = ['tension pneumothorax', 'pneumothorax', 'aortic dissection', 'pulmonary embolism', 'intracranial haemorrhage', 'subarachnoid haemorrhage', 'subdural haematoma', 'acute stroke', 'spinal cord compression', 'bowel perforation', 'ruptured aneurysm', 'ruptured', 'massive effusion', 'cardiac tamponade'];
const british = text => text.toLowerCase().replace(/hemorrhage/g, 'haemorrhage').replace(/hematoma/g, 'haematoma');
const DENIED = /\b(no|not|without|nor|neither|excluded?|absence of|absent|negative for|ruled? out|free of)\b/;
/** The first critical finding that a report names, unless the same part of the sentence says that it is not there. */
export function criticalWord(...texts) {
  const parts = british(texts.filter(Boolean).join('. ')).split(/[.;\n]|\b(?:but|however|although|except)\b/);
  return CRITICAL.find(word => parts.some(part => { const at = part.indexOf(word); return at >= 0 && !DENIED.test(part.slice(0, at)) && !/^\W*(is|was|are)?\s*(not|excluded|ruled out)\b/.test(part.slice(at + word.length)); })) ?? null;
}

// ─── The report ──────────────────────────────────────────────────────────────

/** The report as it is printed. words: texts of a form that is not saved yet. */
export function reportPaper(o, words = {}) {
  const r = { ...o, ...words };
  return {
    title: 'Radiology report', number: r.orderNumber,
    facts: [['Patient', personName(r.patient)], ['MRN', r.patient?.mrn], ['Age and sex', ageSex(r.patient)], ['Examination', r.procedure], ['Kind', r.modality], ['Date', fmtDateTime(r.scheduledAt ?? r.imagesArrivedAt ?? r.createdDate)], ['Asked for by', doctorName(r.referringDoctor)], ['Radiologist', doctorName(r.radiologist)], ['Technician', [r.technician, r.room].filter(Boolean).join(', ')]],
    body: html`${r.clinicalHistory && html`<h2>Clinical question</h2><p>${r.clinicalHistory}</p>`}<h2>Findings</h2><p>${r.findings || '—'}</p><h2>Impression</h2><p><b>${r.impression || '—'}</b></p>${r.recommendation && html`<h2>Recommendation</h2><p>${r.recommendation}</p>`}
      ${r.studyInstanceUid && html`<p style="margin-top:14px;color:#777;font-size:10px">Study number ${r.studyInstanceUid}</p>`}`,
    signatures: [html`${r.radiologist ? doctorName(r.radiologist) : 'Radiologist'}<br><small>${r.radiologist?.specialization ?? ''}</small>`, ...(isSigned(r) && r.approvedAt ? [html`Approved${r.approvedBy && ` by ${r.approvedBy}`}<br><small>${fmtDate(r.approvedAt)}</small>`] : [])],
    foot: place(r.status) >= 5 ? undefined : 'Not approved yet.',
  };
}

export const aiQuestion = o => v => `You are an experienced radiologist writing the impression of a report. Use only the findings that are given; do not invent anything.

Examination: ${o.procedure || 'unknown'} (${o.modality || 'unknown'}) | Priority: ${o.priority || 'ROUTINE'}
Clinical question: ${o.clinicalHistory || 'not given'}
Patient: ${ageSex(o.patient) || 'unknown'}

Findings:
${v.findings}

Respond ONLY with this JSON object. Plain text in every value, no markdown and nothing outside the JSON.
{
  "impression": "The impression of the report, clear and short, the most important point first",
  "recommendation": "What should be done next, with further imaging if it is useful, one point per line; an empty text if nothing is needed"
}`;
