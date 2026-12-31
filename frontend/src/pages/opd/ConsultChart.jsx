import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, FolderHeart, Lock, Save } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Note, RecordShell } from '../../components/module/ui';
import { useLoad, useNotify, useSave } from '../../components/module/hooks';
import { useAi } from '../../components/module/Ai';
import { doctorName, fmtWhen, personName, plural, words } from '../../components/module/format';
import { AllergyChip, useAllergies } from '../../components/module/care';
import { RISK_TONE, riskText } from '../../components/module/vitals';
import { Urgent, VisitStatus, clock } from '../appointment/visitData';
import { medicineOf } from '../../components/module/rx';
import { LAB_DONE, SCAN_DONE, keepOrders, keptOrders, notesOf, question, rowsFromText, rowsOf, withSuggestion } from './consultData';
import ConsultSummary from './ConsultSummary';
import { Assessment, Examination, History, Plan } from './ConsultNotes';
import { Documents, Orders, Prescription } from './ConsultOrders';

/** One visit: what is known about the patient, the notes of the doctor, orders and prescription. Everything is saved with one button. */
export default function ConsultChart({ id, near, ready, place, mayWrite, onChange }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate(), notify = useNotify();
  // A visit of another day is only in the long list
  const long = useLoad(!near && ready ? '/consultations/history' : null);
  const visit = near ?? long.data?.find(a => a.id === id), p = visit?.patient;
  const saved = useLoad(`/consultations/appointment/${id}`), vitals = useLoad(p ? `/consultations/patient/${p.id}/vitals` : null), past = useLoad(p ? `/consultations/patient/${p.id}/history` : null);
  const labs = useLoad(p ? `/lab/orders/patient/${p.id}` : null), scans = useLoad(p ? `/radiology/orders/patient/${p.id}` : null);
  const medicines = useLoad('/medicines/active'), examinations = useLoad('/radiology/procedures');
  const { busy, save } = useSave();
  const ai = useAi();
  const [typed, setTyped] = useState(null);  // notes and medicines that are not saved yet
  const [orders, setOrders] = useState(() => keptOrders(id));
  useEffect(() => keepOrders(id, orders), [id, orders]);

  // Opening the visit starts it
  const started = useRef(false), come = mayWrite && visit?.status === 'CHECKED_IN';
  useEffect(() => { if (come && !started.current) { started.current = true; api.patch(`/appointments/${id}/status?status=IN_PROGRESS`).then(onChange, () => {}); } }, [come, id, onChange]);

  // Results of what was ordered at this visit come in while the doctor writes
  const open = (list, names, name, done) => (list.data || []).filter(o => names.includes(o[name]) && !done.includes(o.status)).map(o => o[name]);
  const waiting = [...open(labs, orders.labs, 'testName', LAB_DONE), ...open(scans, orders.scans, 'procedure', SCAN_DONE)];
  const asked = orders.labs.length + orders.scans.length > 0, { reload: renewLabs } = labs, { reload: renewScans } = scans;
  useEffect(() => { if (!asked) return undefined; const timer = setInterval(() => { renewLabs(); renewScans(); }, 30000); return () => clearInterval(timer); }, [asked, renewLabs, renewScans]);

  const old = saved.data || null, signs = vitals.data || null, allergies = useAllergies(p?.id, 0, signs?.allergies);
  const notes = typed?.notes ?? notesOf(old, signs, id), rows = typed?.rows ?? rowsOf(old);
  const admitted = old?.outcome === 'ADMITTED_TO_IPD', done = old?.status === 'COMPLETED', mayEdit = mayWrite && !admitted;
  const setNotes = changes => setTyped({ notes: { ...notes, ...changes }, rows }), setNote = (name, value) => setNotes({ [name]: value });
  const setRows = next => setTyped({ notes, rows: next });
  const section = place.section || 'summary', go = place.setSection;

  const send = async status => {
    const written = rows.filter(r => r.drugName), strange = written.filter(r => !medicineOf(r, medicines.data || []));
    if (medicines.data && strange.length) { go('prescription'); notify(`Choose ${strange.map(r => r.drugName).join(', ')} from the medicine list first.`, 'error'); return; }
    const linked = written.map(r => ({ ...r, medicineId: r.medicineId || medicineOf(r, medicines.data || [])?.id }));
    const now = await save('post', '/consultations', { ...notes, prescription: JSON.stringify(linked), patientId: p.id, appointmentId: id, status }, status === 'DRAFT' ? 'Draft saved' : done ? 'Changes saved' : `The visit of ${personName(p)} is completed`);
    if (!now) return;
    saved.setData(now); setTyped(null); past.reload(); onChange();
    if (status === 'COMPLETED' && !done) place.close();
  };
  const suggest = () => ai.ask(question({ patient: p, notes, vitals: signs, past: earlier, allergies }));
  const apply = () => {
    setTyped({ notes: withSuggestion(notes, ai.data), rows: [...rows, ...rowsFromText(ai.data.prescription, ai.data.primaryDiagnosis, medicines.data || [])] });
    notify('The suggestion is in your notes now. Check every entry before you save.');
  };

  const earlier = (past.data || []).filter(c => c.appointment?.id !== id);
  const fresh = orders.list.length, sent = asked && orders.labs.length + orders.scans.length;
  const steps = [
    { key: 'history', label: 'History', done: !!notes.subjective }, { key: 'examination', label: 'Examination', done: !!notes.objective }, { key: 'assessment', label: 'Diagnosis', done: !!(notes.icd10Code || notes.diagnosisDescription) },
    { key: 'plan', label: 'Plan', done: !!notes.treatmentPlan }, { key: 'prescription', label: 'Prescription', done: rows.some(r => r.drugName) },
  ];
  const flag = key => steps.find(s => s.key === key).done || null;
  const common = { id, visit, p, notes, rows, signs, allergies, earlier, labs: labs.data || [], scans: scans.data || [], medicines: medicines.data || [], examinations: examinations.data || [], ai, suggest, apply, setNote, setNotes, setRows, orders, setOrders, mayEdit, admitted, old, go, steps, hasPermission, navigate, notify, renew: () => { labs.reload(); scans.reload(); } };

  return (
    <RecordShell backLabel="All visits" onBack={place.close} patient={p} section={section} onSection={go} unsaved={!!typed} loading={!visit ? !ready || long.loading : saved.loading && !old} error={long.error || saved.error || (long.data && !visit ? 'This visit was not found.' : '')} onRetry={saved.reload}
      about={visit && <span>{old && `${done ? 'Completed' : 'Draft saved'} ${fmtWhen(old.modifiedDate)} · `}{visit.appointmentNumber}</span>}
      chips={visit && (
        <>
          <VisitStatus status={visit.status} /><Urgent priority={visit.priority} />
          {signs?.appointment?.id === id && signs.riskAssessment && signs.riskAssessment !== 'LOW' && <Badge tone={RISK_TONE[signs.riskAssessment]}>{riskText(signs.riskAssessment)}</Badge>}
          <AllergyChip list={allergies} />
          {!mayWrite && <Badge>View only</Badge>}
        </>
      )}
      facts={visit ? [['Token', visit.tokenNumber], ['Doctor', doctorName(visit.doctor)], ['Department', visit.department?.name], ['Visit', words(visit.visitType)], ['Booked for', clock(visit.appointmentTime)], ['Came', visit.arrivalTime && clock(visit.arrivalTime)]] : []}
      actions={visit && (
        <>
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${p.id}`)}>Clinical record</Button>}
          {mayEdit && !done && <Button icon={Save} busy={busy} onClick={() => send('DRAFT')}>Save draft</Button>}
          {mayEdit && (done
            ? <Button tone="primary" icon={Save} busy={busy} disabled={!typed} onClick={() => send('COMPLETED')}>Save changes</Button>
            : waiting.length
              ? <span title={`Waiting for ${waiting.join(', ')}`}><Button tone="primary" icon={Lock} disabled>Waiting for {plural(waiting.length, 'result')}</Button></span>
              : <Button tone="primary" busy={busy} onClick={() => send('COMPLETED')}>Complete and close</Button>)}
        </>
      )}
      sections={[
        { key: 'summary', label: 'Patient Summary' },
        { key: 'history', label: 'Subjective', flag: flag('history') }, { key: 'examination', label: 'Objective', flag: flag('examination') },
        { key: 'assessment', label: 'Assessment', flag: flag('assessment') }, { key: 'plan', label: 'Plan', flag: flag('plan') },
        { key: 'orders', label: 'Orders', flag: fresh ? `${fresh} new` : null, count: sent || null }, { key: 'prescription', label: 'Prescription', flag: flag('prescription') },
        { key: 'documents', label: 'Documents' },
      ]}>
      {visit && (
        <>
          {admitted && <Note tone="green" icon={Building2} style={{ margin: '0 0 18px' }}><strong>The patient was admitted.</strong> This visit is closed and can only be read.{old.ipdEncounterNumber && ` The ward continues under ${old.ipdEncounterNumber}.`}</Note>}
          {section === 'summary' && <ConsultSummary {...common} />}
          {section === 'history' && <History {...common} />}
          {section === 'examination' && <Examination {...common} />}
          {section === 'assessment' && <Assessment {...common} />}
          {section === 'plan' && <Plan {...common} />}
          {section === 'orders' && <Orders {...common} />}
          {section === 'prescription' && <Prescription {...common} />}
          {section === 'documents' && <Documents {...common} />}
        </>
      )}
    </RecordShell>
  );
}
