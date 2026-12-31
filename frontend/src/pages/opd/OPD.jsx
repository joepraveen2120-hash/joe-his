import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { DataTable, ListHeader, ModulePage, StatStrip, Tabs, Two } from '../../components/module/ui';
import { useLoad, useNow, usePlace } from '../../components/module/hooks';
import { fmtDate, isoDate, span } from '../../components/module/format';
import { VISIT, clock, fitsVisit, statusTiles } from '../appointment/visitData';
import ConsultChart from './ConsultChart';

export default function OPD() {
  return <ModulePage><ClinicHome /></ModulePage>;
}

const ORDER = ['IN_PROGRESS', 'CHECKED_IN', 'COMPLETED'];

/** The doctor's waiting room: who has come today, and every visit before. ?id= opens one visit. */
function ClinicHome() {
  const { user, hasPermission } = useAuth();
  const mayWrite = hasPermission('OPD_CREATE', 'OPD_EDIT'), everybody = user?.role === 'ADMIN';
  const now = useNow(), today = isoDate();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('today', again);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');
  const past = place.tab === 'all';
  const queue = useLoad('/consultations/queue', null, round), all = useLoad(past ? '/consultations/history' : null, date ? { date } : null, round);
  const { reload } = queue;
  useEffect(() => { const timer = setInterval(reload, 60000); return () => clearInterval(timer); }, [reload]);

  const list = past ? all : queue, visits = list.data || [];
  if (place.id) return <ConsultChart key={place.id} id={place.id} near={[...(queue.data || []), ...(all.data || [])].find(a => a.id === place.id)} ready={!queue.loading} place={place} mayWrite={mayWrite} onChange={again} />;

  const waits = a => a.status === 'CHECKED_IN' && a.arrivalTime && a.appointmentDate === today && (now - new Date(`${today}T${a.arrivalTime}`)) / 60000;
  const rows = visits.slice().sort((a, b) => (past ? b.appointmentDate.localeCompare(a.appointmentDate) || (b.appointmentTime || '').localeCompare(a.appointmentTime || '')
    : ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (a.arrivalTime || a.appointmentTime || '').localeCompare(b.arrivalTime || b.appointmentTime || '')));

  return (
    <>
      <ListHeader title="OPD" sub={everybody ? 'The clinics of all doctors' : 'Your clinic'} search={search} onSearch={setSearch} placeholder="Search patients, MRN, doctor…" onRefresh={again} loading={list.loading} tabs={
        <Tabs value={past ? 'all' : 'today'} onChange={tab => { setStatus(''); place.setTab(tab); }} tabs={[{ key: 'today', label: 'Today', count: (queue.data || []).filter(a => a.status === 'CHECKED_IN').length }, { key: 'all', label: 'All Visits' }]}>
          {past && <input type="date" className="field" aria-label="Only visits of this day" title="Only visits of this day" value={date} max={today} onChange={e => setDate(e.target.value)} style={{ width: 150 }} />}
        </Tabs>
      } />
      <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={statusTiles(visits, status, setStatus, ORDER)} />
        <DataTable key={place.tab} rows={list.data && rows.filter(a => (!status || a.status === status) && fitsVisit(search, a))} loading={list.loading} error={list.error} onRetry={list.reload}
          empty={visits.length ? 'No visit matches.' : past ? 'No visit on record.' : 'Nobody has come yet today.'}
          onOpen={a => place.open(a.id)} openLabel={a => (mayWrite && a.status !== 'COMPLETED' ? 'Consult' : 'View')}
          columns={[
            past ? { label: 'Date', nowrap: true, render: a => <Two mono top={<strong>{fmtDate(a.appointmentDate)}</strong>} bottom={`${clock(a.appointmentTime)}${a.tokenNumber ? `, token ${a.tokenNumber}` : ''}`} /> } : VISIT.token,
            VISIT.patient, { ...VISIT.mrn, label: 'MRN and phone' }, everybody && VISIT.doctor, VISIT.visit,
            !past && { label: 'Came', nowrap: true, render: a => <Two top={<strong>{clock(a.arrivalTime)}</strong>} bottom={waits(a) >= 1 && <span style={waits(a) >= 45 ? { color: C.red, fontWeight: 600 } : undefined}>waiting {span(`${today}T${a.arrivalTime}`, now)}</span>} /> },
            VISIT.status,
          ].filter(Boolean)} />
      </div>
    </>
  );
}
