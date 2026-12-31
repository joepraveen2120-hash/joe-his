import { useState } from 'react';
import { CalendarPlus, UserRoundX, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, DataTable, DateRange, ListHeader, ModulePage, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { daysFromNow, doctorName, fmtDate, isoDate, personName, unique } from '../../components/module/format';
import { AskVisit, STATUS, VISIT, clock, fitsVisit, statusTiles } from './visitData';
import BookAppointment from './BookAppointment';
import ClinicHours from './ClinicHours';

export default function Appointments() {
  return <ModulePage><AppointmentsHome /></ModulePage>;
}

const byTime = (a, b) => a.appointmentDate.localeCompare(b.appointmentDate) || (a.appointmentTime || '').localeCompare(b.appointmentTime || '');

/** /appointments is the list, ?new=1 the booking, &patient= the patient it is for, ?tab=hours the clinic hours of the doctors, &find= what the search starts with. */
function AppointmentsHome() {
  const { hasPermission } = useAuth();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('coming');
  const [search, setSearch] = useState(() => place.param('find') ?? '');
  const [status, setStatus] = useState('');
  const [doctor, setDoctor] = useState('');
  const [department, setDepartment] = useState('');
  const [[from, to], setDates] = useState([daysFromNow(-30), daysFromNow(30)]);
  const [asking, setAsking] = useState(null);
  const mayAdd = hasPermission('APPOINTMENTS_CREATE'), mayEdit = hasPermission('APPOINTMENTS_EDIT');
  const booking = mayAdd && place.param('new');
  const hours = !booking && place.tab === 'hours';
  const list = useLoad(booking ? null : '/appointments', null, round), doctors = useLoad(hours ? '/doctors/active' : null, null, round);
  const { busy, save } = useSave();

  if (booking) return <BookAppointment place={place} onDone={again} />;

  const tab = place.tab, today = isoDate(), all = list.data || [];
  const TIMES = { coming: a => a.appointmentDate >= today, today: a => a.appointmentDate === today, dates: a => a.appointmentDate >= from && a.appointmentDate <= to };
  const inTab = all.filter(TIMES[tab] ?? TIMES.coming).sort(tab === 'dates' ? (a, b) => byTime(b, a) : byTime);
  const rows = inTab.filter(a => (!status || a.status === status) && (!doctor || doctorName(a.doctor) === doctor) && fitsVisit(search, a));
  const open = key => all.filter(a => TIMES[key](a) && a.status === 'BOOKED').length;
  const turn = next => { if (hours || next === 'hours') setSearch(''); place.go({ tab: next, view: null, doctor: null, find: null }, true); };
  const change = async (a, next, message) => { if (await save('patch', `/appointments/${a.id}/status?status=${next}`, null, message)) again(); setAsking(null); };

  return (
    <>
      <ListHeader title="Appointments" sub={hours ? 'When the doctors see outpatients' : 'Bookings of every clinic'} search={search} onSearch={setSearch} placeholder={hours ? 'Search doctor or department…' : 'Search appointments, patients, doctors…'} onRefresh={again} loading={list.loading} tabs={
        <Tabs value={tab} onChange={turn} tabs={[{ key: 'coming', label: 'Today and Later', count: open('coming') }, { key: 'today', label: 'Today', count: open('today') }, { key: 'dates', label: 'By Date' }, { key: 'hours', label: 'Clinic Hours' }]}>
          {tab === 'dates' && <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />}
          {hours ? <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique((doctors.data || []).map(d => d.department?.name))} /> : (
            <>
              <Pick label="Status" value={status} onChange={setStatus} all="All statuses" options={Object.entries(STATUS).map(([value, { label }]) => ({ value, label }))} width={150} />
              <Pick label="Doctor" value={doctor} onChange={setDoctor} all="All doctors" options={unique(inTab.map(a => doctorName(a.doctor)))} />
            </>
          )}
        </Tabs>
      }>
        {mayAdd && <Button tone="primary" icon={CalendarPlus} onClick={() => place.go({ new: 1 })}>Book appointment</Button>}
      </ListHeader>
      {hours ? <ClinicHours place={place} doctors={doctors} round={round} search={search} department={department} /> : <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={statusTiles(inTab, status, setStatus)} />
        <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={list.reload} empty="No appointment matches."
          acts={mayEdit ? a => (
            <>
              {a.status === 'BOOKED' && <Button small disabled={busy} onClick={() => change(a, 'CHECKED_IN', `${personName(a.patient)} is checked in`)}>Check in</Button>}
              {a.status === 'BOOKED' && <Button small square icon={UserRoundX} aria-label="No show" title="No show" disabled={busy} onClick={() => setAsking({ visit: a, status: 'NO_SHOW' })} />}
              {['BOOKED', 'CHECKED_IN'].includes(a.status) && <Button small square tone="danger" icon={X} aria-label="Cancel" title="Cancel the appointment" disabled={busy} onClick={() => setAsking({ visit: a, status: 'CANCELLED' })} />}
            </>
          ) : null}
          columns={[
            { label: 'Date and time', render: a => <Two mono top={<strong>{fmtDate(a.appointmentDate)}, {clock(a.appointmentTime)}</strong>} bottom={a.appointmentNumber} /> },
            VISIT.patient, { ...VISIT.mrn, label: 'MRN and phone' }, VISIT.doctor, VISIT.visit,
            { ...VISIT.status, render: a => <>{VISIT.status.render(a)}{a.tokenNumber && <span className="second" style={{ marginTop: 3 }}>Token {a.tokenNumber}</span>}</> },
          ]} />
      </div>}
      <AskVisit asking={asking} busy={busy} onClose={() => setAsking(null)} onYes={change} />
    </>
  );
}
