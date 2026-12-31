import { useState } from 'react';
import { CalendarCheck, CalendarClock, CalendarDays, CircleCheck, Plus, Scissors } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { OT_WRITE } from '../../utils/permissions';
import { Badge, Button, DataTable, ListHeader, Note, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, useNow, useSave } from '../../components/module/hooks';
import { ageSex, fmtDate, isoDate, matches, personName, unique } from '../../components/module/format';
import { PRIORITY, STATE, requestFields } from './steps';
import Rooms, { RoomSteps } from './Rooms';
import { isPast, monday, planStart } from './roomTimes';

const OPEN = ['IN_PROGRESS', 'SCHEDULED', 'PENDING'];
const pairs = map => Object.entries(map).map(([value, [label]]) => ({ value, label }));

/** The plan that belongs to a request. A stay with several operations has one for each: the newest that was made after the request and before the next one. The server asks the same: TheatreRooms.java. */
function planOf(request, requests, plans) {
  const own = plans.filter(s => s.admission?.id === request.admission?.id && s.status !== 'CANCELLED'), others = requests.filter(r => r.admission?.id === request.admission?.id && r.createdDate > request.createdDate && r.status !== 'CANCELLED');
  const until = others.map(r => r.createdDate).sort()[0];
  return own.find(s => !until || s.createdDate < until);
}

export default function TheatreList({ place, requests, round, again }) {
  const { hasPermission } = useAuth(), may = hasPermission(...OT_WRITE);
  const plans = useLoad('/ot/schedules', null, round), now = useNow();
  const tab = place.tab === 'week' ? 'week' : 'operations';
  const [search, setSearch] = useState(''), [state, setState] = useState(''), [priority, setPriority] = useState(''), [surgeon, setSurgeon] = useState('');
  const [from, setFrom] = useState(() => monday(isoDate())), [asking, setAsking] = useState(false), day = place.param('day'), onDay = to => place.go({ day: to }, true);

  const list = (requests.data || []).map(r => { const plan = planOf(r, requests.data, plans.data || []); return { ...r, plan, day: plan?.scheduledDate ?? r.requestDate ?? '', surgeon: plan?.surgeonName ?? r.surgeonName ?? r.requestingDoctor }; });
  const today = r => r.plan?.scheduledDate === isoDate() && OPEN.includes(r.status), many = s => list.filter(r => r.status === s).length;
  const stateOf = r => (r.status === 'SCHEDULED' && r.plan && isPast(planStart(r.plan), now) ? ['Not started', 'orange'] : STATE[r.status] ?? [r.status]);
  const rank = r => (r.status === 'IN_PROGRESS' ? 0 : !OPEN.includes(r.status) ? 3 : r.priority === 'EMERGENCY' ? 1 : 2);
  const rows = list.filter(r => (!state || (state === 'TODAY' ? today(r) : r.status === state)) && (!priority || r.priority === priority) && (!surgeon || r.surgeon === surgeon) && matches(search, r.proposedProcedure, r.requestNumber, personName(r.admission?.patient), r.admission?.patient?.mrn, r.surgeon, r.plan?.otRoom))
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 3 ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)) || b.id - a.id);
  const tile = (value, label, icon, tone) => ({ label, value: value === 'TODAY' ? list.filter(today).length : many(value), icon, tone, active: tab === 'operations' && state === value, onClick: () => { setState(state === value && tab === 'operations' ? '' : value); if (tab !== 'operations') place.setTab('operations'); } });

  return (
    <>
      <ListHeader title="Operation Theatre" sub="Every operation from the request to the way back" search={search} onSearch={setSearch} placeholder="Search patient, operation, surgeon…" onRefresh={again} loading={requests.loading} tabs={
        <Tabs value={tab} onChange={place.setTab} tabs={[{ key: 'operations', label: 'Operations', count: list.filter(r => OPEN.includes(r.status)).length }, { key: 'week', label: 'Rooms' }]}>
          {tab === 'week' ? <RoomSteps {...{ from, day }} onFrom={setFrom} onDay={onDay} /> : (
            <>
              <Pick label="Surgeon" all="All surgeons" value={surgeon} onChange={setSurgeon} options={unique(list.map(r => r.surgeon))} width={180} />
              <Pick label="Priority" all="Any priority" value={priority} onChange={setPriority} options={pairs(PRIORITY)} width={140} />
              <Pick label="State" all="All states" value={state} onChange={setState} options={[{ value: 'TODAY', label: 'Planned for today' }, ...pairs(STATE)]} width={160} />
            </>
          )}
        </Tabs>
      }>
        {may && <Button tone="primary" icon={Plus} onClick={() => setAsking(true)}>Ask for an operation</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!requests.data} items={[tile('PENDING', 'To plan', CalendarClock, many('PENDING') ? 'orange' : undefined), tile('SCHEDULED', 'Planned', CalendarCheck), tile('TODAY', 'Today', CalendarDays), tile('IN_PROGRESS', 'In progress', Scissors), tile('COMPLETED', 'Done', CircleCheck)]} />
        {tab === 'week' ? <Rooms {...{ from, day, search, round, onDay }} onOpen={place.open} /> : (
          <DataTable rows={requests.data && rows} loading={requests.loading} error={requests.error} onRetry={requests.reload} onOpen={r => place.open(r.admission.id)} openLabel="Open" empty={list.length ? 'No operation matches.' : 'No operation was asked for yet.'}
            columns={[
              { label: 'Patient', render: r => <PatientCell patient={r.admission?.patient} /> }, { label: 'Operation', minWidth: 200, render: r => <Two top={<strong style={{ fontWeight: 500 }}>{r.proposedProcedure || 'Not named'}</strong>} bottom={r.surgeryType} /> },
              { label: 'State', nowrap: true, render: r => <span style={{ display: 'inline-flex', gap: 6 }}><Badge tone={stateOf(r)[1]}>{stateOf(r)[0]}</Badge>{PRIORITY[r.priority]?.[1] && OPEN.includes(r.status) && <Badge tone={PRIORITY[r.priority][1]}>{PRIORITY[r.priority][0]}</Badge>}</span> },
              { label: 'Date and room', nowrap: true, render: r => (r.plan ? <Two top={[fmtDate(r.plan.scheduledDate), r.plan.scheduledTime].filter(Boolean).join(', ')} bottom={r.plan.otRoom} /> : <Two top={fmtDate(r.requestDate)} bottom={r.requestDate && 'Wanted, no room yet'} />) },
              { label: 'Surgeon', minWidth: 168, render: r => <Two top={r.surgeon} bottom={r.plan?.anesthesiologistName ?? r.anesthesiologistName} /> }, { label: 'Request', nowrap: true, render: r => <Two mono top={r.requestNumber} bottom={r.admission?.admissionNumber} /> },
            ]} />
        )}
      </div>
      {asking && <Ask onClose={() => setAsking(false)} onSaved={place.open} />}
    </>
  );
}

/** A request for somebody who is in the hospital. Wards ask from their own chart. */
function Ask({ onClose, onSaved }) {
  const stays = useLoad('/admissions/active'), doctors = useLoad('/doctors/active');
  const { busy, save } = useSave();
  const options = (stays.data || []).map(a => ({ value: a.id, label: personName(a.patient), detail: [ageSex(a.patient), a.bed?.bedNumber, a.admissionNumber].filter(Boolean).join(' · ') }));
  return (
    <FormDialog title="Ask for an operation" sub="The patient must be admitted." width={820} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save request" initial={{ requestDate: isoDate(), priority: 'ELECTIVE' }} note={stays.error && <Note tone="red">{stays.error}</Note>}
      onSubmit={async ({ stay, ...body }) => { const done = await save('post', `/ot/${stay}/request`, body, 'Request saved'); if (done) onSaved(Number(stay)); return done; }}
      fields={[{ name: 'stay', label: 'Patient', type: 'combo', required: true, span: 'all', options, placeholder: stays.loading ? 'Loading…' : 'Name, bed or IP number' }, ...requestFields({ doctors: doctors.data })]} />
  );
}
