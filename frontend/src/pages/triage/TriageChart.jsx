import { useState } from 'react';
import { ClipboardCheck, Sparkles } from 'lucide-react';
import { AiCard, AiLevel, useAi } from '../../components/module/Ai';
import Form from '../../components/module/Form';
import { ResultRow } from '../../components/module/charts';
import { Badge, Button, Card, Empty, Facts, Note, RecordShell } from '../../components/module/ui';
import { AllergyChip, useAllergies } from '../../components/module/care';
import { useLoad, useSave } from '../../components/module/hooks';
import { age, doctorName, fmtDateTime, options, personName, words } from '../../components/module/format';
import { RISKS, RISK_TONE, bmiOf, bmiWord, celsius, painWord, riskOf, riskText, signRows } from '../../components/module/vitals';
import { Urgent, VisitStatus, clock } from '../appointment/visitData';

const number = (name, label, unit, example, min, max, whole) => ({ name, label, unit, type: 'number', placeholder: `e.g. ${example}`, min, max, check: value => (whole && !Number.isInteger(Number(value)) ? 'Enter a whole number' : null) });
const FIELDS = [
  { type: 'heading', label: 'Measurements' },
  number('height', 'Height', 'cm', 170, 20, 250), number('weight', 'Weight', 'kg', 70, 0.3, 400), { name: 'bmi', label: 'BMI', type: 'number', placeholder: 'Worked out', hint: v => bmiWord(v.bmi) },
  { ...number('temperature', 'Temperature', '°C', '37.0'), check: v => (celsius(Number(v)) < 25 || celsius(Number(v)) > 45 ? 'Please check this temperature' : null), hint: v => (v.temperature > 50 ? `${v.temperature} °F is ${celsius(Number(v.temperature))} °C` : null) },
  number('pulseRate', 'Pulse', '/min', 72, 0, 300, true), number('respirationRate', 'Breaths', '/min', 16, 0, 100, true),
  { name: 'bloodPressure', label: 'Blood pressure', unit: 'mmHg', placeholder: 'e.g. 120/80', check: v => (/^\s*\d{2,3}\s*\/\s*\d{2,3}\s*$/.test(v) ? null : 'Write it as 120/80') },
  number('spo2', 'Oxygen (SpO₂)', '%', 98, 0, 100, true), number('bloodSugar', 'Blood sugar', 'mg/dL', 110, 5, 2000),
  { name: 'painScore', label: 'Pain, from 0 for none to 10 for the worst', type: 'choice', numeric: true, options: Array.from({ length: 11 }, (_, i) => i), hint: v => painWord(v.painScore) },
  { type: 'heading', label: 'Complaint' },
  { name: 'chiefComplaint', label: 'Chief complaint', type: 'textarea', placeholder: 'What brings the patient here' }, { name: 'associatedSymptoms', label: 'Other symptoms', type: 'textarea', rows: 2, placeholder: 'e.g. fever, cough, nausea, headache' },
  { name: 'symptomDuration', label: 'Since when', placeholder: 'e.g. 3 days' }, { name: 'symptomOnset', label: 'How it began', type: 'select', options: ['Sudden', 'Gradual', 'Intermittent', 'Progressive'] }, { name: 'allergies', label: 'Known allergies', placeholder: 'NKDA if none' },
  { type: 'heading', label: 'History' },
  { name: 'pastMedicalHistory', label: 'Past illnesses', type: 'textarea', rows: 2, placeholder: 'e.g. diabetes, high blood pressure, asthma' }, { name: 'currentMedications', label: 'Medicines taken now', type: 'textarea', rows: 2, placeholder: 'e.g. Metformin 500 mg twice a day' },
  { name: 'familyHistory', label: 'Family history', placeholder: 'e.g. father: diabetes' }, { name: 'smokingStatus', label: 'Smoking', type: 'select', options: ['Never', 'Ex-smoker', 'Current smoker'] }, { name: 'alcoholUse', label: 'Alcohol', type: 'select', options: ['None', 'Occasional', 'Regular'] },
  { type: 'heading', label: 'Risk' },
  { name: 'riskAssessment', label: 'Worked out from the vital signs. Choose another one if you judge it differently.', type: 'choice', required: true, options: options(RISKS) },
];
const MEASURED = ['height', 'weight', 'bmi', 'temperature', 'pulseRate', 'respirationRate', 'bloodPressure', 'spo2', 'bloodSugar', 'painScore'];

/** The vital signs of one visit: the form on the left, what the numbers mean on the right. */
export default function TriageChart({ id, visits, place, maySave }) {
  // A visit of another day is not in the list after the page was loaded again
  const near = visits.data?.find(a => a.id === id), all = useLoad(visits.data && !near ? '/appointments' : null);
  const visit = near ?? all.data?.find(a => a.id === id), patient = visit?.patient;
  const saved = useLoad(`/vitals/appointment/${id}`), history = useLoad(patient ? `/vitals/patient/${patient.id}` : null);
  const { busy, save } = useSave(), allergies = useAllergies(patient?.id);
  const [typed, setTyped] = useState(null);
  const ai = useAi();

  const old = saved.data || null, values = typed ?? old ?? {};
  const open = maySave && visit && ['CHECKED_IN', 'IN_PROGRESS'].includes(visit.status);
  const before = (history.data || []).find(v => v.appointment?.id !== id && (!old || v.recordedAt < old.recordedAt));
  const rows = signRows(values, before, patient), risk = values.riskAssessment || (rows.length ? riskOf(values, patient) : '');
  const assess = () => ai.ask(question(patient, values));

  const change = (next, name) => {
    const more = {};
    if (name === 'height' || name === 'weight') more.bmi = String(bmiOf(next.height, next.weight) ?? next.bmi);
    if (MEASURED.includes(name)) more.riskAssessment = riskOf({ ...next, ...more }, patient);
    setTyped({ ...next, ...more });
    return more;
  };
  const submit = async body => {
    const done = await save('post', '/vitals', { ...body, temperature: body.temperature && celsius(body.temperature), bloodPressure: body.bloodPressure?.replace(/\s/g, ''), patientId: patient.id, appointmentId: id }, `Vital signs saved. ${personName(patient)} can go to the doctor.`);
    if (done) place.close();
    return done;
  };

  return (
    <RecordShell backLabel="All triage patients" onBack={place.close} patient={patient} about={visit?.appointmentNumber} loading={(visits.loading && !visits.data) || all.loading || saved.loading} error={visits.error || all.error || saved.error || (all.data && !visit ? 'This visit was not found.' : '')} onRetry={saved.reload}
      chips={visit && <><VisitStatus status={visit.status} /><Urgent priority={visit.priority} />{risk && <Badge tone={RISK_TONE[risk]}>{riskText(risk)}</Badge>}<AllergyChip list={allergies} /></>}
      facts={visit ? [['Token', visit.tokenNumber], ['Doctor', doctorName(visit.doctor)], ['Department', visit.department?.name], ['Booked for', clock(visit.appointmentTime)], ['Came', visit.arrivalTime && clock(visit.arrivalTime)], ['Reason', visit.reasonForVisit]] : []}>
      {visit && (
        <div className="two" style={{ alignItems: 'start' }}>
          {open ? (
            <Card title={old ? 'Change the vital signs' : 'Take the vital signs'} sub={old && `Last saved on ${fmtDateTime(old.recordedAt)}`}>
              <Form columns={3} keep draftKey="vitals" busy={busy} fields={FIELDS} initial={old ? { ...old, riskAssessment: old.riskAssessment || riskOf(old, patient) } : { riskAssessment: 'LOW', chiefComplaint: visit.reasonForVisit }} change={change} onSubmit={submit} onCancel={place.close} submitTone="primary" submitIcon={ClipboardCheck} submitLabel="Save and send to doctor" />
            </Card>
          ) : (
            <div className="gaps">
              {!old && <Note tone="gray">No vital signs were taken at this visit.</Note>}
              {old && <Card title="Complaint" sub={`Saved on ${fmtDateTime(old.recordedAt)}`}><Facts items={[['Chief complaint', old.chiefComplaint, true], ['Other symptoms', old.associatedSymptoms, true], ['Since when', old.symptomDuration], ['How it began', old.symptomOnset], ['Known allergies', old.allergies], ['Pain', old.painScore !== null && `${old.painScore} of 10, ${painWord(old.painScore).toLowerCase()}`]]} /></Card>}
              {old && <Card title="History"><Facts items={[['Past illnesses', old.pastMedicalHistory, true], ['Medicines taken now', old.currentMedications, true], ['Family history', old.familyHistory], ['Smoking', old.smokingStatus], ['Alcohol', old.alcoholUse], ['Height and weight', [old.height && `${old.height} cm`, old.weight && `${old.weight} kg`].filter(Boolean).join(', ')]]} /></Card>}
            </div>
          )}
          <div className="gaps">
            <Card title="Vital signs" sub={rows.length ? (before ? 'With the normal range and the reading of the last visit' : 'With the normal range of an adult') : undefined} action={risk && rows.length > 0 && <Badge tone={RISK_TONE[risk]}>{riskText(risk)}</Badge>}>
              {rows.length ? <div className="results">{rows.map(r => <ResultRow key={r.name} {...r} first="" />)}</div> : <Empty>The values appear here with their normal range.</Empty>}
            </Card>
            {ai.data || ai.busy || ai.error ? (
              <AiCard ai={ai} title="AI assessment" busyText="Assessing the patient…" onRetry={assess} onClose={ai.clear} width={200} parts={d => [
                ['Priority', <AiLevel key="p">{`${d.triagePriority || ''} ${d.priorityReason || ''}`}</AiLevel>], ['Urgency', d.urgency && words(d.urgency)], ['Impression', d.clinicalImpression], ['Also possible', d.differentials],
                ['Do now', d.immediateActions], ['Watch for', d.warningSigns], ['Suggested tests', d.recommendedInvestigations],
              ]} />
            ) : maySave && (
              <Card icon={Sparkles} title="AI assessment" sub={values.chiefComplaint || visit.reasonForVisit ? 'Suggests a priority and what to watch for.' : 'Write down the complaint first.'} action={<Button small disabled={!(values.chiefComplaint || visit.reasonForVisit)} onClick={assess}>Assess</Button>} />
            )}
          </div>
        </div>
      )}
    </RecordShell>
  );
}

const question = (p, v) => `You are a clinical triage AI assistant. Assess this patient and respond ONLY with a valid JSON object matching the schema exactly.

Patient: ${personName(p)}, Age: ${age(p.dateOfBirth) ?? 'Unknown'}
Chief Complaint: ${v.chiefComplaint || 'Not provided'}
Symptom Duration: ${v.symptomDuration || 'Not specified'}
Vitals:
- Temperature: ${v.temperature ? `${celsius(Number(v.temperature))} °C` : 'Not recorded'}
- Pulse Rate: ${v.pulseRate ? `${v.pulseRate} bpm` : 'Not recorded'}
- Respiration Rate: ${v.respirationRate ? `${v.respirationRate} breaths/min` : 'Not recorded'}
- Blood Pressure: ${v.bloodPressure || 'Not recorded'}
- SpO2: ${v.spo2 ? `${v.spo2}%` : 'Not recorded'}
- Blood Sugar: ${v.bloodSugar ? `${v.bloodSugar} mg/dL` : 'Not recorded'}
- Pain Score: ${v.painScore !== '' && v.painScore !== null && v.painScore !== undefined ? `${v.painScore}/10` : 'Not assessed'}
Known Allergies: ${v.allergies || 'None reported'}
Past Medical History: ${v.pastMedicalHistory || 'None reported'}

Respond ONLY with this JSON (no markdown, no explanation):
{
  "triagePriority": "P1 or P2 or P3",
  "priorityReason": "One sentence why this priority",
  "clinicalImpression": "Likely diagnosis/condition based on vitals and complaint",
  "differentials": ["Differential 1", "Differential 2", "Differential 3"],
  "immediateActions": ["Action 1", "Action 2"],
  "warningSigns": ["Sign 1", "Sign 2"],
  "recommendedInvestigations": ["Test 1", "Test 2"],
  "urgency": "ROUTINE or URGENT or IMMEDIATE"
}`;
