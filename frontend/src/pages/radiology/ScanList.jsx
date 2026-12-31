import { useState } from 'react';
import { Images, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { openDicomViewer } from '../../utils/api';
import { Badge, Button, DataTable, ListHeader, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, useSave } from '../../components/module/hooks';
import { doctorName, fmtShort, fmtWhen, isoDate, matches, mrnOf, personName, unique } from '../../components/module/format';
import { PRIORITY, STEPS, catalogue, hasReport, isOpen, kindsOf, notTold, place as stepOf, stateOf } from './scanData';
import Unmatched from './Unmatched';

const asked = o => o.createdDate ?? '';

export default function ScanList({ place, orders, round, again }) {
  const { hasPermission } = useAuth();
  const lost = useLoad('/radiology/conflicts?status=PENDING', null, round);
  const tab = place.tab === 'conflicts' ? 'conflicts' : 'orders';
  const [search, setSearch] = useState(''), [state, setState] = useState(''), [kind, setKind] = useState(''), [priority, setPriority] = useState('');
  const mayAsk = hasPermission('RADIOLOGY_CREATE'), asking = mayAsk && place.param('new');

  const list = orders.data || [], many = key => list.filter(o => o.status === key).length;
  const fits = { '': () => true, OPEN: isOpen, TODAY: o => o.scheduledAt?.startsWith(isoDate()) && isOpen(o) };
  // What waits comes first: critical findings, then the most urgent, then what was asked for first. Finished orders follow, the newest on top.
  const waits = o => isOpen(o) || notTold(o), rank = o => (notTold(o) ? 0 : hasReport(o) ? 3 : { STAT: 1, URGENT: 2 }[o.priority] ?? 3);
  const rows = list.filter(o => (fits[state] ?? (x => x.status === state))(o) && (!kind || o.modality === kind) && (!priority || o.priority === priority)
    && matches(search, personName(o.patient), o.patient?.mrn, o.procedure, o.modality, o.orderNumber, o.referringDoctor && doctorName(o.referringDoctor), o.radiologist && doctorName(o.radiologist), o.technician, o.room))
    .sort((a, b) => waits(b) - waits(a) || (waits(a) ? rank(a) - rank(b) || asked(a).localeCompare(asked(b)) : asked(b).localeCompare(asked(a))) || b.id - a.id);
  const tile = ({ key, todo, icon }) => ({ label: todo, value: orders.data ? many(key) : '—', icon, tone: key === 'ORDERED' ? 'orange' : undefined, active: tab === 'orders' && state === key, onClick: () => { setState(state === key && tab === 'orders' ? '' : key); if (tab !== 'orders') place.setTab('orders'); } });

  return (
    <>
      <ListHeader title="Radiology" sub="Every scan from the order to the report" search={search} onSearch={setSearch} placeholder={tab === 'orders' ? 'Search patient, scan, doctor…' : 'Search name or number…'} onRefresh={again} loading={orders.loading || lost.loading} tabs={
        <Tabs value={tab} onChange={place.setTab} tabs={[{ key: 'orders', label: 'Orders', count: list.filter(isOpen).length }, { key: 'conflicts', label: 'Conflicts', count: lost.data?.length, alert: true }]}>
          {tab === 'orders' && (
            <>
              <Pick label="Kind" all="All kinds" value={kind} onChange={setKind} options={unique(list.map(o => o.modality))} width={160} />
              <Pick label="Priority" all="Any priority" value={priority} onChange={setPriority} options={Object.entries(PRIORITY).map(([value, [label]]) => ({ value, label }))} width={150} />
              <Pick label="State" all="All states" value={state} onChange={setState} options={[{ value: 'OPEN', label: 'Everything open' }, { value: 'TODAY', label: 'Planned for today' }, ...STEPS.map(s => ({ value: s.key, label: s.state }))]} width={170} />
            </>
          )}
        </Tabs>
      }>
        {mayAsk && <Button tone="primary" icon={Plus} onClick={() => place.go({ new: 1 })}>Order a scan</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!orders.data} items={STEPS.filter(s => s.todo).map(tile)} />
        {tab === 'conflicts' ? <Unmatched {...{ lost, orders, search, again }} /> : (
          <DataTable rows={orders.data && rows} loading={orders.loading} error={orders.error} onRetry={orders.reload} onOpen={o => place.open(o.id)} openLabel="Open" empty={list.length ? 'No order matches.' : 'No scan was ordered yet.'}
            acts={o => o.studyInstanceUid && <Button small square icon={Images} aria-label={`View images: ${o.procedure}`} title="View images" onClick={() => openDicomViewer(o.studyInstanceUid)} />}
            columns={[
              { label: 'Patient', render: o => <PatientCell patient={o.patient} /> },
              { label: 'Scan', minWidth: 190, render: o => <Two top={<strong style={{ fontWeight: 500 }}>{o.procedure || 'Not named'}</strong>} bottom={o.orderNumber} /> },
              { label: 'State', nowrap: true, render: o => <Tags o={o} /> },
              { label: 'Appointment', nowrap: true, render: o => (o.scheduledAt ? <Two top={fmtShort(o.scheduledAt)} bottom={o.room} /> : <span className="second">{stepOf(o.status) > 0 ? '—' : 'Not planned'}</span>) },
              { label: 'Asked for by', minWidth: 160, render: o => <Two top={o.referringDoctor && doctorName(o.referringDoctor)} bottom={o.createdDate && fmtWhen(o.createdDate)} /> },
              { label: 'MRN', nowrap: true, render: o => mrnOf(o.patient) },
            ]} />
        )}
      </div>
      {asking && <Order patient={place.param('patient')} onClose={() => place.go({ new: null, patient: null }, true)} onSaved={id => place.go({ new: null, patient: null, id })} />}
    </>
  );
}

export function Tags({ o }) {
  const { state, tone } = stateOf(o.status), [text, loud] = PRIORITY[o.priority] ?? [];
  return (
    <span style={{ display: 'inline-flex', gap: 6 }}>
      <Badge tone={tone}>{state}</Badge>
      {loud && !hasReport(o) && <Badge tone={loud}>{o.priority === 'STAT' ? 'STAT' : text}</Badge>}
      {notTold(o) && <Badge tone="red" title={o.criticalFinding}>Critical finding</Badge>}
    </span>
  );
}

/** What a scan is: for a new order and for changing one. list: everything that can be examined. */
export const scanFields = (list, doctors) => {
  const shown = v => list.filter(p => !v.modality || p.modality === v.modality);
  return [
    { name: 'modality', label: 'Kind', type: 'select', required: true, options: kindsOf(list), placeholder: 'Select…' },
    { name: 'procedure', label: 'Scan', type: 'combo', free: true, required: true, span: 2, check: v => (v.length > 100 ? 'At most 100 letters' : null), placeholder: 'Choose or type', options: v => shown(v).map(p => ({ value: p.name, label: p.name, detail: [!v.modality && p.modality, p.preparation].filter(Boolean).join(', ') })), hint: v => { const p = list.find(x => x.name === v.procedure); return p && [p.contrast && 'With contrast medium', p.minutes && `about ${p.minutes} min`].filter(Boolean).join(', '); } },
    { name: 'priority', label: 'Priority', type: 'choice', required: true, options: Object.entries(PRIORITY).map(([value, [label]]) => ({ value, label })), span: 2 },
    { name: 'referringDoctorId', label: 'Asked for by', type: 'combo', numeric: true, options: (doctors || []).map(d => ({ value: d.id, label: doctorName(d), detail: d.specialization })), placeholder: 'Name of the doctor' },
    { name: 'clinicalHistory', label: 'Clinical question', type: 'textarea', rows: 3, maxLength: 500, placeholder: 'Why the scan is needed, complaints, earlier illnesses' },
  ];
};
/** A scan chosen from all kinds brings its kind along; another kind takes back the scan of the old one. */
export const scanChange = list => (v, name) => {
  if (name === 'procedure') { const p = list.find(x => x.name === v.procedure); return p && p.modality !== v.modality ? { modality: p.modality } : null; }
  if (name === 'modality') { const p = list.find(x => x.name === v.procedure); return p && p.modality !== v.modality ? { procedure: '' } : null; }
  return null;
};

function Order({ patient, onClose, onSaved }) {
  const known = useLoad(patient ? `/patients/${patient}` : null), own = useLoad('/radiology/procedures'), doctors = useLoad('/doctors/active');
  const { busy, save } = useSave();
  if (patient && known.loading) return null;
  const list = catalogue(own.data);
  return (
    <FormDialog title="Order a scan" width={820} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save order" initial={{ priority: 'ROUTINE', patientId: patient ?? '' }} change={scanChange(list)}
      onSubmit={async body => { const done = await save('post', '/radiology/orders', body, 'Order saved'); if (done) onSaved(done.id); return done; }}
      fields={[{ name: 'patientId', label: 'Patient', type: 'patient', required: true, span: 'all', patient: known.data }, ...scanFields(list, doctors.data)]} />
  );
}
