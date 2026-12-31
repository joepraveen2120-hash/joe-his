import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BedDouble, BedSingle, LogIn, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BED_STATES, BedBoard, daysIn } from '../../components/module/beds';
import { DataTable, DateRange, ListHeader, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { useLoad } from '../../components/module/hooks';
import { daysBetween, daysFromNow, doctorName, fmtDate, fmtTime, inDates, isoDate, matches, mrnOf, personName, plural, toDate, unique } from '../../components/module/format';

const SINCE = [{ value: 'today', label: 'Admitted today' }, { value: 'week', label: 'In the last 7 days' }, { value: 'long', label: 'More than 7 days ago' }, { value: 'dates', label: 'Between two dates…' }];

/** Who is in the wards, as a list and on the bed board. The ward page and nursing show the same people. */
export default function StayList({ title, sub, place, list, round, again }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const beds = useLoad('/beds', null, round), wards = useLoad('/wards/active', null, round), stats = useLoad('/admissions/stats', null, round);
  const tab = place.tab === 'beds' ? 'beds' : 'patients';
  const [search, setSearch] = useState('');
  const [ward, setWard] = useState('');
  const [department, setDepartment] = useState(place.param('department') || '');
  const [since, setSince] = useState('');
  const [dates, setDates] = useState([daysFromNow(-30), isoDate()]);
  const [mine, setMine] = useState(false);
  const [state, setState] = useState('');

  const stays = list.data || [], doctor = user?.role === 'DOCTOR', own = a => a.doctor?.firstName === user?.firstName && a.doctor?.lastName === user?.lastName;
  const day = a => isoDate(toDate(a.admissionDate)), today = stays.filter(a => day(a) === isoDate()).length, free = (beds.data || []).filter(b => b.status === 'AVAILABLE').length;
  const came = { '': () => true, today: a => day(a) === isoDate(), week: a => daysBetween(a.admissionDate) < 7, long: a => daysBetween(a.admissionDate) >= 7, dates: a => inDates(day(a), ...dates) }[since];
  const fits = a => matches(search, personName(a.patient), a.patient?.mrn, a.admissionNumber, a.ward?.wardName, a.bed?.bedNumber, doctorName(a.doctor), a.department?.name, a.admissionReason);
  const rows = stays.filter(a => fits(a) && (!ward || String(a.ward?.id) === ward) && (!department || a.department?.name === department) && (!mine || own(a)) && came(a));
  const everyone = !since && !mine && !department && !ward;
  const show = change => { setSince(''); setMine(false); setDepartment(''); setWard(''); change?.(); if (tab !== 'patients') place.setTab('patients'); };

  const stayIn = b => stays.find(a => a.bed?.id === b.id);
  const cells = (beds.data || []).filter(b => { const a = stayIn(b); return (!ward || String(b.ward?.id) === ward) && (!state || b.status === state) && matches(search, b.bedNumber, b.roomNumber, b.ward?.wardName, a && personName(a.patient), a?.patient?.mrn, a?.admissionNumber); });

  return (
    <>
      <ListHeader title={title} sub={sub} search={search} onSearch={setSearch} placeholder="Search patient, IP number, bed…" onRefresh={again} loading={list.loading} tabs={
        <Tabs value={tab} onChange={place.setTab} tabs={[{ key: 'patients', label: 'Patients', count: stays.length }, { key: 'beds', label: 'Bed Board' }]}>
          {tab === 'patients' && since === 'dates' && <DateRange from={dates[0]} to={dates[1]} onChange={(a, b) => setDates([a, b])} />}
          {tab === 'patients' && <Pick label="Admitted" all="Any admission date" value={since} onChange={setSince} options={SINCE} width={184} />}
          {tab === 'patients' && <Pick label="Department" all="All departments" value={department} onChange={setDepartment} options={unique([...stays.map(a => a.department?.name), department])} width={180} />}
          {tab === 'beds' && <Pick label="State of the bed" all="All beds" value={state} onChange={setState} options={BED_STATES.filter(s => (beds.data || []).some(b => b.status === s.value))} width={140} />}
          <Pick label="Ward" all="All wards" value={ward} onChange={setWard} options={(wards.data || []).map(w => ({ value: String(w.id), label: w.wardName }))} width={180} />
        </Tabs>
      } />
      <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={[
          { label: 'In hospital', value: stays.length, icon: BedDouble, active: tab === 'patients' && everyone, onClick: () => show() },
          doctor && { label: 'My patients', value: stays.filter(own).length, icon: UserRound, active: tab === 'patients' && mine, onClick: () => show(() => setMine(!mine)) },
          { label: 'Admitted today', value: today, icon: LogIn, active: tab === 'patients' && since === 'today', onClick: () => show(() => setSince(since === 'today' ? '' : 'today')) },
          { label: 'Left today', ready: true, value: stats.data?.todayDischarges ?? '—', icon: LogOut, onClick: hasPermission('ADT_VIEW') ? () => navigate('/adt?tab=history') : undefined },
          { label: 'Free beds', value: free, ready: !!beds.data, icon: BedSingle, active: tab === 'beds' && state === 'AVAILABLE', onClick: () => { setState(tab === 'beds' && state === 'AVAILABLE' ? '' : 'AVAILABLE'); place.setTab('beds'); } },
        ]} />
        {tab === 'beds' ? beds.data && <BedBoard beds={cells} stayIn={stayIn} onBed={(b, stay) => stay && (() => place.open(stay.id))} /> : (
          <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={a => place.open(a.id)} openLabel="Open" empty={stays.length ? 'No patient matches.' : 'Nobody is in the wards now.'}
            columns={[
              { label: 'Patient', render: a => <PatientCell patient={a.patient} /> }, { label: 'Bed', nowrap: true, render: a => <Two top={<strong>{a.bed?.bedNumber ?? 'No bed yet'}</strong>} bottom={a.ward?.wardName} /> },
              { label: 'Reason', minWidth: 190, render: a => <Two top={a.admissionReason} bottom={a.admissionType} /> }, { label: 'Doctor', minWidth: 140, render: a => <Two top={doctorName(a.doctor)} bottom={a.department?.name} /> },
              { label: 'IP number', nowrap: true, render: a => <Two mono top={a.admissionNumber} bottom={mrnOf(a.patient)} /> },
              { label: 'Admitted', nowrap: true, render: a => <Two mono top={fmtDate(a.admissionDate)} bottom={daysIn(a) ? plural(daysIn(a), 'day') : `at ${fmtTime(a.admissionDate)}`} /> },
            ]} />
        )}
      </div>
    </>
  );
}
