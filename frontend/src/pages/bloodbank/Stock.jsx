// What is in the fridges: how much of each group, and every single unit.
import { useState } from 'react';
import { CalendarClock, CalendarX, Lock, Package, Plus, Tag, Trash2, TriangleAlert } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, DataTable, Empty, Facts, MiniTable, Modal, Note, Pick, Problem, Spinner, StatStrip, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, useRecord, useSave } from '../../components/module/hooks';
import { SampleData } from '../../components/module/SampleData';
import { fmtDate, fmtShort, isoDate, matches, plural } from '../../components/module/format';
import { Group } from './Transfusion';
import { unitLabels } from './bloodPapers';
import { COMPONENT, GROUPS, MATCH, UNIT, daysOld, endOf, pairs } from './bloodData';

const FITS = { AVAILABLE: r => r.unit.status === 'AVAILABLE' && !r.expired, RESERVED: r => r.unit.status === 'RESERVED', QUARANTINE: r => r.unit.status === 'QUARANTINE', SOON: r => r.soon && !r.expired, EXPIRED: r => r.expired };

export default function Stock({ round, again, bank, search, now, onUnit, onRequest }) {
  const stock = useLoad('/blood-bank/stock', null, round), { busy, save } = useSave(), [group, setGroup] = useState(''), [show, setShow] = useState(''), [kind, setKind] = useState(''), [throwing, setThrowing] = useState(false), s = stock.data;
  if (!s) return stock.error ? <Problem text={stock.error} onRetry={again} /> : <Spinner />;
  const units = s.units || [], rows = units.filter(r => (!group || r.unit.bloodGroup === group) && (!kind || r.unit.component === kind) && (!show || FITS[show](r)) && matches(search, r.unit.unitNumber, r.unit.bloodGroup, COMPONENT[r.unit.component], r.unit.storedIn, r.unit.source, r.keptFor));
  const tile = key => (bank ? { active: show === key, onClick: () => setShow(show === key ? '' : key) } : {}), low = s.groups.filter(g => g.low), nothing = s.groups.every(g => !Object.keys(COMPONENT).some(c => g[c]) && !g.reserved) && !s.quarantine && !s.expired;
  // One scale for all groups, so that the bars can be compared
  const most = Math.max(1, ...s.groups.map(g => Math.max(g.RED_CELLS + g.WHOLE_BLOOD, g.minimum))), free = s.groups.reduce((sum, g) => sum + Object.keys(COMPONENT).reduce((n, c) => n + g[c], 0), 0);
  const throwAway = async () => { if (await save('post', '/blood-bank/units/discard-expired', {}, data => `${plural(data.discarded, 'unit')} thrown away`)) { setThrowing(false); again(); } };
  return (
    <>
      {stock.error && <Problem text={stock.error} onRetry={again} />}
      <StatStrip items={[
        { label: 'Free units', value: free, icon: Package, ...tile('AVAILABLE') }, { label: 'Kept for patients', value: s.groups.reduce((sum, g) => sum + g.reserved, 0), icon: Lock, ...tile('RESERVED') }, { label: 'Wait for tests', value: s.quarantine, icon: CalendarClock, ...tile('QUARANTINE') },
        { label: 'End soon', value: s.expiring, icon: CalendarX, tone: 'orange', hint: 'Within 5 days, platelets within one day', ...tile('SOON') }, { label: 'Over the date', value: s.expired, icon: Trash2, tone: 'red', ...tile('EXPIRED') },
      ]} />
      {nothing && <Card><Empty action={<SampleData onDone={again} />}>No unit was ever stored here.</Empty></Card>}
      {!nothing && low.length > 0 && <Note tone="orange" style={{ margin: 0 }}>Too few red cells of {low.map(g => g.group).join(', ')}. {bank ? 'Under Donors, “Can give now” shows whom to call.' : 'Ask the blood bank before you plan an operation that needs them.'}</Note>}
      {!nothing && <div className="blood-groups">{s.groups.map(g => <GroupCard key={g.group} g={g} most={most} active={group === g.group} onClick={bank ? () => setGroup(group === g.group ? '' : g.group) : undefined} />)}</div>}
      {bank && !nothing && (
        <>
          <div className="section-bar">
            <h2 className="part-title">Units<span>{rows.length === units.length ? units.length : `${rows.length} of ${units.length}`}{group && `, group ${group}`}</span></h2>
            <span className="row-acts"><Pick label="Component" value={kind} onChange={setKind} options={pairs(COMPONENT)} all="Every component" />{s.expired > 0 && <Button icon={Trash2} tone="danger" onClick={() => setThrowing(true)}>Throw away what is over the date</Button>}</span>
          </div>
          <DataTable rows={rows} rowKey={r => r.unit.id} onOpen={r => onUnit(r.unit.id)} openLabel="Open" empty="No unit matches." acts={r => (r.unit.bloodGroup ? <Button small square icon={Tag} title="Print the label" aria-label={`Label for ${r.unit.unitNumber}`} onClick={() => unitLabels([r.unit])} /> : null)} columns={[
            { label: 'Group', width: 70, render: r => <Group group={r.unit.bloodGroup} /> }, { label: 'Unit', nowrap: true, render: r => <Two mono top={r.unit.unitNumber} bottom={r.unit.source ? `from ${r.unit.source}` : `${plural(daysOld(r.unit), 'day')} old`} /> },
            { label: 'What', minWidth: 120, render: r => <Two top={COMPONENT[r.unit.component]} bottom={r.unit.volume && `${r.unit.volume} mL`} /> },
            { label: 'State', minWidth: 150, render: r => <Two top={r.expired ? <Badge tone="red">Over the date</Badge> : <Badge tone={UNIT[r.unit.status][1]}>{UNIT[r.unit.status][0]}</Badge>} bottom={r.keptFor && <button type="button" className="link" style={{ fontWeight: 500, fontSize: 13 }} onClick={() => onRequest(r.requestId)}>{r.keptFor}, until {fmtShort(r.keptUntil)}</button>} /> },
            { label: 'Good for', nowrap: true, render: r => <Two top={<span style={{ color: r.expired ? C.red : r.soon ? C.amber : undefined, fontWeight: r.expired || r.soon ? 600 : undefined }}>{endOf(r.unit, now)}</span>} bottom={!r.expired && `until ${fmtDate(r.unit.expiresAt)}`} /> }, { label: 'Place', minWidth: 110, render: r => r.unit.storedIn || '—' },
          ]} />
        </>
      )}
      {throwing && (
        <Modal title={`Throw away ${plural(units.filter(r => r.expired && ['AVAILABLE', 'QUARANTINE'].includes(r.unit.status)).length, 'unit')}?`} width={460} onClose={() => setThrowing(false)} footer={<><Button onClick={() => setThrowing(false)}>Keep them</Button><Button tone="danger" busy={busy} onClick={throwAway}>Throw away</Button></>}>
          <p style={{ margin: 0 }}>They are over their date and leave the stock for good. The register keeps their numbers.</p>
        </Modal>
      )}
    </>
  );
}

function GroupCard({ g, most, active, onClick }) {
  const cells = g.RED_CELLS + g.WHOLE_BLOOD, Box = onClick ? 'button' : 'div', others = [['Plasma', g.PLASMA], ['Platelets', g.PLATELETS], ['Cryo', g.CRYO]];
  return (
    <Box {...(onClick ? { type: 'button', onClick, 'aria-pressed': active } : {})} className="card blood-group" title={`${g.group}: ${plural(cells, 'free unit')} with red cells, at least ${g.minimum} wanted`}>
      <span className="blood-top"><strong>{g.group}</strong>{g.low && <Badge tone="red"><TriangleAlert size={13} />Too few</Badge>}</span>
      <span className="blood-count"><strong>{cells}</strong> red cells<span>{g.minimum > 0 && `at least ${g.minimum}`}</span></span>
      <span className="blood-bar" aria-hidden="true"><span style={{ width: `${(cells / most) * 100}%`, background: g.low ? C.bad : undefined }} />{g.minimum > 0 && <i style={{ left: `${(g.minimum / most) * 100}%` }} />}</span>
      <span className="blood-more">{others.map(([name, n]) => <span key={name}>{name} <strong>{n}</strong></span>)}</span>
    </Box>
  );
}

/** From the donor to the patient: everything that happened to one bag. */
export function UnitDialog({ id, onClose, onChange, onDonor, onRequest }) {
  const { data: u, error, reload, busy, run } = useRecord(`/blood-bank/units/${id}`), [asking, setAsking] = useState(null), unit = u?.unit, inside = unit && ['AVAILABLE', 'QUARANTINE', 'RESERVED'].includes(unit.status);
  const send = async (path, body, text) => { const done = await run('post', `/blood-bank/units/${id}/${path}`, body, text); if (done) onChange(); return done; };
  return (
    <>
      <Modal title={unit ? unit.unitNumber : 'Blood unit'} sub={unit && [COMPONENT[unit.component], unit.bloodGroup, unit.volume && `${unit.volume} mL`].filter(Boolean).join(', ')} width={760} onClose={onClose}
        footer={unit && <>{inside && unit.status !== 'RESERVED' && <Button tone="danger" icon={Trash2} onClick={() => setAsking('discard')}>Throw away</Button>}{inside && <Button onClick={() => setAsking('store')}>Change place</Button>}{inside && unit.bloodGroup && <Button icon={Tag} onClick={() => unitLabels([unit])}>Label</Button>}<Button onClick={onClose}>Close</Button></>}>
        {!u ? (error ? <Problem text={error} onRetry={reload} /> : <Spinner />) : (
          <div className="gaps">
            <Facts columns={3} items={[
              ['State', <Badge key="s" tone={u.expired && inside ? 'red' : UNIT[unit.status][1]}>{u.expired && inside ? 'Over the date' : UNIT[unit.status][0]}</Badge>], ['Good until', `${fmtDate(unit.expiresAt)}${inside ? `, ${endOf(unit).toLowerCase()}` : ''}`], ['Place', inside && unit.storedIn],
              ['Donor', u.donorId && <button type="button" className="link" onClick={() => onDonor(u.donorId)}>{u.donor}</button>], ['Donation', u.donationNumber], ['From', unit.source], ['Collected', fmtDate(unit.collectedAt)], ['Thrown away', unit.discardedAt && `${fmtDate(unit.discardedAt)}, ${unit.discardedBy}`], ['Why', unit.discardReason],
            ]} />
            {u.matches.length > 0 && <div><h4 className="small-title">Patients</h4><MiniTable rows={u.matches} rowKey={x => x.match.id} columns={[
              { label: 'Patient', render: x => <Two top={<strong>{x.patient}</strong>} bottom={`MRN ${x.mrn.replace(/^MRN/, '')}${x.patientGroup ? `, ${x.patientGroup}` : ''}`} /> }, { label: 'What happened', render: x => <Two top={<Badge tone={MATCH[x.match.status][1]}>{MATCH[x.match.status][0]}</Badge>} bottom={x.match.startedAt ? fmtShort(x.match.startedAt) : fmtShort(x.match.issuedAt ?? x.match.matchedAt)} /> },
              { label: '', align: 'right', render: x => <Button small onClick={() => onRequest(x.requestId)} aria-label={`Open ${x.requestNumber}`}>Open request</Button> },
            ]} /></div>}
            <div><h4 className="small-title">Activity</h4><Activity entries={u.timeline} /></div>
          </div>
        )}
      </Modal>
      {asking === 'discard' && <FormDialog title={`Throw away ${unit.unitNumber}?`} width={460} columns={1} busy={busy} onClose={() => setAsking(null)} submitTone="danger" submitLabel="Throw away" onSubmit={body => send('discard', body, 'The unit is thrown away')} fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 200, suggestions: ['Expired', 'Bag leaks', 'Clots in the bag', 'Haemolysis', 'Fridge was too warm'] }]} />}
      {asking === 'store' && <FormDialog title="Change the place" width={420} columns={1} busy={busy} onClose={() => setAsking(null)} submitTone="primary" submitLabel="Save place" initial={{ storedIn: unit.storedIn }} onSubmit={body => send('store', body, 'Saved')} fields={[{ name: 'storedIn', label: 'Place', required: true, maxLength: 60, placeholder: 'e.g. Fridge 2, shelf B' }]} />}
    </>
  );
}

const KEEPS = { RED_CELLS: 42, WHOLE_BLOOD: 35, PLASMA: 365, CRYO: 365, PLATELETS: 5 };
/** A unit that another blood bank tested and sent. */
export function ReceiveDialog({ onClose, onDone }) {
  const { busy, save } = useSave();
  return (
    <FormDialog title="Unit from another blood bank" width={680} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitIcon={Plus} submitLabel="Take into the stock" initial={{ component: 'RED_CELLS', collectedOn: isoDate() }}
      onSubmit={async body => { const done = await save('post', '/blood-bank/units', body, data => `${data.unitNumber} is in the stock`); if (done) onDone(done); return done; }}
      fields={[
        { name: 'unitNumber', label: 'Number on the bag', required: true, span: 2, maxLength: 60, placeholder: 'Scan the label' }, { name: 'bloodGroup', label: 'Blood group', type: 'select', required: true, options: GROUPS },
        { name: 'component', label: 'What is in it', type: 'choice', required: true, options: pairs(COMPONENT) },
        { name: 'source', label: 'Which blood bank', required: true, span: 2, maxLength: 120 }, { name: 'volume', label: 'Volume', type: 'number', unit: 'mL', min: 5, max: 600, step: 1 },
        { name: 'collectedOn', label: 'Collected on', type: 'date', required: true, max: isoDate() }, { name: 'expiresOn', label: 'Use before', type: 'date', required: true, min: isoDate(), hint: v => `Keeps for at most ${KEEPS[v.component] ?? 42} days` }, { name: 'storedIn', label: 'Place', maxLength: 60, placeholder: 'e.g. Fridge 1' },
        { name: 'tested', type: 'checkbox', required: true, span: 'all', label: 'The label says that the unit was tested for HIV, hepatitis B and C, syphilis and malaria, and all tests were negative' },
      ]} />
  );
}
