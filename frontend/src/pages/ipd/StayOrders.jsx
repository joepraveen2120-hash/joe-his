// Tests and scans of a patient in a bed. The ward chart and the ICU chart show the same sections.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Choice, Empty, MiniTable, Problem, Spinner, Two } from '../../components/module/ui';
import { useLoad } from '../../components/module/hooks';
import { doctorName, fmtShort, signedInDoctor, span } from '../../components/module/format';
import { asResult, byTest } from '../../components/module/results';
import { Labs, Radiology } from '../emr/EmrResults';
import * as lab from '../lab/labData';
import * as scan from '../radiology/scanData';
import OrderForm from '../opd/OrderForm';

const short = (text, most = 90) => (text?.length > most ? `${text.slice(0, most).trimEnd()}…` : text);

/** One line for a test, a procedure or a scan. */
const labRow = o => {
  const procedure = lab.isProcedure(o), [text, tone] = lab.stateOf(o), released = o.status === 'RELEASED';
  return { key: `l${o.id}`, id: o.id, kind: procedure ? 'procedure' : 'lab', name: o.testName, number: o.orderNumber, at: o.createdDate, doctor: o.doctor, priority: lab.PRIORITY[o.priority], text: procedure && !released ? 'To do' : text, tone, open: !released, result: released ? short(lab.resultLine(o)) : null, critical: released && o.isCritical };
};
const scanRow = o => {
  const { state, tone } = scan.stateOf(o.status), ready = ['APPROVED', 'DELIVERED'].includes(o.status);
  return { key: `s${o.id}`, id: o.id, kind: 'scan', name: o.procedure, number: o.orderNumber, at: o.createdDate, doctor: o.referringDoctor, priority: scan.PRIORITY[o.priority], text: state, tone, open: !ready, result: ready ? short(o.impression) : o.scheduledAt && !scan.hasReport(o) ? `Planned for ${fmtShort(o.scheduledAt)}` : null, critical: !!o.criticalFinding };
};

/** The orders of the patient, what is chosen and not sent yet, and what this account may do. active: the patient is still here. */
export function useOrders(stay, active) {
  const { hasPermission } = useAuth();
  const p = stay?.patient, sees = { labs: hasPermission('LAB_VIEW', 'OPD_VIEW', 'EMR_VIEW', 'EMERGENCY_EDIT'), scans: hasPermission('RADIOLOGY_VIEW', 'OPD_VIEW', 'EMR_VIEW', 'EMERGENCY_EDIT') };
  const labs = useLoad(p && sees.labs ? `/lab/orders/patient/${p.id}` : null), scans = useLoad(p && sees.scans ? `/radiology/orders/patient/${p.id}` : null);
  const [list, setList] = useState([]);
  const since = String(stay?.admissionDate ?? '').slice(0, 10), until = stay?.until ?? '9999';  // until: what is ordered after an emergency visit belongs to the ward
  const rows = useMemo(() => [...(labs.data || []).map(labRow), ...(scans.data || []).map(scanRow)].filter(r => String(r.at) >= since && String(r.at) <= until).sort((a, b) => String(b.at).localeCompare(String(a.at))), [labs.data, scans.data, since, until]);
  return { labs, scans, list, setList, rows, sees, open: rows.filter(r => r.open).length, may: { lab: !!active && hasPermission('LAB_CREATE'), scan: !!active && hasPermission('RADIOLOGY_CREATE') } };
}

/** New orders on the left, what is still open beside them, and below everything that was ordered during this stay. word: “visit” in the emergency. */
export function StayOrders({ stay, reason, orders, doctors, word = 'stay' }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const { labs, scans, list, setList, rows, may } = orders, [show, setShow] = useState('');
  const examinations = useLoad(may.scan ? '/radiology/procedures' : null);
  const doctor = signedInDoctor(doctors || [], user) ?? stay.doctor, open = rows.filter(r => r.open), orderer = may.lab || may.scan;
  const shown = rows.filter(r => !show || (show === 'open' ? r.open : r.kind === show)), many = kind => rows.filter(r => r.kind === kind).length;
  const go = r => (r.kind === 'scan' ? hasPermission('RADIOLOGY_VIEW') && (() => navigate(`/radiology?id=${r.id}`)) : hasPermission('LAB_VIEW') && (() => navigate(`/lab?order=${r.id}`)));
  if ([labs, scans].some(x => x.loading && !x.data)) return <Spinner />;
  return (
    <div className="gaps">
      {[labs, scans].filter(x => x.error).map((x, i) => <Problem key={i} text={x.error} onRetry={x.reload} />)}
      {orderer && (
        <div className="two">
          <OrderForm patientId={stay.patient.id} doctorId={doctor?.id} about={reason} list={list} setList={setList} may={may} scans={examinations.data} sub={doctor ? `In the name of ${doctorName(doctor)}` : 'No doctor is named yet'} onSent={() => { labs.reload(); scans.reload(); }} />
          <Card title="Still open" sub="A result appears in this record as soon as it is released.">
            {!open.length && <Empty>Nothing is open.</Empty>}
            {open.map((r, i) => (
              <div key={r.key} className="pair" style={{ alignItems: 'center', padding: '8px 0', borderTop: i ? `1px solid ${C.line}` : 0 }}>
                <span style={{ minWidth: 0 }}><strong>{r.name}</strong><span className="second">{[`for ${span(r.at)}`, r.priority?.[1] && r.priority[0]].filter(Boolean).join(', ')}</span></span><Badge tone={r.tone ?? 'orange'}>{r.text}</Badge>
              </div>
            ))}
          </Card>
        </div>
      )}
      <Card title={`Orders of this ${word}`} action={<Choice label="Orders" value={show} onChange={setShow} options={[['', `All ${rows.length}`], ['open', `Open ${open.length}`], ['lab', `Laboratory ${many('lab')}`], ['scan', `Radiology ${many('scan')}`], many('procedure') > 0 && ['procedure', `Procedures ${many('procedure')}`]].filter(Boolean)} />}>
        <MiniTable rows={shown} rowKey={r => r.key} empty={show ? 'No order of this kind.' : `Nothing was ordered during this ${word}.`} columns={[
          { label: 'Order', render: r => <Two top={<strong>{r.name}</strong>} bottom={r.number} /> }, { label: 'Ordered', nowrap: true, render: r => <Two top={fmtShort(r.at)} bottom={r.doctor && doctorName(r.doctor)} /> },
          { label: 'Priority', nowrap: true, render: r => (r.priority?.[1] ? <Badge tone={r.priority[1]}>{r.priority[0]}</Badge> : r.priority?.[0] ?? '—') }, { label: 'State', nowrap: true, render: r => <Badge tone={r.tone ?? 'orange'}>{r.text}</Badge> },
          { label: 'Result', render: r => (r.result ? <span style={r.critical ? { color: C.red, fontWeight: 600 } : undefined}>{r.result}</span> : <span style={{ color: C.mut }}>—</span>) },
          { label: '', align: 'right', render: r => go(r) && <Button small onClick={go(r)} aria-label={`Open ${r.name}`}>Open</Button> },
        ]} />
      </Card>
    </div>
  );
}

/** The laboratory results of the patient with their course, from this stay and from before. */
export function LabResults({ patient, orders }) {
  const { labs } = orders, list = useMemo(() => (labs.data || []).filter(o => !lab.isProcedure(o)).map(asResult), [labs.data]), tests = useMemo(() => byTest([...list], patient), [list, patient]);
  if (!labs.data) return labs.error ? <Problem text={labs.error} onRetry={labs.reload} /> : <Spinner />;
  return <Labs key={tests.length ? 'some' : 'none'} tests={tests} labs={list} patient={patient} />;
}
export function ScanReports({ orders }) {
  const { hasPermission } = useAuth(), { scans } = orders;
  if (!scans.data) return scans.error ? <Problem text={scans.error} onRetry={scans.reload} /> : <Spinner />;
  return <Radiology d={{ radiology: scans.data }} hasPermission={hasPermission} />;
}

