import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { DataTable, DateRange, ListHeader, ModulePage, StatStrip, Two } from '../../components/module/ui';
import { useLoad, useNow, usePlace } from '../../components/module/hooks';
import { fmtDay, isoDate, span } from '../../components/module/format';
import { VISIT, clock, fitsVisit, statusTiles } from '../appointment/visitData';
import TriageChart from './TriageChart';

export default function Triage() {
  return <ModulePage><TriageHome /></ModulePage>;
}

const ORDER = ['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'];

/** Everybody who has come today. The list renews itself every minute. */
function TriageHome() {
  const { hasPermission } = useAuth();
  const maySave = hasPermission('TRIAGE_CREATE', 'TRIAGE_EDIT');
  const now = useNow(), today = isoDate();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace(null, again);
  const [[from, to], setDates] = useState([today, today]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const list = useLoad('/appointments', { from, to }, round);
  const { reload } = list;
  useEffect(() => { const timer = setInterval(reload, 60000); return () => clearInterval(timer); }, [reload]);

  if (place.id) return <TriageChart key={place.id} id={place.id} visits={list} place={place} maySave={maySave} />;

  const queue = (list.data || []).filter(a => ORDER.includes(a.status)).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.appointmentDate.localeCompare(b.appointmentDate) || (a.arrivalTime || a.appointmentTime || '').localeCompare(b.arrivalTime || b.appointmentTime || ''));
  const waits = a => a.status === 'CHECKED_IN' && a.arrivalTime && a.appointmentDate === today && (now - new Date(`${today}T${a.arrivalTime}`)) / 60000;

  return (
    <>
      <ListHeader title="Triage / Vitals" sub="Vital signs before the doctor sees the patient" search={search} onSearch={setSearch} placeholder="Search patients, MRN, doctor…" onRefresh={again} loading={list.loading}>
        <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={statusTiles(queue, status, setStatus, ORDER)} />
        <DataTable rows={list.data && queue.filter(a => (!status || a.status === status) && fitsVisit(search, a))} loading={list.loading} error={list.error} onRetry={reload} empty={queue.length ? 'No patient matches.' : 'Nobody is waiting.'}
          onOpen={a => place.open(a.id)} openLabel={a => (!maySave || a.status === 'COMPLETED' ? 'View vitals' : a.status === 'CHECKED_IN' ? 'Capture vitals' : 'Edit vitals')}
          columns={[
            VISIT.token, VISIT.patient, { ...VISIT.mrn, label: 'MRN and phone' }, VISIT.doctor, VISIT.visit,
            { label: 'Came', nowrap: true, render: a => <Two top={<strong>{from !== to && `${fmtDay(a.appointmentDate)}, `}{clock(a.arrivalTime)}</strong>} bottom={waits(a) >= 1 && <span style={waits(a) >= 30 ? { color: C.red, fontWeight: 600 } : undefined}>waiting {span(`${today}T${a.arrivalTime}`, now)}</span>} /> },
            VISIT.status,
          ]} />
      </div>
    </>
  );
}
