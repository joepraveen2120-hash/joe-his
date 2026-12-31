import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, Facts, Modal, Note, Spinner } from '../../components/module/ui';
import Form from '../../components/module/Form';
import { DIAGNOSES, fillFromCode } from '../../components/module/codes';
import { useLoad, useSave } from '../../components/module/hooks';
import { fmtDate, fmtDateTime, fmtWhen, isoDate, options, personName, words } from '../../components/module/format';
import { Records } from './WardCare';
import { Drafted } from './StayNotes';
import { requestFacts, requestFields, requestTags } from '../ot/steps';
import { ENDINGS, inHouse, summaryQuestion } from './stayData';

// ─── Operations ──────────────────────────────────────────────────────────────

export function Operations({ id, requests, may, onSaved }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const doctors = useLoad(may ? '/doctors/active' : null);
  const { busy, save } = useSave();
  return (
    <Records title="Ask for an operation" heading="OT Requests" sub="The operation theatre plans the date and the room." button="Ask for an operation" may={may} count={requests.length} empty="No operation was asked for."
      form={close => (
        <Form draftKey="operation" columns={3} busy={busy} submitLabel="Send to the theatre" onCancel={close} initial={{ requestDate: isoDate(), priority: 'ELECTIVE' }}
          onSubmit={async body => { const done = await save('post', `/ot/${id}/request`, body, 'Request sent to the operation theatre'); if (done) { onSaved(); close?.(); } return done; }}
          fields={requestFields({ doctors: doctors.data })} />
      )}>
      {requests.map(o => (
        <Card key={o.id} title={o.proposedProcedure || 'Operation'} sub={o.requestNumber} action={<span style={{ display: 'flex', gap: 6 }}>{requestTags(o).filter(Boolean).map(([text, tone]) => <Badge key={text} tone={tone ?? 'gray'}>{text}</Badge>)}</span>}>
          <Facts columns={3} items={requestFacts(o)} />
          {hasPermission('OT_VIEW') && <Button small style={{ marginTop: 14 }} onClick={() => navigate(`/ot?id=${id}`)}>Open in the theatre <ArrowRight size={15} /></Button>}
        </Card>
      ))}
    </Records>
  );
}

// ─── Discharge ───────────────────────────────────────────────────────────────

const TEXTS = [
  ['chiefPresentingComplaints', 'Complaints on admission', 3], ['hospitalCourse', 'Course in the hospital', 5], ['finalDiagnosis', 'Final diagnosis', 2], ['significantFindings', 'Important findings', 2], ['proceduresPerformed', 'Procedures and operations', 3],
  ['medicationsOnDischarge', 'Medicines to take at home', 3], ['followUpInstructions', 'Follow-up', 2], ['dietaryAdvice', 'Diet', 2], ['activityRestrictions', 'Activity and rest', 2], ['returnToHospitalWarnings', 'When to come back at once', 2],
];
const CONDITIONS = options(['STABLE', 'IMPROVED', 'UNCHANGED', 'DETERIORATED', 'EXPIRED']);

export function Discharge({ id, stay, may, onDone, record }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const summary = useLoad(`/ipd/${id}/discharge-summary`), cases = useLoad(inHouse(stay) && hasPermission('DISCHARGE_VIEW') ? '/discharges' : null);
  const { busy, save } = useSave();
  const [asking, setAsking] = useState(null);  // { body, resolve }
  if (summary.loading && !summary.data) return <Spinner />;
  const s = summary.data || null, running = (cases.data || []).map(r => r.case).find(c => c.admission?.id === id && c.status === 'IN_PROGRESS');

  if (!inHouse(stay)) return (
    <Card title="Discharge summary" sub={`Left ${fmtDateTime(stay.dischargeDate)}`} action={<Badge tone={stay.dischargeType === 'EXPIRED' ? 'gray' : 'green'}>{ENDINGS.find(e => e.value === stay.dischargeType)?.label ?? words(stay.dischargeType || 'Discharged')}</Badge>}>
      {s ? <Facts items={[['Condition', words(s.conditionAtDischarge)], ['ICD-10', s.icd10Code], ['Follow-up on', s.followUpDate && fmtDate(s.followUpDate)], ...TEXTS.map(([name, label]) => [label, s[name], true]), ['More notes', s.additionalNotes, true]]} />
        : <Facts items={[['Final diagnosis', stay.finalDiagnosis, true], ['Summary', 'No summary was written in the ward.', true]]} />}
    </Card>
  );

  // The page asks once more before the bed is given free
  const ask = body => new Promise(resolve => setAsking({ body, resolve }));
  const answer = async yes => {
    const { body, resolve } = asking;
    const done = yes && await save('post', `/ipd/${id}/discharge-summary`, { ...body, generatedBy: s?.generatedBy ?? 'MANUAL' }, `${personName(stay.patient)} is discharged`);
    setAsking(null);
    resolve(done);
    if (done) onDone();
  };

  return (
    <div className="gaps">
      {running ? (
        <Note icon={LogOut} style={{ margin: 0 }}>
          <strong>A discharge is under way{running.caseNumber ? ` (${running.caseNumber})` : ''}.</strong> The departments give their clearance there, and the summary is part of it.
          <div style={{ marginTop: 10 }}><Button small onClick={() => navigate(`/discharge?id=${running.id}`)}>Open the discharge <ArrowRight size={15} /></Button></div>
        </Note>
      ) : (
        <>
          {hasPermission('DISCHARGE_CREATE') && <Note icon={LogOut} style={{ margin: 0 }}>This page discharges the patient at once. To collect the clearances of billing, pharmacy and the ward first, start the discharge in the Discharge menu. <button type="button" className="link" onClick={() => navigate('/discharge')}>Go there</button></Note>}
          <Card title="Discharge summary" sub={may ? 'Saving it discharges the patient and gives the bed free.' : undefined}>
            <Drafted names={TEXTS.map(([name, label]) => [name, label])} question={() => summaryQuestion(record)} button="Draft with AI" title="Draft of the discharge summary" draftKey="discharge" columns={4} busy={busy} disabled={!may} submitLabel="Discharge patient" submitTone="danger" submitIcon={LogOut}
              initial={{ dischargeType: 'REGULAR', conditionAtDischarge: 'STABLE', ...s }} change={fillFromCode('icd10Code', 'finalDiagnosis')} onSubmit={ask}
              fields={[
                { name: 'dischargeType', label: 'How the stay ends', type: 'select', required: true, options: ENDINGS }, { name: 'conditionAtDischarge', label: 'Condition', type: 'select', required: true, options: CONDITIONS },
                { name: 'icd10Code', label: 'ICD-10 code', suggestions: DIAGNOSES, placeholder: 'e.g. J18.9' }, { name: 'followUpDate', label: 'Follow-up on', type: 'date', min: isoDate() },
                ...TEXTS.map(([name, label, rows]) => ({ name, label, type: 'textarea', rows, required: name === 'finalDiagnosis', span: rows > 2 ? 'all' : 2 })), { name: 'additionalNotes', label: 'More notes', type: 'textarea', rows: 2 },
              ]} />
          </Card>
        </>
      )}
      {asking && (
        <Modal title={`Discharge ${personName(stay.patient)}?`} width={470} onClose={() => answer(false)} footer={<><Button onClick={() => answer(false)}>Not yet</Button><Button tone="danger" icon={LogOut} busy={busy} onClick={() => answer(true)}>Yes, discharge</Button></>}>
          <p style={{ margin: 0 }}>The stay {stay.admissionNumber}, running since {fmtWhen(stay.admissionDate)}, ends now, and bed {stay.bed?.bedNumber ?? '—'} is free for the next patient. This cannot be undone.</p>
        </Modal>
      )}
    </div>
  );
}
