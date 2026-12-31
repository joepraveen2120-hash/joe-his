// Everything of a stay that can be printed, in one list. The ward chart and the ICU chart show the same page.
import { useState } from 'react';
import { Eye, Printer } from 'lucide-react';
import { Badge, Button, Card, Choice, MiniTable, Modal, Paper, Problem, Two } from '../../components/module/ui';
import { useLoad } from '../../components/module/hooks';
import { fmtDateTime, fmtShort } from '../../components/module/format';
import { printDocument } from '../../components/module/print';
import { summaryPaper } from '../discharge/dischargeData';
import * as lab from '../lab/labData';
import * as scan from '../radiology/scanData';

/**
 * made: the papers that are written from the record at this moment: { key, name, about, doc() }.
 * stay: the admission, for its discharge summary; orders: its tests and scans, as useOrders gives them. word: “visit” in the emergency.
 */
export default function StayPapers({ stay, made, orders, summary: wanted, word = 'stay' }) {
  const summary = useLoad(wanted ? `/ipd/${stay.id}/discharge-summary` : null).data;
  const [kind, setKind] = useState(''), [open, setOpen] = useState(null);
  const { labs, scans } = orders, since = String(stay.admissionDate ?? '').slice(0, 10);
  const here = o => String(o.createdDate) >= since;
  const rows = [
    ...made.map(d => ({ ...d, kind: 'made', state: ['As of now', 'blue'] })),
    summary && { key: 'summary', kind: 'made', name: 'Discharge summary', about: summary.finalDiagnosis, at: stay.dischargeDate, state: stay.dischargeDate ? ['Final', 'green'] : ['Draft', 'orange'], doc: () => summaryPaper({ admission: stay, dischargeType: stay.dischargeType ?? 'REGULAR', exitedAt: stay.dischargeDate, summaryApprovedAt: stay.dischargeDate }, summary) },
    ...[
      ...(labs.data || []).filter(o => here(o) && !lab.isProcedure(o) && o.status === 'RELEASED').map(o => ({ key: `l${o.id}`, kind: 'lab', name: o.testName, about: o.orderNumber, at: o.releasedAt ?? o.createdDate, state: o.isCritical ? ['Critical result', 'red'] : ['Released', 'green'], doc: () => lab.reportPaper(o) })),
      ...(scans.data || []).filter(o => here(o) && ['APPROVED', 'DELIVERED'].includes(o.status)).map(o => ({ key: `s${o.id}`, kind: 'scan', name: o.procedure, about: o.orderNumber, at: o.approvedAt ?? o.createdDate, state: o.criticalFinding ? ['Critical finding', 'red'] : ['Approved', 'green'], doc: () => scan.reportPaper(o) })),
    ].sort((x, y) => String(y.at).localeCompare(String(x.at))),
  ].filter(Boolean);
  const many = k => rows.filter(r => r.kind === k).length, shown = rows.filter(r => !kind || r.kind === kind), doc = open && open.doc();
  const kinds = [['made', `This ${word}`], ['lab', 'Laboratory'], ['scan', 'Radiology']].filter(([k]) => many(k));

  return (
    <div className="gaps">
      {[labs, scans].filter(x => x.error).map((x, i) => <Problem key={i} text={x.error} onRetry={x.reload} />)}
      <Card title={`Documents of this ${word}`} sub="Reports appear here once they are released." action={kinds.length > 1 && <Choice label="Kind of document" value={kind} onChange={setKind} options={[['', `All ${rows.length}`], ...kinds.map(([k, label]) => [k, `${label} ${many(k)}`])]} />}>
        <MiniTable rows={shown} rowKey={r => r.key} empty="No document yet." columns={[
          { label: 'Document', render: r => <Two top={<strong>{r.name}</strong>} bottom={r.about} /> },
          { label: 'Kind', nowrap: true, render: r => ({ made: `Whole ${word}`, lab: 'Laboratory report', scan: 'Radiology report' })[r.kind] },
          { label: 'Date', nowrap: true, render: r => (r.at ? fmtShort(r.at) : 'Now') },
          { label: 'State', nowrap: true, render: r => <Badge tone={r.state[1]}>{r.state[0]}</Badge> },
          { label: '', align: 'right', render: r => (
            <span className="row-acts"><Button small icon={Eye} onClick={() => setOpen(r)} aria-label={`Show ${r.name}`}>Show</Button><Button small icon={Printer} onClick={() => printDocument(r.doc())} aria-label={`Print ${r.name}`}>Print</Button></span>
          ) },
        ]} />
      </Card>
      {open && (
        <Modal title={open.name} sub={[open.kind !== 'made' && open.about, open.at ? fmtDateTime(open.at) : 'Made from the record at this moment'].filter(Boolean).join(', ')} width={doc.wide ? 1120 : 860} onClose={() => setOpen(null)} footer={<><Button onClick={() => setOpen(null)}>Close</Button><Button tone="primary" icon={Printer} onClick={() => printDocument(doc)}>Print</Button></>}>
          <Paper doc={doc} />
        </Modal>
      )}
    </div>
  );
}
