import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Choice, Empty, Note } from '../../components/module/ui';
import { Combo } from '../../components/module/Form';
import { useNotify, useSave } from '../../components/module/hooks';
import { plural } from '../../components/module/format';
import { activeTests, testOf } from '../../components/module/labtests';
import { ORDER_PRIORITIES, PROCEDURES } from './consultData';

const KINDS = { lab: { label: 'Laboratory test', tone: 'blue' }, scan: { label: 'Radiology', tone: 'purple' }, procedure: { label: 'Procedure', tone: 'gray' } };

/**
 * Chooses tests, scans and procedures and sends them with one button: for a visit, a ward and the ICU.
 * list, setList: what is chosen and not sent yet. about: the reason that stands in every order until somebody writes another one. may: { lab, scan }, what this account may ask for.
 * scans: the examinations of the hospital. onSent(orders): those the server has taken.
 */
export default function OrderForm({ patientId, doctorId, about, list, setList, may, scans, onSent, sub, locked }) {
  const { save } = useSave();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const has = (kind, name) => list.some(o => o.kind === kind && o.key === name);

  const add = (kind, name, more) => setList(all => (all.some(x => x.kind === kind && x.key === name) ? all : [...all, { kind, key: name, name, priority: 'ROUTINE', ...more }]));
  const change = (order, more) => setList(all => all.map(x => (x.kind === order.kind && x.key === order.key ? { ...x, ...more } : x)));
  const remove = order => setList(all => all.filter(x => !(x.kind === order.kind && x.key === order.key)));

  const send = async () => {
    setBusy(true);
    const done = [];
    // One after the other, so that the numbers of the orders follow the list
    for (const o of list) {
      const common = { patientId, priority: o.priority }, note = o.note ?? about;
      const ok = await save('post', o.kind === 'scan' ? '/radiology/orders' : '/lab/orders', o.kind === 'scan'
        ? { ...common, referringDoctorId: doctorId, procedure: o.name, modality: o.modality || 'Other', clinicalHistory: note }
        : { ...common, doctorId, testName: o.name, testCategory: o.kind === 'procedure' ? 'Procedures' : testOf(o.name)?.kind ?? 'Laboratory', clinicalNotes: note });
      if (ok) done.push(o);
    }
    setBusy(false);
    if (!done.length) return;
    setList(all => all.filter(x => !done.some(d => d.kind === x.kind && d.key === x.key)));
    notify(`${plural(done.length, 'order')} sent`);
    onSent(done);
  };

  return (
    <Card title="New orders" sub={sub}>
      {(may.lab || may.scan) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          {may.lab && <Finder label="Laboratory test" options={activeTests().filter(t => !has('lab', t.name)).map(t => ({ value: t.name, label: t.name, detail: t.kind }))} onPick={name => add('lab', name)} />}
          {may.scan && <Finder label="Scan or X-ray" options={(scans || []).filter(x => !has('scan', x.procedureName)).map(x => ({ value: x.procedureName, label: x.procedureName, detail: x.modality }))} onPick={name => {
            const x = (scans || []).find(e => e.procedureName === name);
            add('scan', name, { modality: x?.modality, contrast: !!x?.contrastRequired, preparation: x?.preparationRequired || '' });
          }} />}
          {may.lab && <Finder label="Procedure" options={PROCEDURES.filter(n => !has('procedure', n)).map(n => ({ value: n, label: n }))} onPick={name => add('procedure', name)} />}
        </div>
      )}
      {!locked && !may.lab && !may.scan && <Note tone="gray">Your account may not order tests or scans.</Note>}
      {(may.lab || may.scan) && !list.length && <Empty>Choose what to order. It is sent when you press Send.</Empty>}
      {list.map(o => (
        <div key={`${o.kind}-${o.key}`} style={{ borderTop: `1px solid ${C.line}`, marginTop: 16, paddingTop: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Badge tone={KINDS[o.kind].tone}>{o.kind === 'scan' ? o.modality : KINDS[o.kind].label}</Badge>
            <input className="field" aria-label={`Name of the order ${o.key}`} value={o.name} onChange={e => change(o, { name: e.target.value })} style={{ flex: 1, minWidth: 0, fontWeight: 600 }} />
            <button type="button" className="close" style={{ margin: 0 }} aria-label={`Remove ${o.name}`} title="Remove" onClick={() => remove(o)}><X size={18} /></button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 10 }}>
            <Choice label={`Priority of ${o.name}`} options={ORDER_PRIORITIES} value={o.priority} onChange={priority => change(o, { priority })} />
            <input className="field" aria-label={`Reason for ${o.name}`} title="Reason and clinical notes" value={o.note ?? about} onChange={e => change(o, { note: e.target.value })} style={{ flex: '1 1 220px', width: 'auto', minWidth: 0 }} />
          </div>
          {(o.contrast || o.preparation) && <div style={{ marginTop: 8, color: C.amber, fontSize: 14, fontWeight: 500 }}>{[o.contrast && 'With contrast: check allergies and kidney function.', o.preparation && `Preparation: ${o.preparation}.`].filter(Boolean).join(' ').replace(/\.\.$/, '.')}</div>}
        </div>
      ))}
      {list.length > 0 && <Button tone="primary" icon={Send} busy={busy} onClick={send} style={{ marginTop: 18 }}>Send {plural(list.length, 'order')}</Button>}
    </Card>
  );
}

/** A search that adds what is chosen and is empty again. */
function Finder({ label, options, onPick }) {
  return <Combo common={{ className: 'field', 'aria-label': `Add ${label.toLowerCase()}` }} value="" options={options} placeholder={`${label}…`} free={text => `Order “${text}”`} onChange={value => value && onPick(value)} />;
}
