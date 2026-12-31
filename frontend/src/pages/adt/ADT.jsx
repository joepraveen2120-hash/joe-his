import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BedDouble, DoorClosed, Hourglass, LogIn, LogOut, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BED_STATES, BedBoard, BedStatus, bedDetail, byBed, daysIn } from '../../components/module/beds';
import { Badge, Button, Choice, DataTable, ListHeader, ModulePage, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { useLoad, usePlace } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtDay, fmtTime, isoDate, matches, money, mrnOf, personName, plural, toDate, words } from '../../components/module/format';
import { AssignBed, DischargePatient, NewAdmission, PLACE_WANTED, TransferPatient } from './AdmissionForms';

export default function ADT() {
  return <ModulePage><AdmissionsHome /></ModulePage>;
}

// A new admission is a dialog over the patients who are here. These tabs show the same patients, each with its own button.
const TAB = { active: 'active', admit: 'active', pending: 'pending', discharge: 'discharge', transfer: 'transfer', beds: 'beds', history: 'history' }, HERE = ['active', 'discharge', 'transfer'];
const SUB = { discharge: 'Choose the patient who leaves the hospital', transfer: 'Choose the patient who gets another bed' };

const ending = type => (type ? words(type) : 'Discharged');
const stayDates = a => (!a.dischargeDate ? `since ${fmtDate(a.admissionDate)}` : isoDate(toDate(a.admissionDate)) === isoDate(toDate(a.dischargeDate)) ? fmtDate(a.dischargeDate) : `${fmtDay(a.admissionDate)} to ${fmtDate(a.dischargeDate)}`);

/** The admission desk: who is in the hospital, who waits for a bed, all beds, and who was here before. */
function AdmissionsHome() {
  const { hasPermission } = useAuth();
  const mayAdmit = hasPermission('ADT_CREATE'), mayEdit = hasPermission('ADT_EDIT'), mayWards = hasPermission('IPD_VIEW');
  const navigate = useNavigate();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('active', again), tab = (mayEdit || !SUB[place.tab]) && TAB[place.tab] ? TAB[place.tab] : 'active';
  const [search, setSearch] = useState('');
  const [ward, setWard] = useState('');
  // '', 'today' or the state of a bed. It belongs to the tab it was chosen on: the menu changes the tab too
  const [chosen, setChosen] = useState({}), filter = chosen.tab === tab ? chosen.what : '', setFilter = (what, on = tab) => setChosen({ tab: on, what });
  const [view, setView] = useState('board');
  const [asking, setAsking] = useState(null);  // { what, stay }

  const all = useLoad('/admissions', null, round), beds = useLoad('/beds', null, round), wards = useLoad('/wards/active', null, round);
  const stays = all.data || [], today = isoDate(), onDay = date => !!date && isoDate(toDate(date)) === today;
  const inHouse = stays.filter(a => ['ADMITTED', 'TRANSFERRED'].includes(a.status)), waiting = stays.filter(a => a.status === 'PENDING'), past = stays.filter(a => !inHouse.includes(a) && a.status !== 'PENDING');
  const allBeds = beds.data || [], free = allBeds.filter(b => b.status === 'AVAILABLE').length, used = allBeds.filter(b => b.status === 'OCCUPIED').length;

  const show = (next, what = '') => { setFilter(what === filter && next === tab ? '' : what, next); if (next !== tab) place.setTab(next); };
  const fits = a => matches(search, personName(a.patient), a.patient?.mrn, a.patient?.phone, a.admissionNumber, a.ward?.wardName, a.bed?.bedNumber, doctorName(a.doctor), a.department?.name, a.admissionReason, a.finalDiagnosis);
  const openStay = mayWards ? a => navigate(`/ipd?id=${a.id}`) : undefined;
  const ask = (what, stay) => setAsking({ what, stay });
  const close = () => { setAsking(null); if (place.param('new') || place.tab === 'admit') place.go({ new: null, tab: null }, true); };
  const done = next => { close(); again(); if (next) { setFilter(''); place.setTab(next); } };
  const creating = mayAdmit && (place.param('new') === '1' || place.tab === 'admit' || asking?.what === 'new');
  const lists = { stays, beds: allBeds, wards: wards.data || [] };

  const patient = { label: 'Patient', render: a => <PatientCell patient={a.patient} /> };
  const number = { label: 'IP number', nowrap: true, render: a => <Two mono top={a.admissionNumber} bottom={mrnOf(a.patient)} /> };
  const bed = { label: 'Bed', nowrap: true, render: a => <Two top={<strong>{a.bed?.bedNumber ?? 'No bed yet'}</strong>} bottom={a.ward?.wardName} /> };
  const doctor = { label: 'Doctor', minWidth: 130, render: a => <Two top={doctorName(a.doctor)} bottom={a.department?.name} /> };
  const kind = { label: 'Type and payer', nowrap: true, render: a => <Two top={a.admissionType} bottom={a.payer} /> };
  const table = { loading: all.loading, error: all.error, onRetry: all.reload, rows: null };

  return (
    <>
      <ListHeader title="Admission" sub={SUB[tab] ?? 'Who is in the hospital and who waits for a bed'} search={search} onSearch={setSearch} placeholder="Search patient, IP number, ward…" onRefresh={again} loading={all.loading} tabs={
        <Tabs value={tab} onChange={next => { setFilter(''); place.setTab(next); }} tabs={[
          { key: 'active', label: 'Active Patients', count: inHouse.length }, { key: 'pending', label: 'Pending Requests', count: waiting.length, alert: true },
          { key: 'discharge', label: 'Discharge', hidden: !mayEdit }, { key: 'transfer', label: 'Transfer', hidden: !mayEdit }, { key: 'beds', label: 'Bed Status' }, { key: 'history', label: 'History' },
        ]}>
          {tab === 'beds' && <Pick label="State of the bed" all="All beds" value={filter} onChange={what => setFilter(what)} options={BED_STATES.filter(s => allBeds.some(b => b.status === s.value))} width={125} />}
          {(tab === 'beds' || HERE.includes(tab)) && <Pick label="Ward" all="All wards" value={ward} onChange={setWard} options={lists.wards.map(w => ({ value: String(w.id), label: w.wardName }))} width={175} />}
        </Tabs>
      }>
        {tab === 'beds' && <Choice label="View" options={[['board', 'Board'], ['list', 'List']]} value={view} onChange={setView} />}
        {mayAdmit && <Button tone="primary" icon={Plus} onClick={() => ask('new')}>New admission</Button>}
      </ListHeader>

      <div className="page-body gaps">
        <StatStrip ready={!!all.data} items={[
          { label: waiting.length === 1 ? 'Request waits for a bed' : 'Requests wait for a bed', value: waiting.length, icon: Hourglass, tone: 'orange', active: tab === 'pending', onClick: () => show('pending') },
          { label: 'Admitted today', value: inHouse.filter(a => onDay(a.admissionDate)).length, icon: LogIn, active: tab === 'active' && filter === 'today', onClick: () => show('active', 'today') },
          { label: 'Left today', value: past.filter(a => onDay(a.dischargeDate)).length, icon: LogOut, active: tab === 'history' && filter === 'today', onClick: () => show('history', 'today') },
          { label: 'Free beds', value: free, ready: !!beds.data, icon: BedDouble, active: tab === 'beds' && filter === 'AVAILABLE', onClick: () => show('beds', 'AVAILABLE') },
          { label: allBeds.length ? `Beds in use, ${Math.round((used * 100) / allBeds.length)}%` : 'Beds in use', value: used, ready: !!beds.data, icon: DoorClosed, active: tab === 'beds' && filter === 'OCCUPIED', onClick: () => show('beds', 'OCCUPIED') },
        ]} />

        {HERE.includes(tab) && (
          <DataTable key={tab} {...table} rows={all.data && inHouse.filter(a => fits(a) && (!ward || String(a.ward?.id) === ward) && (filter !== 'today' || onDay(a.admissionDate)))} empty={inHouse.length ? 'No patient matches.' : 'Nobody is in the hospital now.'}
            columns={[patient, number, bed, doctor, { label: 'Admitted', nowrap: true, render: a => <Two top={fmtDate(a.admissionDate)} bottom={daysIn(a) ? plural(daysIn(a), 'day') : `today at ${fmtTime(a.admissionDate)}`} /> }, kind]}
            onOpen={tab === 'active' ? openStay : undefined} openLabel="Open"
            acts={mayEdit ? a => (
              <>
                {tab !== 'discharge' && <Button small onClick={() => ask('transfer', a)}>Transfer</Button>}
                {tab !== 'transfer' && <Button small onClick={() => ask('discharge', a)}>Discharge</Button>}
              </>
            ) : null} />
        )}
        {tab === 'pending' && (
          <DataTable key="pending" {...table} rows={all.data && waiting.filter(fits)} empty={waiting.length ? 'No request matches.' : 'Nobody waits for a bed.'}
            columns={[patient, { label: 'MRN and phone', nowrap: true, render: a => <Two mono top={mrnOf(a.patient)} bottom={a.patient?.phone} /> }, doctor, { label: 'Asked for', nowrap: true, render: a => <Two top={onDay(a.admissionDate) ? 'Today' : fmtDate(a.admissionDate)} bottom={fmtTime(a.admissionDate)} /> }, kind, { label: 'Reason', minWidth: 180, render: a => <Two top={a.admissionReason} bottom={PLACE_WANTED[a.placeWanted]} /> }]}
            acts={mayAdmit || mayEdit ? a => <Button small onClick={() => ask('assign', a)}>Assign bed</Button> : null} />
        )}
        {tab === 'history' && (
          <DataTable key="history" {...table} rows={all.data && past.filter(a => fits(a) && (filter !== 'today' || onDay(a.dischargeDate)))} empty={past.length ? 'No stay matches.' : 'No finished stay yet.'}
            columns={[patient, number, { label: 'Ward and doctor', nowrap: true, render: a => <Two top={a.ward?.wardName} bottom={doctorName(a.doctor)} /> }, { label: 'Stay', nowrap: true, render: a => <Two mono top={stayDates(a)} bottom={daysIn(a) ? plural(daysIn(a), 'day') : 'less than a day'} /> },
              { label: 'How it ended', nowrap: true, render: a => (a.status === 'DISCHARGED' ? ending(a.dischargeType) : <Badge tone="red">{words(a.status)}</Badge>) }, { label: 'Final diagnosis', minWidth: 200, render: a => a.finalDiagnosis || '—' }]}
            onOpen={openStay} openLabel="Open" />
        )}
        {tab === 'beds' && <Beds list={beds} view={view} stays={inHouse} openStay={openStay} fits={b => (!ward || String(b.ward?.id) === ward) && (!filter || b.status === filter)} search={search} onFree={mayAdmit ? b => setAsking({ what: 'new', bed: b }) : undefined} />}
      </div>

      {creating && <NewAdmission {...lists} bed={asking?.bed} patientId={place.param('patient')} onClose={close} onDone={() => done('active')} />}
      {asking?.what === 'assign' && <AssignBed {...lists} stay={asking.stay} onClose={close} onDone={() => done('active')} />}
      {asking?.what === 'transfer' && <TransferPatient {...lists} stay={asking.stay} onClose={close} onDone={() => done()} />}
      {asking?.what === 'discharge' && <DischargePatient stay={asking.stay} onClose={close} onDone={() => done()} />}
    </>
  );
}

/** Every bed with its patient: as a board by ward, or as a list with room and price. A free bed leads to a new admission. */
function Beds({ list, view, stays, fits, search, openStay, onFree }) {
  const stayIn = b => stays.find(a => a.bed?.id === b.id);
  const rows = (list.data || []).filter(b => { const a = stayIn(b); return fits(b) && matches(search, b.bedNumber, b.roomNumber, b.ward?.wardName, b.bedType && words(b.bedType), a && personName(a.patient), a?.patient?.mrn, a?.admissionNumber, a && doctorName(a.doctor)); }).sort(byBed);
  if (view === 'board' && list.data) return <BedBoard beds={rows} stayIn={stayIn} onBed={(b, stay) => (stay ? openStay && (() => openStay(stay)) : b.status === 'AVAILABLE' && onFree ? () => onFree(b) : null)} />;
  return (
    <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={list.reload} empty="No bed matches."
      columns={[
        { label: 'Bed', nowrap: true, render: b => <Two mono top={<strong>{b.bedNumber}</strong>} bottom={b.roomNumber && `Room ${b.roomNumber}`} /> }, { label: 'Ward', minWidth: 140, render: b => <Two top={b.ward?.wardName} bottom={b.ward?.floor} /> },
        { label: 'Kind', nowrap: true, render: b => words(b.bedType || 'GENERAL').replace('Icu', 'ICU') }, { label: 'A day', nowrap: true, align: 'right', render: b => money(b.chargePerDay) }, { label: 'State', nowrap: true, render: b => <BedStatus status={b.status} /> },
        { label: 'Patient', render: b => { const a = stayIn(b); return a ? <PatientCell patient={a.patient} detail={mrnOf(a.patient)} /> : ''; } },
        { label: 'IP number', nowrap: true, render: b => { const a = stayIn(b); return a ? <Two mono top={a.admissionNumber} bottom={daysIn(a) ? `since ${fmtDate(a.admissionDate)}, ${plural(daysIn(a), 'day')}` : 'since today'} /> : ''; } },
      ]}
      acts={openStay || onFree ? b => { const a = stayIn(b); return a && openStay ? <Button small onClick={() => openStay(a)}>Open</Button> : !a && b.status === 'AVAILABLE' && onFree ? <Button small title={bedDetail(b)} onClick={() => onFree(b)}>Admit</Button> : null; } : null} />
  );
}
