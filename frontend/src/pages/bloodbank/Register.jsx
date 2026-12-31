// Which patient got which unit, and what was thrown away: the register that the authorities may ask for.
import { useState } from 'react';
import { CheckCircle2, Download, Printer, Send, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { Badge, Button, DataTable, Problem, Spinner, StatStrip, Two } from '../../components/module/ui';
import { useLoad } from '../../components/module/hooks';
import { printDocument } from '../../components/module/print';
import { saveTable } from '../../components/module/csv';
import { fmtDate, fmtDateTime, fmtShort, matches, mrnOf } from '../../components/module/format';
import { registerPaper } from './bloodPapers';
import { Group } from './Transfusion';
import { COMPONENT, MATCH, REACTION } from './bloodData';

export default function Register({ round, dates, search, onUnit, onRequest }) {
  const list = useLoad('/blood-bank/register', { from: dates[0], to: dates[1] }, round), [show, setShow] = useState('');
  if (!list.data) return list.error ? <Problem text={list.error} onRetry={list.reload} /> : <Spinner />;
  const { uses, discarded } = list.data, tile = key => ({ active: show === key, onClick: () => setShow(show === key ? '' : key) }), state = u => u.match.status, thrown = show === 'THROWN';
  const rows = uses.filter(u => (!show || (show === 'REACTION' ? u.match.reactionAt : state(u) === show)) && matches(search, u.patient, u.mrn, u.requestNumber, u.match.unit.unitNumber, u.match.unit.bloodGroup, u.match.collectedBy));
  const away = discarded.filter(u => matches(search, u.unitNumber, u.bloodGroup, u.discardReason, COMPONENT[u.component]));
  const save = () => saveTable('blood-register', ['Handed out', 'Unit', 'Group', 'Component', 'Patient', 'MRN', 'Group of the patient', 'Request', 'Compared by', 'Taken along by', 'Started', 'Started by', 'Second person', 'Ended', 'mL', 'State', 'Reaction'],
    uses.map(({ match: m, ...u }) => [fmtDateTime(m.issuedAt), m.unit.unitNumber, m.unit.bloodGroup, COMPONENT[m.unit.component], u.patient, mrnOf(u.mrn), u.patientGroup, u.requestNumber, m.checkedBy, m.collectedBy, m.startedAt && fmtDateTime(m.startedAt), m.startedBy, m.secondCheck, m.endedAt && fmtDateTime(m.endedAt), m.volumeGiven, MATCH[m.status][0], m.reactionAt && REACTION[m.reaction][0]]));
  return (
    <>
      {list.error && <Problem text={list.error} onRetry={list.reload} />}
      <StatStrip items={[
        { label: 'Units handed out', value: uses.length, icon: Send, active: !show, onClick: () => setShow('') }, { label: 'Given', value: uses.filter(u => state(u) === 'GIVEN').length, icon: CheckCircle2, ...tile('GIVEN') }, { label: 'Came back', value: uses.filter(u => state(u) === 'RETURNED').length, icon: Undo2, ...tile('RETURNED') },
        { label: 'Reactions', value: uses.filter(u => u.match.reactionAt).length, icon: TriangleAlert, tone: 'red', ...tile('REACTION') }, { label: 'Thrown away', value: discarded.length, icon: Trash2, ...tile('THROWN') },
      ]} />
      {thrown ? (
        <DataTable rows={away} onOpen={u => onUnit(u.id)} openLabel="Open" empty="No unit was thrown away in this time." columns={[
          { label: 'Date', nowrap: true, render: u => fmtDate(u.discardedAt) }, { label: 'Group', width: 70, render: u => <Group group={u.bloodGroup} /> }, { label: 'Unit', nowrap: true, render: u => <Two mono top={u.unitNumber} bottom={COMPONENT[u.component]} /> }, { label: 'Reason', minWidth: 220, render: u => u.discardReason }, { label: 'By', render: u => u.discardedBy },
        ]} />
      ) : (
        <DataTable rows={rows} rowKey={u => u.match.id} onOpen={u => onRequest(u.requestId)} openLabel="Open" empty="No unit was handed out in this time." columns={[
          { label: 'Handed out', nowrap: true, render: u => <Two top={fmtShort(u.match.issuedAt)} bottom={u.match.issuedBy} /> }, { label: 'Group', width: 70, render: u => <Group group={u.match.unit.bloodGroup} /> },
          { label: 'Unit', nowrap: true, render: u => <Two mono top={<button type="button" className="link" style={{ fontWeight: 500 }} onClick={() => onUnit(u.match.unit.id)}>{u.match.unit.unitNumber}</button>} bottom={COMPONENT[u.match.unit.component]} /> },
          { label: 'Patient', minWidth: 130, render: u => <Two top={<strong>{u.patient}</strong>} bottom={`MRN ${mrnOf(u.mrn)}${u.patientGroup ? `, ${u.patientGroup}` : ''}`} /> },
          { label: 'Transfusion', minWidth: 150, render: ({ match: m }) => (m.startedAt ? <Two top={`${fmtShort(m.startedAt)}${m.endedAt ? ` to ${fmtShort(m.endedAt).split(', ').at(-1)}` : ''}`} bottom={[m.volumeGiven !== null && `${m.volumeGiven} mL`, m.startedBy].filter(Boolean).join(', ')} /> : '—') },
          { label: 'State', minWidth: 140, render: ({ match: m }) => <Two top={<Badge tone={m.reactionAt ? 'red' : MATCH[m.status][1]}>{m.reactionAt ? `Reaction: ${REACTION[m.reaction][0].toLowerCase()}` : MATCH[m.status][0]}</Badge>} bottom={m.returnReason || (m.reactionAt && (m.finding ? 'Examined' : 'Finding is open'))} /> },
        ]} />
      )}
      {(uses.length > 0 || discarded.length > 0) && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}><Button icon={Printer} onClick={() => printDocument(registerPaper(uses, discarded, dates))}>Print this register</Button><Button icon={Download} onClick={save}>Save as a file</Button></div>}
    </>
  );
}
