import { useNavigate } from 'react-router-dom';
import { CalendarPlus, FolderHeart, Pencil, Sparkles } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { AiCard, AiLevel, useAi } from '../../components/module/Ai';
import { Badge, Button, Card, Facts, RecordShell } from '../../components/module/ui';
import { useLoad } from '../../components/module/hooks';
import { age, fmtDate, isoDate, personName, words } from '../../components/module/format';
import { withUnits } from '../../components/module/results';

/** One patient: who it is, how to reach them and who pays. */
export default function PatientRecord({ id, place, mayEdit }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const { data: p, loading, error, reload } = useLoad(`/patients/${id}`);
  const ai = useAi(), write = () => ai.ask(() => question(p));
  const expired = p?.insuranceValidityDate && p.insuranceValidityDate < isoDate();

  return (
    <RecordShell backLabel="All patients" onBack={place.close} patient={p} name={p && [p.title, personName(p)].filter(Boolean).join(' ')} loading={loading && !p} error={error} onRetry={reload}
      facts={p ? [['Phone', p.phone], ['City', p.city], ['Insurance', p.insurancePayer?.payerName ?? 'Pays cash'], ['Registered', p.createdDate && fmtDate(p.createdDate)]] : []}
      chips={p && <>{p.status !== 'ACTIVE' && <Badge>{words(p.status)}</Badge>}{p.insurancePayer && expired && <Badge tone="red">Insurance expired</Badge>}</>}
      actions={p && (
        <>
          {hasPermission('EMR_VIEW', 'OPD_VIEW') && <Button icon={Sparkles} busy={ai.busy} onClick={write}>AI summary</Button>}
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${id}`)}>Clinical record</Button>}
          {mayEdit && <Button icon={Pencil} onClick={() => place.go({ edit: 1 })}>Edit patient</Button>}
          {hasPermission('APPOINTMENTS_CREATE') && p.status !== 'DECEASED' && <Button tone="primary" icon={CalendarPlus} onClick={() => navigate(`/appointments?new=1&patient=${id}`)}>Book appointment</Button>}
        </>
      )}>
      {p && (
        <div className="gaps">
          <AiCard ai={ai} title="AI summary" busyText="Reading the record and writing the summary…" onRetry={write} lead={d => d.clinicianNote} parts={d => [
            ['Active conditions', d.activeConditions], ['Findings out of range', d.keyAbnormalFindings], ['Medicines', d.medicationRecommendations],
            ['Clinical risk', <AiLevel key="risk">{d.clinicalRisk}</AiLevel>], ['Follow-up', <AiLevel key="next">{d.followUpPriority}</AiLevel>],
          ]} />
          <div className="two even">
            <Card title="Personal details"><Facts keepEmpty items={[
              ['Full name', [p.title, personName(p)].filter(Boolean).join(' ')], ['Gender', words(p.gender)], ['Date of birth', fmtDate(p.dateOfBirth)], ['Age', age(p.dateOfBirth)],
              ['Blood group', p.bloodGroup || '—'], ['Marital status', words(p.maritalStatus)], ['Nationality', p.nationality || '—'], ['Status', words(p.status)],
            ]} /></Card>
            <Card title="Contact"><Facts keepEmpty items={[
              ['Phone', p.phone || '—'], ['Alternate number', p.alternatePhone || '—'], ['Email', p.email || '—', true],
              ['Address', [p.addressLine1, p.addressLine2, p.city, p.state, p.zipCode, p.country].filter(Boolean).join(', ') || '—', true],
            ]} /></Card>
            <Card title="Emergency contact"><Facts keepEmpty items={[['Name', p.emergencyContactName || '—'], ['Relationship', p.emergencyContactRelationship || '—'], ['Phone', p.emergencyContactPhone || '—']]} /></Card>
            <Card title="Insurance"><Facts keepEmpty items={[
              ['Insurer or payer', p.insurancePayer?.payerName ?? 'None, pays cash'], ['Policy number', p.insurancePolicyNumber || '—'], ['Member ID', p.insuranceMemberId || '—'],
              ['Valid until', p.insuranceValidityDate ? <span style={{ color: expired ? C.red : undefined }}>{fmtDate(p.insuranceValidityDate)}{expired && ', expired'}</span> : '—'],
            ]} /></Card>
          </div>
        </div>
      )}
    </RecordShell>
  );
}

/** What the AI service is asked: the latest results, visits and vital signs of this patient. */
async function question(p) {
  const [labs, scans, visits, vitals] = (await Promise.allSettled([`/lab/orders/patient/${p.id}`, `/radiology/orders/patient/${p.id}`, `/consultations/patient/${p.id}/history`, `/vitals/patient/${p.id}`].map(url => api.get(url)))).map(r => (r.status === 'fulfilled' ? r.value.data : []));
  const list = (rows, n, line, none) => rows.slice(0, n).map(line).join('\n') || none;
  const v = vitals[0];
  return `You are a senior clinician generating a structured clinical snapshot for a patient.

Patient: ${p.title} ${p.firstName} ${p.lastName}
Age/Gender: ${age(p.dateOfBirth)}, ${p.gender}
Blood Group: ${p.bloodGroup || 'Unknown'}
MRN: ${p.mrn}

Latest Vitals: ${v ? `BP: ${v.bloodPressure || 'N/A'}, Pulse: ${v.pulseRate || 'N/A'}/min, Temp: ${v.temperature || 'N/A'}°C, SpO2: ${v.spo2 || 'N/A'}%, Weight: ${v.weight || 'N/A'} kg, Chief Complaint: ${v.chiefComplaint || 'N/A'}` : 'No vitals recorded'}

Recent Consultations (last 5):
${list(visits, 5, c => `${c.consultedAt ? c.consultedAt.slice(0, 10) : ''}: Assessment: ${c.assessment || 'N/A'} — Dx: ${c.diagnosisDescription || 'N/A'} | Plan: ${c.treatmentPlan || 'N/A'}`, 'No consultation records')}

Recent Lab Results (last 10):
${list(labs, 10, o => `${o.testName} (${o.status}): ${o.result ? withUnits(o) : 'pending'} [Ref: ${o.referenceRange || 'N/A'}] ${o.remarks ? `— ${o.remarks}` : ''}`, 'No lab records')}

Recent Radiology (last 5):
${list(scans, 5, o => `${o.procedure || o.modality} (${o.status}): ${o.impression || o.findings || 'pending report'}`, 'No radiology records')}

Generate a concise clinical snapshot as JSON with exactly these fields:
{
  "activeConditions": "comma-separated list of likely active diagnoses or conditions based on the data, or 'Not determinable from available data'",
  "keyAbnormalFindings": "bulleted list of abnormal lab values or critical radiology findings",
  "clinicalRisk": "LOW / MEDIUM / HIGH with one-line reasoning",
  "medicationRecommendations": "any patterns suggesting medication monitoring or adjustment",
  "followUpPriority": "ROUTINE / URGENT / STAT with reason",
  "clinicianNote": "2-3 sentence plain-English summary for the treating physician"
}
Return only valid JSON, no markdown, no explanation.`;
}
