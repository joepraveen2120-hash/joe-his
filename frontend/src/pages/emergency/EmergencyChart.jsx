import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity as Pulse, ArrowRightLeft, ClipboardCheck, DoorOpen, FolderHeart, Gavel, Stethoscope, Timer, UserSearch } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Activity, Badge, Button, Card, Chip, RecordShell } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { AllergyChip, useAllergies } from '../../components/module/care';
import { useLoad, useNow, useRecord, useSave } from '../../components/module/hooks';
import { useHospital } from '../../components/module/hospital';
import { doctorName, fmtSince, signedInDoctor, span } from '../../components/module/format';
import { LabResults, ScanReports, StayOrders, useOrders } from '../ipd/StayOrders';
import StayPapers from '../ipd/StayPapers';
import PatientBlood from '../bloodbank/PatientBlood';
import { OUTCOME, STEP, isHere, placeOf, trackOf, waiting } from './erData';
import { Level } from './levels';
import { IdentifyDialog } from './ArrivalDialog';
import { Assessment, Signs, Triage, doctorOptions } from './Assess';
import { DoneDialog, FastTrack, Notes, Treatments } from './Treat';
import { Legal, Outcome } from './End';
import Overview, { Arrival, Earlier } from './Overview';
import { papersOf } from './papers';

const MINUTE = 60000;

/** One visit: triage, the doctor, treatment, tests, and where the patient goes. */
export default function EmergencyChart({ id, place }) {
  const { user, hasPermission } = useAuth(), navigate = useNavigate(), now = useNow(), { emergencyPlaces } = useHospital();
  const { data: er, loading, error, reload, setData, busy: sending, run: change } = useRecord(`/emergency/${id}`), { busy: saving, save } = useSave();
  const [dialog, setDialog] = useState(null);  // place, doctor, name, or a treatment that is carried out
  const v = er?.visit, p = v?.patient, clinical = !!er?.clinical, here = !!v && isHere(v), busy = sending || saving;
  const mayWrite = clinical && hasPermission('EMERGENCY_EDIT'), edit = mayWrite && here, mayPlace = here && hasPermission('EMERGENCY_CREATE'), isDoctor = ['DOCTOR', 'ADMIN'].includes(user?.role);
  const doctors = useLoad(mayWrite ? '/doctors/active' : null), medicines = useLoad(edit ? '/medicines/active' : null), board = useLoad(mayPlace ? '/emergency' : null);
  const allergies = useAllergies(clinical ? p?.id : null), orders = useOrders(clinical ? { patient: p, admissionDate: v.arrivedAt, until: v.closedAt, doctor: v.doctor } : null, here), { labs, scans, sees } = orders;
  // Several people work with the same patient at the same time
  useEffect(() => { if (!here) return undefined; const timer = setInterval(reload, MINUTE); return () => clearInterval(timer); }, [here, reload]);

  const run = (method, path, body, message) => change(method, `/emergency/${id}/${path}`, body, message), go = place.setSection, close = () => setDialog(null);
  const taken = (board.data || []).map(r => r.visit).filter(x => x.id !== id).map(x => x.place), free = emergencyPlaces.filter(name => !taken.includes(name) && name !== v?.place);
  const take = () => (user?.role === 'DOCTOR' && signedInDoctor(doctors.data || [], user) ? run('post', 'doctor', {}, 'You are the doctor of this patient now') : setDialog({ kind: 'doctor' }));
  const open = er ? er.treatments.filter(t => t.status === 'ORDERED').length : 0, track = er && trackOf(er, now), wait = er && waiting(er, now);

  const sections = !clinical ? [{ key: 'overview', label: 'Arrival' }] : [
    { key: 'overview', label: 'Overview' },
    { key: 'triage', label: 'Triage', flag: v.level ? true : here ? 'Due' : null }, { key: 'assessment', label: 'Assessment', flag: v.assessedAt ? true : here && v.level ? 'Due' : null },
    { key: 'signs', label: 'Vital Signs', flag: er.signsLate && here ? 'Due' : null },
    { key: 'treatment', label: 'Medicines and Procedures', tab: 'Treatment', flag: here && open ? `${open} open` : null }, { key: 'track', label: 'Fast Track', tab: 'Treatment', flag: here && track?.late.length ? `${track.late.length} late` : null },
    { key: 'blood', label: 'Blood', tab: 'Treatment', hidden: !hasPermission('BLOODBANK_VIEW') },
    { key: 'orders', label: 'Orders', tab: 'Tests', hidden: !sees.labs && !sees.scans, flag: orders.open ? `${orders.open} open` : null }, { key: 'labs', label: 'Laboratory', tab: 'Tests', hidden: !sees.labs }, { key: 'scans', label: 'Radiology', tab: 'Tests', hidden: !sees.scans },
    { key: 'notes', label: 'Notes', count: er.notes.length }, { key: 'legal', label: 'Police Case', tab: v.medicoLegal ? undefined : 'Notes', flag: v.medicoLegal ? (v.policeToldAt ? true : 'Open') : null },
    { key: 'end', label: here && v.status !== 'BED' ? 'What Next' : 'Outcome', flag: v.outcome ? true : null }, { key: 'papers', label: 'Papers', tab: 'Documents' }, { key: 'activity', label: 'Activity', tab: 'Documents' },
  ];
  const section = sections.some(s => s.key === place.section && !s.hidden) ? place.section : 'overview', stay = v && { id: v.id, patient: p, admissionDate: v.arrivedAt, doctor: v.doctor };
  const common = { er, now, edit, isDoctor, mayWrite, busy, run, go, allergies };
  const next = !edit ? null : !v.level ? { text: 'Triage', icon: ClipboardCheck, to: 'triage' } : !v.seenAt ? { text: user?.role === 'DOCTOR' ? 'Take over' : 'Call a doctor', icon: Stethoscope, run: take } : v.assessedAt && isDoctor && v.status !== 'BED' ? { text: 'What next', icon: DoorOpen, to: 'end' } : { text: 'Record vital signs', icon: Pulse, to: 'signs' };

  return (
    <RecordShell backLabel="Emergency" onBack={place.close} patient={p} about={v?.visitNumber} sections={sections} section={section} onSection={go} loading={loading && !er} error={error} onRetry={reload} unsaved={orders.list.length > 0}
      chips={v && (
        <>
          <Chip><Level level={v.level} words /></Chip>
          <Badge tone={wait?.late ? 'red' : here ? STEP[v.step][1] : OUTCOME[v.outcome]?.tone}>{here ? `${STEP[v.step][0]}${wait?.late ? `, ${wait.text}` : ''}` : OUTCOME[v.outcome]?.label ?? 'Ended'}</Badge>
          {v.unknownPerson && <Chip tone="orange" icon={UserSearch}>Name not known</Chip>}
          {v.medicoLegal && <Chip tone={v.policeToldAt ? undefined : 'orange'} icon={Gavel}>Police case</Chip>}
          {track && <Chip tone={track.late.length && here ? 'red' : 'blue'} icon={Timer}>{track.name}</Chip>}
          {clinical && <AllergyChip list={allergies} />}
        </>
      )}
      facts={v ? [['Place', here && placeOf(v)], [here ? 'Here for' : 'Arrived', here ? span(v.arrivedAt, now) : fmtSince(v.arrivedAt)], [v.diagnosis ? 'Diagnosis' : 'Complaint', v.diagnosis || v.complaint], ['Doctor', v.doctor && doctorName(v.doctor)]] : []}
      actions={v && (
        <>
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${p.id}`)}>Clinical record</Button>}
          {v.unknownPerson && mayPlace && <Button icon={UserSearch} onClick={() => setDialog({ kind: 'name' })}>Enter name</Button>}
          {mayPlace && <Button icon={ArrowRightLeft} onClick={() => setDialog({ kind: 'place' })}>{edit ? 'Place and doctor' : 'Move'}</Button>}
          {next && next.to !== section && <Button tone="primary" icon={next.icon} busy={busy} onClick={next.run ?? (() => go(next.to))}>{next.text}</Button>}
        </>
      )}>
      {er && (
        <>
          {section === 'overview' && (clinical ? <Overview {...common} mayPlace={mayPlace} orders={orders} open={x => place.open(x)} onDone={t => setDialog({ kind: 'done', treatment: t })} onTake={take} onIdentify={() => setDialog({ kind: 'name' })} /> : <div className="two" style={{ alignItems: 'start' }}><Arrival v={v} />{er.earlier.length > 0 && <Earlier list={er.earlier} open={x => place.open(x)} />}</div>)}
          {section === 'triage' && <Triage {...common} doctors={doctors.data} free={free} />}
          {section === 'assessment' && <Assessment {...common} />}
          {section === 'signs' && <Signs {...common} />}
          {section === 'treatment' && <Treatments {...common} onDone={t => setDialog({ kind: 'done', treatment: t })} />}
          {section === 'track' && <FastTrack {...common} />}
          {section === 'blood' && <PatientBlood patient={p} doctor={v.doctor} place={`Emergency, ${placeOf(v)}`} reason={v.diagnosis || v.complaint} active={here} urgent={v.level <= 2} />}
          {section === 'labs' && <LabResults patient={p} orders={orders} />}
          {section === 'scans' && <ScanReports orders={orders} />}
          {section === 'orders' && <StayOrders stay={stay} reason={v.diagnosis || v.complaint} orders={orders} doctors={doctors.data} word="visit" />}
          {section === 'notes' && <Notes {...common} />}
          {section === 'legal' && <Legal er={er} may={mayWrite} busy={busy} run={run} />}
          {section === 'end' && <Outcome {...common} save={save} doctors={doctors.data} medicines={medicines.data} onChange={setData} />}
          {section === 'papers' && <StayPapers stay={stay} orders={orders} word="visit" made={papersOf({ er, allergies, labs: labs.data ?? [], scans: scans.data ?? [] })} />}
          {section === 'activity' && <Card title="Activity"><Activity entries={er.timeline} /></Card>}
        </>
      )}
      {dialog?.kind === 'name' && <IdentifyDialog id={id} patient={p} onClose={close} onDone={setData} />}
      {dialog?.kind === 'done' && <DoneDialog treatment={dialog.treatment} allergies={allergies} busy={busy} run={run} onClose={close} />}
      {(dialog?.kind === 'place' || dialog?.kind === 'doctor') && <PlaceDialog {...{ v, edit, free, run, busy }} doctors={doctors.data} first={dialog.kind === 'doctor'} onClose={close} />}
    </RecordShell>
  );
}

/** Where the patient is, and who looks after them. first: a doctor is called for the first time. */
function PlaceDialog({ v, edit, free, doctors, first, run, busy, onClose }) {
  const withDoctor = edit && !!v.level;
  const send = async ({ place, doctorId }) => {
    if (withDoctor && doctorId && doctorId !== v.doctor?.id) return run('post', 'doctor', { doctorId, place }, 'Saved');
    if (first && doctorId) return run('post', 'doctor', { doctorId, place }, 'Saved');
    return run('post', 'place', { place }, place ? `Now in ${place}` : 'Now in the waiting room');
  };
  return (
    <FormDialog title={first ? 'Which doctor sees this patient?' : withDoctor ? 'Place and doctor' : 'Where does the patient go?'} sub={first ? 'This ends the waiting time.' : undefined} width={480} columns={1} busy={busy} submitTone="primary" submitLabel="Save" onClose={onClose} onSubmit={send} initial={{ place: v.place, doctorId: v.doctor?.id }}
      fields={[
        ...(withDoctor ? [{ name: 'doctorId', label: 'Doctor', type: 'select', numeric: true, required: first, placeholder: 'Nobody yet', options: doctorOptions(doctors) }] : []),
        { name: 'place', label: 'Place', type: 'select', placeholder: 'Waiting room', options: [...(v.place ? [v.place] : []), ...free], hint: free.length ? null : 'No other place is free' },
      ]} />
  );
}
