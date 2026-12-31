import { useEffect, useState } from 'react';
import { UserRoundX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, DataTable, DateRange, ListHeader, ModulePage, StatStrip, Two } from '../../components/module/ui';
import { useLoad, useSave } from '../../components/module/hooks';
import { fmtDay, isoDate, personName } from '../../components/module/format';
import { AskVisit, VISIT, clock, fitsVisit, statusTiles } from '../appointment/visitData';

export default function CheckIn() {
  return <ModulePage><CheckInHome /></ModulePage>;
}

const ORDER = ['BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'NO_SHOW'];

/** Who is expected today and who has come. The list renews itself every half minute. */
function CheckInHome() {
  const { hasPermission } = useAuth();
  const mayCheckIn = hasPermission('CHECKIN_CREATE', 'CHECKIN_EDIT'), mayEdit = hasPermission('CHECKIN_EDIT');
  const today = isoDate();
  const [[from, to], setDates] = useState([today, today]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [asking, setAsking] = useState(null);
  const list = useLoad('/appointments', { from, to });
  const { busy, save } = useSave();
  const { reload } = list;
  useEffect(() => { const timer = setInterval(reload, 30000); return () => clearInterval(timer); }, [reload]);

  const queue = (list.data || []).filter(a => a.status !== 'CANCELLED').sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.appointmentDate.localeCompare(b.appointmentDate) || (a.appointmentTime || '').localeCompare(b.appointmentTime || ''));
  // The server gives the patient the next token of the day. After a refusal the list shows how things stand now.
  const checkIn = async a => { await save('post', `/appointments/${a.id}/checkin`, null, saved => `${personName(a.patient)} is checked in${saved?.tokenNumber ? `, token ${saved.tokenNumber}` : ''}`); reload(); };
  const change = async (a, next, message) => { await save('patch', `/appointments/${a.id}/status?status=${next}`, null, message); setAsking(null); reload(); };

  return (
    <>
      <ListHeader title="Check-In" sub={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} search={search} onSearch={setSearch} placeholder="Search patients, MRN, appointment…" onRefresh={reload} loading={list.loading}>
        <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={statusTiles(queue, status, setStatus)} />
        <DataTable rows={list.data && queue.filter(a => (!status || a.status === status) && fitsVisit(search, a))} loading={list.loading} error={list.error} onRetry={reload} empty="No appointment matches."
          acts={mayCheckIn ? a => a.status === 'BOOKED' && (
            <>
              <Button small disabled={busy} onClick={() => checkIn(a)}>Check in</Button>
              {mayEdit && <Button small square icon={UserRoundX} aria-label="No show" title="No show" disabled={busy} onClick={() => setAsking({ visit: a, status: 'NO_SHOW' })} />}
            </>
          ) : null}
          columns={[
            VISIT.token, VISIT.patient, { ...VISIT.mrn, label: 'MRN and phone' }, VISIT.doctor,
            { label: 'Booked for', nowrap: true, render: a => <Two top={<strong>{from !== to && `${fmtDay(a.appointmentDate)}, `}{clock(a.appointmentTime)}</strong>} bottom={a.arrivalTime && `came ${clock(a.arrivalTime)}`} /> },
            VISIT.visit, VISIT.status,
          ]} />
      </div>
      <AskVisit asking={asking} busy={busy} onClose={() => setAsking(null)} onYes={change} />
    </>
  );
}
