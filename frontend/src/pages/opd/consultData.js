// What the consultation needs: the notes, the ready texts, the medicines and the printed papers.
import { html } from '../../components/module/print';
import { HOW_LONG, amountOf, directions, directionsOf, same } from '../../components/module/rx';
import { celsius, signsText } from '../../components/module/vitals';
import { age, ageSex, doctorName, fmtDate, isoDate, matches, personName, words } from '../../components/module/format';

// ── The notes, as the server keeps them ──

const NOTES = ['subjective', 'pastMedicalHistory', 'familyHistory', 'surgicalHistory', 'objective', 'assessment', 'icd10Code', 'diagnosisDescription', 'plan', 'treatmentPlan', 'advice', 'followUpDate'];
/** The saved notes. For a new visit they start with what the nurse has asked already. */
export const notesOf = (saved, vitals, visitId) => Object.fromEntries(NOTES.map(name => [name, (saved ? saved[name] : { subjective: vitals?.appointment?.id === visitId && vitals.chiefComplaint, pastMedicalHistory: vitals?.pastMedicalHistory, familyHistory: vitals?.familyHistory }[name]) || '']));

export function rowsOf(saved) {
  try { const rows = JSON.parse(saved?.prescription || '[]'); return Array.isArray(rows) ? rows : []; } catch { return []; }
}

export const LAB_DONE = ['APPROVED', 'RELEASED'], SCAN_DONE = ['REPORTED', 'VERIFIED', 'APPROVED', 'DELIVERED'];

/** Texts that are the same for many patients, added to a field with one press. */
export const READY = {
  objective: [
    ['Normal', 'Patient is conscious, cooperative, and well-oriented to time, place, and person. No pallor, icterus, cyanosis, clubbing, or lymphadenopathy. Edema absent. Tongue clean and moist.'],
    ['Fever', 'Patient appears unwell, febrile, and mildly dehydrated. Tachycardic. Warm to touch. No signs of meningism. Throat mildly congested.'],
  ],
  assessment: [
    ['Heart', 'CVS: S1 S2 heard, no murmurs. JVP not raised. Peripheral pulses normal and equal bilaterally. No pedal edema.'],
    ['Lungs', 'RS: Equal air entry bilaterally. No added sounds (no wheeze, no crepts). Percussion note resonant bilaterally.'],
    ['Abdomen', 'P/A: Abdomen soft, non-tender. No guarding or rigidity. No organomegaly. Bowel sounds present and normal.'],
    ['Nerves', 'CNS: Conscious, oriented to time/place/person. Higher mental functions intact. Cranial nerves II–XII intact. Motor and sensory exam normal. Reflexes normal and equal bilaterally. Plantars flexor.'],
    ['Joints', 'MSK: Normal range of movement in all joints. No swelling, tenderness, or deformity. Muscle tone and power normal.'],
  ],
};

// ── Orders ──

export const PROCEDURES = ['Nebulization', 'IV Cannulation', 'Urinary Catheterization', 'Nasogastric Tube Insertion', 'ECG Monitoring', 'Pulse Oximetry Monitoring', 'Blood Transfusion', 'Wound Dressing', 'Pleural Tap', 'Ascitic Tap', 'Lumbar Puncture'];
export const ORDER_PRIORITIES = [['ROUTINE', 'Routine'], ['URGENT', 'Urgent'], ['STAT', 'STAT']];

/** New orders of a visit stay in this browser window until they are sent, and so do the names of those that were sent. */
export function keptOrders(visitId) {
  try { const kept = JSON.parse(sessionStorage.getItem(`orders_${visitId}`)); return { list: Array.isArray(kept?.list) ? kept.list : [], labs: kept?.labs ?? kept?.labSent ?? [], scans: kept?.scans ?? kept?.radSent ?? [] }; } catch { return { list: [], labs: [], scans: [] }; }
}
export function keepOrders(visitId, orders) {
  if (Object.values(orders).some(x => x.length)) sessionStorage.setItem(`orders_${visitId}`, JSON.stringify(orders));
  else sessionStorage.removeItem(`orders_${visitId}`);
}

// ── Prescription, line by line from a text ──

const SHORT = {
  OD: 'Once daily (OD)', BD: 'Twice daily (BD)', BID: 'Twice daily (BD)', TDS: 'Three times daily (TID)', TID: 'Three times daily (TID)', QID: 'Four times daily (QID)', QDS: 'Four times daily (QID)', Q6H: 'Every 6 hours (Q6H)', Q8H: 'Every 8 hours (Q8H)', Q12H: 'Every 12 hours (Q12H)',
  HS: 'At bedtime (HS)', SOS: 'As needed (SOS/PRN)', PRN: 'As needed (SOS/PRN)', AC: 'Before meals (AC)', PC: 'After meals (PC)', STAT: 'Stat (immediately)',
};
const FORM = /^(?:tab(?:let)?s?|cap(?:sule)?s?|syr(?:up)?|inj(?:ection)?|oint(?:ment)?|drops?|susp(?:ension)?|cream|gel|patch|inhaler|iv\s*fluids?)\b\.?\s*/i;
const OFTEN = /\b(OD|BD|BID|TDS|TID|QID|QDS|Q6H|Q8H|Q12H|HS|SOS|PRN|AC|PC|STAT)\b/i, LONG = /(\d+\s*(?:days?|weeks?|months?)|ongoing|till\s*review)/i;
const DOSE = /(\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|IU|units?|mmol)(?:\/\w+)?)/i, AMOUNT = /(\d+\s*(?:tablet|tab|capsule|cap|puff|drop|ml|unit|sachet|patch)s?(?:\(s\))?)/i;

/** "Tab. Paracetamol 500mg - 1 tablet(s) TID x 5 days", line by line, as rows. A medicine that is on our list under that name is linked, all others are chosen by hand. */
export function rowsFromText(text, reason, medicines) {
  return String(text || '').split('\n').map(line => {
    const clean = line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim().replace(FORM, '');
    const often = SHORT[clean.match(OFTEN)?.[1].toUpperCase()] ?? '', found = clean.match(LONG)?.[1].toLowerCase().replace(/\s+/g, ' ') ?? '';
    const strength = clean.match(DOSE)?.[1].trim() ?? '';
    const name = clean.split(/\s[-–—]\s/)[0].replace(DOSE, '').replace(AMOUNT, '').replace(OFTEN, '').replace(LONG, '').replace(/\s+(?:[x×]|for|IV|IM|SC|PO|oral)(?=\s|$)/gi, '').replace(/\s{2,}/g, ' ').trim().replace(/[,;.]+$/, '');
    if (!name) return null;
    const plain = x => String(x || '').toLowerCase().replace(/\s/g, '');
    const known = medicines.find(m => same(m.medicineName, name) && (!strength || plain(m.strength) === plain(strength))) ?? medicines.find(m => same(m.genericName, name) && strength && plain(m.strength) === plain(strength));
    const row = { drugName: known?.medicineName ?? name, strength: known?.strength || strength, quantity: '', directions: directions(often, HOW_LONG.find(x => same(x, found)) ?? found), indication: reason || '', medicineId: known?.id ?? '' };
    return { ...row, quantity: String(amountOf(row) ?? '') };
  }).filter(Boolean);
}

export const rowText = row => { const { often, long } = directionsOf(row); return [[row.drugName, row.strength && !row.drugName.includes(row.strength) && row.strength].filter(Boolean).join(' '), often, long && `for ${long}`].filter(Boolean).join(', '); };

/** A visit in the past, found by any word of its notes. */
export const fitsNote = (search, c) => matches(search, c.diagnosisDescription, c.icd10Code, c.subjective, doctorName(c.doctor), fmtDate(c.consultedAt));

// ── Papers ──

const section = (title, ...lines) => { const shown = lines.filter(Boolean); return shown.length > 0 && html`<h2>${title}</h2>${shown.map(x => (typeof x === 'string' ? html`<p>${x}</p>` : x))}`; };
const medicineTable = rows => (rows.length ? html`<table><thead><tr><th>#</th><th>Medicine</th><th>Strength</th><th>Quantity</th><th>How often</th><th>How long</th><th>For</th></tr></thead><tbody>${rows.map((r, i) => { const { often, long } = directionsOf(r); return html`<tr><td>${i + 1}</td><td><b>${r.drugName}</b></td><td>${r.strength}</td><td>${r.quantity}</td><td>${often}</td><td>${long}</td><td>${r.indication}</td></tr>`; })}</tbody></table>` : html`<p>No medicines prescribed.</p>`);

/** The three papers of a visit. */
export function papers({ visit, notes, vitals, rows }) {
  const p = visit.patient, written = rows.filter(r => r.drugName), doctor = doctorName(visit.doctor);
  const facts = [['Patient', [p.title, personName(p)].filter(Boolean).join(' ')], ['Age and sex', ageSex(p)], ['MRN', p.mrn], ['Date of birth', fmtDate(p.dateOfBirth)], ['Blood group', p.bloodGroup], ['Doctor', doctor], ['Department', visit.department?.name], ['Date', fmtDate(visit.appointmentDate ?? isoDate())], ['Visit', words(visit.visitType)]];
  const diagnosis = [notes.diagnosisDescription, notes.icd10Code && `(${notes.icd10Code})`].filter(Boolean).join(' '), number = visit.appointmentNumber, signatures = [`${doctor}, signature and stamp`];
  const back = notes.followUpDate && `Please come back on ${fmtDate(notes.followUpDate)}, or earlier if the symptoms get worse.`;
  const signs = vitals && signsText(vitals);
  const body = medicines => html`
    ${section('Complaint', vitals?.chiefComplaint !== notes.subjective && vitals?.chiefComplaint, notes.subjective)}
    ${section('History', notes.pastMedicalHistory && `Past illnesses: ${notes.pastMedicalHistory}`, notes.surgicalHistory && `Operations: ${notes.surgicalHistory}`, notes.familyHistory && `Family: ${notes.familyHistory}`, vitals?.allergies && `Allergies: ${vitals.allergies}`)}
    ${section('Examination', signs, notes.objective, notes.assessment)}
    ${section('Diagnosis', diagnosis, notes.plan)}
    ${section('Treatment', notes.treatmentPlan)}
    <h2>${medicines}</h2>${medicineTable(written)}
    ${section('Advice', notes.advice)}
    ${section('Follow-up', back)}`;
  return [
    { key: 'summary', label: 'Visit summary', doc: { title: 'Visit summary', number, facts, body: body('Prescription'), signatures } },
    { key: 'prescription', label: 'Prescription', doc: { title: 'Prescription', number, facts, signatures, foot: 'This prescription is valid for 30 days from the date of issue.', body: html`
      ${section('Diagnosis', diagnosis)}
      <h2>Medicines</h2>${medicineTable(written)}
      ${section('Instructions', notes.treatmentPlan, notes.advice)}
      ${section('Follow-up', back)}` } },
    { key: 'discharge', label: 'Discharge summary', doc: { title: 'Discharge Summary', number, facts, body: body('Medicines to take at home'), signatures } },
  ];
}

// ── The question for the AI service ──

export const question = ({ patient: p, notes, vitals: v, past, allergies }) => {
  const or = (value, none = 'N/A', unit = '') => (value === null || value === undefined || value === '' ? none : `${value}${unit}`);
  return `You are a clinical decision support AI assisting a doctor in an OPD consultation. Analyze the following patient data and provide structured suggestions.

PATIENT:
- Age: ${age(p.dateOfBirth) ?? '?'}, Gender: ${p.gender || '?'}, Blood Group: ${p.bloodGroup || '?'}

VITALS:
- Temperature: ${v?.temperature ? `${celsius(v.temperature)}°C` : 'N/A'}
- Pulse Rate: ${or(v?.pulseRate, 'N/A', ' bpm')}
- Blood Pressure: ${or(v?.bloodPressure)}
- SpO2: ${or(v?.spo2, 'N/A', '%')}
- Respiration Rate: ${or(v?.respirationRate, 'N/A', '/min')}
- Blood Sugar: ${or(v?.bloodSugar, 'N/A', ' mg/dL')}
- BMI: ${or(v?.bmi)}
- Pain Score: ${or(v?.painScore, 'N/A', '/10')}
- Risk Assessment: ${or(v?.riskAssessment)}

PRESENTING COMPLAINT:
- Chief Complaint: ${notes.subjective || v?.chiefComplaint || 'Not provided'}
- Symptom Duration: ${or(v?.symptomDuration, 'Not recorded')}
- Onset: ${or(v?.symptomOnset, 'Not recorded')}
- Associated Symptoms: ${or(v?.associatedSymptoms, 'None reported')}

ALLERGIES: ${allergies ? allergies.join(', ') || 'None on record' : or(v?.allergies, 'Not known')}

HISTORY:
- Past Medical History: ${notes.pastMedicalHistory || v?.pastMedicalHistory || 'None'}
- Current Medications: ${or(v?.currentMedications, 'None')}
- Family History: ${notes.familyHistory || v?.familyHistory || 'None'}
- Surgical History: ${notes.surgicalHistory || 'None'}
- Smoking: ${or(v?.smokingStatus, 'Not recorded')}
- Alcohol: ${or(v?.alcoholUse, 'Not recorded')}

EXAMINATION FINDINGS:
- General Examination: ${notes.objective || 'Not recorded'}
- Systemic Findings: ${notes.assessment || 'Not recorded'}

PREVIOUS DIAGNOSES: ${past.slice(0, 3).map(c => c.diagnosisDescription).filter(Boolean).join('; ') || 'None'}

IMPORTANT INSTRUCTIONS:
- Always provide your best clinical assessment based on available data — never return "Incomplete data" as a diagnosis.
- Use the vitals and any available information to give a probable diagnosis. If data is limited, state the most likely cause given the abnormal findings.
- Every field in the JSON MUST be filled. "differentials" must have at least 2 entries. "prescription" must suggest at least one medication relevant to the likely diagnosis.
- Respond ONLY with the JSON object below — no markdown, no explanation, no text outside the JSON.

{
  "primaryDiagnosis": "Most likely diagnosis based on all available data",
  "icd10Code": "ICD-10 code e.g. J06.9",
  "differentials": ["Second most likely diagnosis", "Third possibility", "Fourth possibility"],
  "urgency": "ROUTINE or URGENT or EMERGENCY",
  "examinationFindings": "Brief summary of key positive and negative clinical findings from the examination data provided",
  "recommendedTests": ["Specific test 1", "Specific test 2", "Specific test 3"],
  "prescription": "Tab. MedicineName DoseMg - N tablet(s) FREQUENCY x DURATION\\nTab. NextMedicine DoseMg - N tablet(s) FREQUENCY x DURATION",
  "treatmentPlan": "Specific treatment plan with procedures and follow-up",
  "advice": "Specific patient advice and lifestyle instructions",
  "redFlags": ["Specific warning sign 1", "Specific warning sign 2"]
}`;
};

/** The notes with the suggestion in them. What the suggestion leaves open stays as it was. */
export const withSuggestion = (notes, s) => ({
  ...notes,
  icd10Code: (s.icd10Code || notes.icd10Code).slice(0, 20), diagnosisDescription: (s.primaryDiagnosis || notes.diagnosisDescription).slice(0, 255), advice: (s.advice || notes.advice).slice(0, 255),
  plan: [s.primaryDiagnosis && `Primary: ${s.primaryDiagnosis}`, s.differentials?.length && `Differentials: ${s.differentials.join(', ')}`, s.examinationFindings && `Examination: ${s.examinationFindings}`, s.redFlags?.length && `Watch for: ${s.redFlags.join(', ')}`].filter(Boolean).join('\n') || notes.plan,
  treatmentPlan: [s.treatmentPlan, s.recommendedTests?.length && `Tests: ${s.recommendedTests.join(', ')}`].filter(Boolean).join('\n') || notes.treatmentPlan,
});
