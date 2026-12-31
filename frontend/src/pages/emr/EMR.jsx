import { useState } from 'react';
import { Activity as Pulse, BedDouble, MessageCircleQuestion, Stethoscope, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, DataTable, ListHeader, ModulePage, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { useLoad, usePlace } from '../../components/module/hooks';
import { ageSex, daysFromNow, doctorName, fmtDate, fmtDateTime, matches, mrnOf, personName, plural, signedInDoctor, span, unique } from '../../components/module/format';
import { PRIORITY, REFERRAL, isOverdue, isWaiting } from './emrData';
import EmrChart from './EmrChart';

export default function EMR() {
  return <ModulePage><EmrHome /></ModulePage>;
}

function EmrHome() {
  const { user, hasPermission } = useAuth();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('patients', again);
  const list = useLoad('/emr/patients', null, round);
  const asked = useLoad('/emr/referrals', null, round);
  const doctors = useLoad('/doctors/active');
  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [only, setOnly] = useState('');
  const [status, setStatus] = useState('WAITING');
  const [mine, setMine] = useState('');

  if (place.id) return <EmrChart key={place.id} id={place.id} place={place} />;

  const rows = (list.data || []).map(r => ({ ...r, id: r.patient.id }));
  const referrals = asked.data || [], waiting = referrals.filter(isWaiting);
  const me = signedInDoctor(doctors.data || [], user), myDepartment = me?.department?.name;
  const week = daysFromNow(-7);
  const kinds = { INHOUSE: r => r.inHouse, WEEK: r => r.lastSeen && r.lastSeen >= week, MULTI: r => r.specialties.length > 1, ALLERGY: r => r.allergies.length > 0 };
  const count = key => rows.filter(kinds[key]).length;
  const tab = place.tab;
  const show = key => { place.setTab('patients'); setOnly(tab === 'patients' && only === key ? '' : key); };
  const fitsReferral = r => matches(search, personName(r.patient), r.patient.mrn, r.referralNumber, r.reason, doctorName(r.fromDoctor), doctorName(r.toDoctor)) && (!specialty || r.toDepartment?.name === specialty)
    && (!status || (status === 'WAITING' ? isWaiting(r) : r.status === status)) && (!mine || (mine === 'TO' ? r.toDepartment?.name === myDepartment : r.fromDoctor?.id === me?.id));

  return (
    <>
      <ListHeader title="Clinical Records" sub="One record for each patient, across every department" search={search} onSearch={setSearch} placeholder="Search patient, MRN, phone, doctor…" onRefresh={again} loading={list.loading} tabs={
        <Tabs value={tab} onChange={place.setTab} tabs={[{ key: 'patients', label: 'Patients' }, { key: 'referrals', label: 'Specialist Opinions', count: waiting.length, alert: waiting.some(isOverdue) }]}>
          {tab === 'patients' && <Pick label="Show" value={only} onChange={setOnly} all="All patients" options={[{ value: 'INHOUSE', label: 'In the hospital now' }, { value: 'WEEK', label: 'Seen in the last 7 days' }, { value: 'MULTI', label: 'Under several departments' }, { value: 'ALLERGY', label: 'With an allergy' }]} width={210} />}
          {tab === 'referrals' && myDepartment && <Pick label="Direction" value={mine} onChange={setMine} all="All requests" options={[{ value: 'TO', label: `Asked of ${myDepartment}` }, { value: 'FROM', label: 'Asked by me' }]} width={190} />}
          {tab === 'referrals' && <Pick label="Status" value={status} onChange={setStatus} all="All statuses" options={[{ value: 'WAITING', label: 'Waiting for an answer' }, { value: 'RESPONDED', label: 'Answered' }, { value: 'DECLINED', label: 'Declined' }, { value: 'CANCELLED', label: 'Withdrawn' }]} width={190} />}
          <Pick label="Department" value={specialty} onChange={setSpecialty} all="All departments" options={tab === 'referrals' ? unique(referrals.map(r => r.toDepartment?.name)) : unique(rows.flatMap(r => r.specialties))} />
        </Tabs>
      } />
      <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={[
          { label: 'Patients on record', value: rows.length, icon: Users, onClick: () => { place.setTab('patients'); setOnly(''); }, active: tab === 'patients' && !only },
          { label: 'In the hospital now', value: count('INHOUSE'), icon: BedDouble, onClick: () => show('INHOUSE'), active: tab === 'patients' && only === 'INHOUSE' },
          { label: 'Seen in the last 7 days', value: count('WEEK'), icon: Pulse, onClick: () => show('WEEK'), active: tab === 'patients' && only === 'WEEK' },
          { label: 'Under several departments', value: count('MULTI'), icon: Stethoscope, onClick: () => show('MULTI'), active: tab === 'patients' && only === 'MULTI' },
          { label: 'Opinions waiting', value: waiting.length, ready: !!asked.data, icon: MessageCircleQuestion, tone: 'orange', onClick: () => { place.setTab('referrals'); setStatus('WAITING'); }, active: tab === 'referrals' && status === 'WAITING' },
        ]} />
        {tab === 'patients' && (
          <DataTable rows={list.data && rows.filter(r => matches(search, personName(r.patient), r.patient.mrn, r.patient.phone, r.lastDoctor, ...r.specialties) && (!specialty || r.specialties.includes(specialty)) && (!only || kinds[only](r)))} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={r => place.open(r.id)} openLabel="Open" empty="No patient matches." columns={[
            { label: 'Patient', render: r => <PatientCell patient={r.patient} detail={mrnOf(r.patient)} /> }, { label: 'Age and sex', nowrap: true, render: r => <Two top={ageSex(r.patient)} bottom={r.patient.bloodGroup && `Blood ${r.patient.bloodGroup}`} /> },
            { label: 'Departments', minWidth: 210, render: r => (r.specialties.length ? <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{r.specialties.slice(0, 3).map(s => <Badge key={s} tone="blue">{s}</Badge>)}{r.specialties.length > 3 && <Badge title={r.specialties.slice(3).join(', ')}>+{r.specialties.length - 3}</Badge>}</div> : '—') },
            { label: 'Allergies', render: r => (r.allergies.length ? <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{r.allergies.map(a => <Badge key={a} tone="red">{a}</Badge>)}</div> : <span style={{ color: C.mut }}>None on record</span>) },
            { label: 'Care so far', nowrap: true, render: r => <Two top={plural(r.visits, 'OPD visit')} bottom={[plural(r.admissions, 'admission'), r.emergencies > 0 && plural(r.emergencies, 'emergency', 'emergencies')].filter(Boolean).join(', ')} /> }, { label: 'Last seen', nowrap: true, render: r => (r.lastSeen ? <Two top={fmtDate(r.lastSeen)} bottom={r.lastDoctor} /> : <span style={{ color: C.mut }}>Not seen yet</span>) },
            { label: 'Now', render: r => (r.patient.status === 'DECEASED' ? <Badge>Deceased</Badge> : r.inHouse ? <Badge tone="purple">In hospital</Badge> : <span style={{ color: C.mut }}>At home</span>) },
          ]} />
        )}
        {tab === 'referrals' && (
          <DataTable rows={asked.data && referrals.filter(fitsReferral)} loading={asked.loading} error={asked.error} onRetry={asked.reload} onOpen={r => place.open(r.patient.id, 'referrals')} openLabel={r => (isWaiting(r) && (!myDepartment || r.toDepartment?.name === myDepartment) && hasPermission('EMR_EDIT') ? 'Answer' : 'Open')} empty="No request matches." columns={[
            { label: 'Request', render: r => <><Two mono top={r.referralNumber} />{r.priority !== 'ROUTINE' && <div style={{ marginTop: 3 }}><Badge tone={PRIORITY[r.priority].tone}>{PRIORITY[r.priority].label}</Badge></div>}</> }, { label: 'Patient', render: r => <PatientCell patient={r.patient} detail={r.admission?.bed ? `${r.admission.ward?.wardName}, ${r.admission.bed.bedNumber}` : r.patient.mrn} /> },
            { label: 'Asked by', render: r => <Two top={r.fromDoctor ? doctorName(r.fromDoctor) : r.requestedBy} bottom={r.fromDepartment?.name} /> }, { label: 'Asked of', render: r => <Two top={r.toDepartment?.name} bottom={r.toDoctor ? doctorName(r.toDoctor) : 'Any doctor'} /> }, { label: 'Question', minWidth: 190, render: r => r.reason },
            { label: 'Asked', nowrap: true, render: r => <><div>{isWaiting(r) ? `${span(r.requestedAt)} ago` : fmtDate(r.requestedAt)}</div>{isOverdue(r) ? <strong style={{ fontSize: 13, color: C.red }}>overdue</strong> : r.respondedAt && <span style={{ fontSize: 13, color: C.mut }} title={fmtDateTime(r.respondedAt)}>answered after {span(r.requestedAt, r.respondedAt)}</span>}</> }, { label: 'Status', render: r => <Badge tone={REFERRAL[r.status].tone}>{REFERRAL[r.status].label}</Badge> },
          ]} />
        )}
      </div>
    </>
  );
}
