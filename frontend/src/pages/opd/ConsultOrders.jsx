import { useState } from 'react';
import { Plus, Printer } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Choice, Empty, Note, Paper } from '../../components/module/ui';
import RxLines, { NEW_LINE } from '../../components/module/RxLines';
import Columns from '../../components/module/Columns';
import { words } from '../../components/module/format';
import { printDocument } from '../../components/module/print';
import { LAB_DONE, SCAN_DONE, papers } from './consultData';
import { LabTable, ScanTable } from './ConsultSummary';
import OrderForm from './OrderForm';

// ─── Orders ──────────────────────────────────────────────────────────────────

/** Everything that is ordered at this visit: chosen on the left, sent with one button, the results on the right. */
export function Orders({ visit, p, notes, orders, setOrders, examinations, labs, scans, mayEdit, hasPermission, renew }) {
  const about = notes.diagnosisDescription ? `OPD consult. Dx: ${notes.diagnosisDescription}` : `OPD consult. Appt: ${visit.appointmentNumber}`;
  // The visit waits for the results of what was sent here, so the names are kept
  const sent = done => {
    const of = scan => done.filter(d => (d.kind === 'scan') === scan).map(d => d.name);
    setOrders(o => ({ ...o, labs: [...o.labs, ...of(false)], scans: [...o.scans, ...of(true)] }));
    renew();
  };
  return (
    <Columns left={[
      <OrderForm key="new" patientId={p.id} doctorId={visit.doctor?.id} about={about} list={orders.list} setList={change => setOrders(o => ({ ...o, list: change(o.list) }))} scans={examinations} onSent={sent}
        locked={!mayEdit} sub={mayEdit ? undefined : 'You may only look at this visit.'} may={{ lab: mayEdit && hasPermission('LAB_CREATE'), scan: mayEdit && hasPermission('RADIOLOGY_CREATE') }} />,
    ]} right={[
        orders.labs.length + orders.scans.length > 0 && <SentNow key="sent" orders={orders} labs={labs} scans={scans} />,
        <Card key="labs" title="Laboratory" sub={labs.length ? undefined : 'No test on record'}>{labs.length > 0 && <LabTable labs={labs} p={p} most={12} />}</Card>,
        <Card key="scans" title="Radiology" sub={scans.length ? undefined : 'No examination on record'}>{scans.length > 0 && <ScanTable scans={scans} most={8} />}</Card>,
    ]} />
  );
}

function SentNow({ orders, labs, scans }) {
  const state = (list, name, field, done) => { const o = [...list].sort((a, b) => b.id - a.id).find(x => x[field] === name); return !o ? ['Sent', 'gray'] : done.includes(o.status) ? ['Result is there', 'green'] : [words(o.status), 'orange']; };
  const all = [...orders.labs.map(n => [n, ...state(labs, n, 'testName', LAB_DONE)]), ...orders.scans.map(n => [n, ...state(scans, n, 'procedure', SCAN_DONE)])];
  return (
    <Card title="Sent at this visit" sub="The visit can be completed when all results are there.">
      {all.map(([name, text, tone], i) => <div key={`${name}${i}`} className="pair" style={{ alignItems: 'center', borderTop: i ? `1px solid ${C.line}` : 0 }}><strong>{name}</strong><Badge tone={tone}>{text}</Badge></div>)}
    </Card>
  );
}

// ─── Prescription ────────────────────────────────────────────────────────────

export function Prescription({ visit, notes, signs, rows, setRows, medicines, allergies, ai, apply, mayEdit }) {
  const print = () => printDocument(papers({ visit, notes, vitals: signs, rows }).find(x => x.key === 'prescription').doc);

  return (
    <Card title="Prescription" sub="The pharmacy gets it when you save." action={
      <div style={{ display: 'flex', gap: 8 }}>
        <Button small icon={Printer} disabled={!rows.some(r => r.drugName)} onClick={print}>Print prescription</Button>
        {mayEdit && <Button small icon={Plus} onClick={() => setRows([...rows, NEW_LINE])}>Add medicine</Button>}
      </div>
    }>
      {!rows.length && <Empty>No medicine yet.</Empty>}
      {!rows.length && mayEdit && ai.data?.prescription && (
        <Note tone="blue"><strong>The AI suggests:</strong><div style={{ whiteSpace: 'pre-line', margin: '2px 0 10px' }}>{ai.data.prescription}</div><Button small onClick={apply}>Take over into the notes</Button></Note>
      )}
      {rows.length > 0 && <RxLines {...{ rows, setRows, medicines, allergies, mayEdit }} />}
    </Card>
  );
}

// ─── Documents ───────────────────────────────────────────────────────────────

export function Documents({ visit, notes, signs, rows }) {
  const all = papers({ visit, notes, vitals: signs, rows }), [key, setKey] = useState('summary');
  const { label, doc } = all.find(x => x.key === key);
  return (
    <Card title="Documents" sub="As they will be printed" action={
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}><Choice label="Document" options={all.map(x => [x.key, x.label])} value={key} onChange={setKey} /><Button small tone="primary" icon={Printer} onClick={() => printDocument(doc)}>Print {label.toLowerCase()}</Button></div>
    }>
      <div style={{ maxWidth: 860, margin: '0 auto', border: `1px solid ${C.line}`, borderRadius: 13 }}><Paper key={key} doc={doc} /></div>
    </Card>
  );
}
