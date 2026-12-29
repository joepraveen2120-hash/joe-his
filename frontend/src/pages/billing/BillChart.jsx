import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BadgePercent, ClipboardList, FileCheck2, History, ListPlus, Lock, Pencil, Printer, ShieldCheck, Undo2, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, Empty, Facts, Kpis, MiniTable, Note, Pick, RecordShell, Stack, Two, WorkflowCard } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { useLoad, useRecord } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtDateTime, isoDate, money, plural, words } from '../../components/module/format';
import { CATEGORIES, KIND, MODES, SOURCE, balanceOf, billState, printInvoice, printReceipt } from './billData';

export default function BillChart({ id, place }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const { data: d, loading, error, reload, busy, run } = useRecord(`/billing/bills/${id}`);
  const [dialog, setDialog] = useState(null);
  const bill = d?.bill;
  const live = bill && bill.status !== 'CANCELLED', open = live && bill.stage === 'OPEN';
  const mayEdit = hasPermission('BILLING_EDIT'), mayCollect = hasPermission('BILLING_CREATE');
  const base = `/billing/bills/${id}`;
  const section = place.section || 'overview', go = place.setSection;
  const lines = (d?.items || []).filter(i => i.active !== false);
  const unpriced = lines.filter(i => i.priceConfirmed === false);
  const stay = bill?.admission, visit = bill?.appointment;
  const common = { d, bill, lines, unpriced, live, open, mayEdit, mayCollect, busy, run, base, go, setDialog };

  const sections = [
    { key: 'overview', label: 'Overview', icon: ClipboardList, group: 'Bill' },
    { key: 'charges', label: 'Charges', icon: ListPlus, group: 'Bill', flag: open && unpriced.length ? unpriced.length : null },
    { key: 'concession', label: 'Concession', icon: BadgePercent, group: 'Bill', flag: Number(bill?.concession) > 0 },
    { key: 'insurance', label: 'Insurance', icon: ShieldCheck, group: 'Money', hidden: bill && !stay },
    { key: 'payments', label: 'Payments', icon: Wallet, group: 'Money' },
    { key: 'finalize', label: 'Finalize', icon: Lock, group: 'Closing', flag: bill?.stage === 'FINALIZED' },
    { key: 'invoice', label: 'Invoice', icon: Printer, group: 'Closing' },
    { key: 'activity', label: 'Activity', icon: History, group: 'Closing' },
  ];

  return (
    <>
      <RecordShell backLabel="Back to Billing" onBack={place.close} patient={bill?.patient} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
        chips={bill && <><Chip mono tone="green">{bill.billNumber}</Chip><Chip>{bill.billType === 'IPD' ? `Inpatient · ${stay?.admissionNumber ?? ''}` : visit ? `Outpatient · ${visit.appointmentNumber}` : 'Walk-in'}</Chip><Chip>Payer: {bill.payer || 'Self'}</Chip></>}
        right={bill && (stay ?? visit) && <><div style={{ color: C.ink, fontWeight: 600, fontSize: 13 }}>{doctorName((stay ?? visit).doctor)}</div><div>{(stay ?? visit).department?.name}{stay?.bed ? ` · ${stay.bed.ward?.wardName ?? stay.ward?.wardName ?? ''} ${stay.bed.bedNumber}` : visit ? ` · ${fmtDate(visit.appointmentDate)}` : ''}</div></>}
        actions={bill && <><Badge tone={billState(bill).tone}>{billState(bill).label}</Badge><Button small icon={Printer} onClick={() => printInvoice(d)}>Print</Button></>}>
        {d && (
          <>
            {bill.status === 'CANCELLED' && <Note tone="gray">This bill was cancelled{bill.cancelReason ? `: ${bill.cancelReason}` : ''}. It accepts no more charges or payments.</Note>}
            {d.missedCharges.length > 0 && live && (
              <Note tone="orange" icon={AlertTriangle}><strong>{plural(d.missedCharges.length, 'charge')} recorded after the bill was finalized</strong> ({d.missedCharges.slice(0, 3).map(c => c.name).join(', ')}{d.missedCharges.length > 3 ? '…' : ''}). Reopen the bill to add {d.missedCharges.length === 1 ? 'it' : 'them'}{d.insuranceCase?.claimSubmittedAt ? ', or raise a supplementary bill: the insurance claim is already sent' : ''}.</Note>
            )}
            {section === 'overview' && <Overview {...common} />}
            {section === 'charges' && <Charges {...common} />}
            {section === 'concession' && <Concession {...common} userName={user?.fullName} />}
            {section === 'insurance' && <InsuranceShare {...common} openCase={hasPermission('INSURANCE_VIEW') && d.insuranceCase ? () => navigate(`/insurance?id=${d.insuranceCase.id}`) : null} openInsurance={hasPermission('INSURANCE_CREATE') ? () => navigate('/insurance?tab=without') : null} />}
            {section === 'payments' && <Payments {...common} />}
            {section === 'finalize' && <Finalize {...common} />}
            {section === 'invoice' && <Invoice {...common} />}
            {section === 'activity' && <Card title="Activity"><Activity entries={d.timeline} /></Card>}
          </>
        )}
      </RecordShell>
      {dialog && <Dialog {...common} dialog={dialog} onClose={() => setDialog(null)} />}
    </>
  );
}

const sumBy = lines => {
  const all = new Map();
  lines.forEach(i => { const x = all.get(i.serviceCategory) || { id: i.serviceCategory, name: i.serviceCategory, count: 0, amount: 0 }; x.count++; x.amount += Number(i.netAmount || 0); all.set(i.serviceCategory, x); });
  return [...all.values()].sort((a, b) => b.amount - a.amount);
};
const strongRow = (label, value, columns) => <tr><td colSpan={columns - 1} style={{ padding: '9px 10px', textAlign: 'right', fontSize: 13, color: C.sub }}>{label}</td><td style={{ padding: '9px 10px', textAlign: 'right', fontSize: 14, fontWeight: 700, color: C.ink, whiteSpace: 'nowrap' }}>{value}</td></tr>;

// ─── Overview ────────────────────────────────────────────────────────────────

function Overview({ d, bill, lines, unpriced, live, open, go, mayCollect }) {
  const balance = balanceOf(bill), c = d.insuranceCase;
  const paid = balance.tone !== 'red' && balance.tone !== 'orange';
  return (
    <>
      <Kpis items={[
        { label: 'Net amount', value: money(bill.netAmount), sub: Number(bill.discount) > 0 ? `after ${money(bill.discount)} discount` : plural(lines.length, 'charge') },
        { label: open ? 'Approved by insurer' : 'Insurer’s share', value: Number(bill.insuranceAmount) > 0 ? money(bill.insuranceAmount) : '—', sub: c ? c.payer?.payerName : 'no insurance case' },
        { label: 'Patient’s share', value: money(bill.patientPayable) },
        { label: 'Patient paid', value: money(bill.patientPaid) },
        { label: balance.label, value: money(balance.amount), tone: { red: 'red', orange: 'orange' }[balance.tone] },
      ]} />
      <Stack columns={2}>
        <WorkflowCard title="Billing steps" steps={[
          { label: 'All charges on the bill', done: live && !open && d.missedCharges.length === 0, problem: d.missedCharges.length > 0, detail: open ? 'Bed, visits, tests, medicines and procedures come in on their own' : d.missedCharges.length ? `${plural(d.missedCharges.length, 'charge')} missing` : plural(lines.length, 'charge'), go: () => go('charges') },
          { label: 'Every charge has a price', done: unpriced.length === 0, detail: unpriced.length ? `${unpriced.length} without a price` : 'Prices come from the masters', go: () => go('charges') },
          bill.admission && { label: 'Insurance approval', optional: !c, done: !!c && Number(bill.insuranceAmount) > 0, detail: c ? `${c.payer?.payerName ?? 'Insurer'} · ${Number(c.approvedAmount) > 0 ? `${money(c.approvedAmount)} approved` : 'nothing approved yet'}` : 'Patient pays: no insurance case', go: () => go('insurance') },
          { label: 'Bill finalized', done: bill.stage === 'FINALIZED', detail: bill.finalizedAt ? `${bill.finalizedBy}, ${fmtDateTime(bill.finalizedAt)}` : 'Fixes the charges, before the final payment', go: () => go('finalize') },
          { label: 'Patient’s share settled', done: bill.stage === 'FINALIZED' && paid, detail: balance.amount ? `${balance.label}: ${money(balance.amount)}` : balance.label, go: () => go('payments') },
        ].filter(Boolean)} />
        <Card title="Charges by type" action={<Button small tone="soft" onClick={() => go('charges')}>All charges</Button>}>
          <MiniTable rows={sumBy(lines)} empty="No charges yet." columns={[{ label: 'Type', render: r => r.name }, { label: 'Lines', align: 'right', render: r => r.count }, { label: 'Amount', align: 'right', render: r => money(r.amount) }]} foot={<>{strongRow('Total of charges, with tax', money(sumBy(lines).reduce((a, r) => a + r.amount, 0)), 3)}</>} />
        </Card>
        <Card title="Last payments" action={mayCollect && live && <Button small tone="soft" onClick={() => go('payments')}>Payments</Button>}>
          <MiniTable rows={[...d.payments].reverse().slice(0, 5)} empty="Nothing received yet." columns={[{ label: 'Date', nowrap: true, render: p => fmtDateTime(p.paidAt) }, { label: 'Type', render: p => <Badge tone={KIND[p.kind]?.tone}>{KIND[p.kind]?.label}</Badge> }, { label: 'Mode', render: p => (p.mode ? words(p.mode) : '—') }, { label: 'Amount', align: 'right', render: p => <strong>{p.kind === 'REFUND' ? '−' : ''}{money(p.amount)}</strong> }]} />
        </Card>
        <Card title="Bill details">
          <Facts items={[['Opened', fmtDateTime(bill.billDate)], ['Payer', bill.payer || 'Self'], ['Finalized', bill.finalizedAt && `${fmtDateTime(bill.finalizedAt)} by ${bill.finalizedBy}`], ['Concession', Number(bill.concession) > 0 && `${money(bill.concession)}, approved by ${bill.concessionApprovedBy}: ${bill.concessionReason}`, true], ['Remarks', bill.remarks, true]]} />
        </Card>
      </Stack>
    </>
  );
}

// ─── Charges ─────────────────────────────────────────────────────────────────

function Charges({ d, bill, lines, unpriced, open, mayEdit, busy, run, base, setDialog }) {
  const services = useLoad(open && mayEdit ? '/services/active' : null);
  const [category, setCategory] = useState('');
  const canChange = open && mayEdit;
  const removed = d.items.filter(i => i.active === false);
  const shown = lines.filter(i => !category || i.serviceCategory === category);
  const list = useMemo(() => (services.data || []).map(s => ({ value: s.id, label: s.serviceName, detail: [s.department?.name, s.serviceCategory, money(s.sellingPrice)].filter(Boolean).join(' · ') })), [services.data]);
  const price = v => services.data?.find(s => String(s.id) === v.serviceId);

  return (
    <Stack>
      {!open && bill.status !== 'CANCELLED' && <Note icon={Lock}>The bill is finalized, so its charges are fixed. Reopen it under Finalize to change them.</Note>}
      {unpriced.length > 0 && open && <Note tone="red">{plural(unpriced.length, 'charge')} without a price: {unpriced.map(i => i.serviceName).join(', ')}. Set a price or remove {unpriced.length === 1 ? 'it' : 'them'} before you finalize.</Note>}
      <Card title={`Charges (${lines.length})`} sub="Bed nights, doctor visits, tests, medicines and procedures come in from their departments." action={
        <div style={{ display: 'flex', gap: 8 }}>
          <Pick label="Type" width={170} value={category} onChange={setCategory} all="All types" options={CATEGORIES.filter(c => lines.some(i => i.serviceCategory === c))} />
          {canChange && <Button busy={busy} onClick={() => run('post', `${base}/refresh`, {}, 'Charges are up to date')}>Bring in new charges</Button>}
        </div>}>
        <MiniTable rows={shown} empty="No charges yet." columns={[
          { label: 'Date', nowrap: true, render: i => fmtDate(i.serviceDate) },
          { label: 'Charge', render: i => <Two top={<span style={{ fontWeight: 500 }}>{i.serviceName}</span>} bottom={[...new Set([i.department, SOURCE[i.sourceType]])].filter(Boolean).join(' · ')} /> },
          { label: 'Type', render: i => i.serviceCategory },
          { label: 'Qty', align: 'right', render: i => i.quantity },
          { label: 'Rate', align: 'right', nowrap: true, render: i => (i.priceConfirmed === false ? <Badge tone="red">No price</Badge> : money(i.unitCost)) },
          { label: 'Discount', align: 'right', nowrap: true, render: i => (Number(i.discount) ? money(i.discount) : '—') },
          { label: 'Tax', align: 'right', nowrap: true, render: i => (Number(i.tax) ? money(i.tax) : '—') },
          { label: 'Amount', align: 'right', nowrap: true, render: i => <strong>{money(i.netAmount)}</strong> },
          ...(canChange ? [{ label: '', align: 'right', nowrap: true, render: i => <span style={{ display: 'inline-flex', gap: 6 }}><Button small icon={Pencil} aria-label={`Change ${i.serviceName}`} onClick={() => setDialog({ type: 'edit', i })}>Change</Button><Button small tone="danger" aria-label={`Remove ${i.serviceName}`} onClick={() => setDialog({ type: 'remove', i })}>Remove</Button></span> }] : []),
        ]} foot={<>{strongRow(category ? `${category} in total` : 'Total', money(shown.reduce((a, i) => a + Number(i.netAmount || 0), 0)), canChange ? 9 : 8)}</>} />
      </Card>
      {canChange && (
        <Card title="Add a charge" sub="For services that no department records, such as an ambulance or a document fee.">
          <Form draftKey="charge" columns={6} busy={busy} submitLabel="Add Charge" initial={{ quantity: 1, how: 'list' }} onSubmit={({ how, ...body }) => run('post', `${base}/items`, body, `${how === 'list' ? 'Service' : body.serviceName} added`)}
            change={(v, name) => (name === 'serviceId' && price(v) ? { unitCost: String(price(v).sellingPrice ?? '') } : name === 'how' ? { serviceId: '', serviceName: '', unitCost: '' } : null)}
            fields={[
              { name: 'how', label: 'From', type: 'select', required: true, options: [{ value: 'list', label: 'Service list' }, { value: 'free', label: 'Free text' }] },
              { name: 'serviceId', label: 'Service', type: 'combo', numeric: true, required: true, span: 2, show: v => v.how === 'list', options: list, placeholder: services.loading ? 'Loading services…' : 'Type a service or department' },
              { name: 'serviceName', label: 'Description', required: true, maxLength: 100, show: v => v.how === 'free' }, { name: 'serviceCategory', label: 'Type', type: 'select', options: CATEGORIES, show: v => v.how === 'free' },
              { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1, max: 10000, step: 1 }, { name: 'unitCost', label: 'Rate', type: 'number', required: true, min: 0, step: 0.01, unit: '₹' }, { name: 'serviceDate', label: 'Date', type: 'date', max: () => isoDate(), hint: 'Empty means today' },
            ]} />
        </Card>
      )}
      {removed.length > 0 && (
        <Card title={`Taken off the bill (${removed.length})`}>
          <MiniTable rows={removed} columns={[{ label: 'Date', nowrap: true, render: i => fmtDate(i.serviceDate) }, { label: 'Charge', render: i => i.serviceName }, { label: 'Amount', align: 'right', render: i => money(i.netAmount) }, { label: '', align: 'right', render: i => canChange && <Button small icon={Undo2} busy={busy} onClick={() => run('put', `${base}/items/${i.id}`, { active: true }, `${i.serviceName} is back on the bill`)}>Put back</Button> }]} />
        </Card>
      )}
    </Stack>
  );
}

// ─── Concession, insurance, payments, closing ────────────────────────────────

function Concession({ bill, open, mayEdit, busy, run, base }) {
  const given = Number(bill.concession) > 0;
  return (
    <Stack>
      {given && <Card title="Concession on this bill"><Facts columns={3} items={[['Amount', money(bill.concession)], ['Approved by', bill.concessionApprovedBy], ['Reason', bill.concessionReason]]} /></Card>}
      {open && mayEdit ? (
        <Card title={given ? 'Change the concession' : 'Give a concession'} sub={`On the whole bill, up to ${money(Number(bill.subtotal) - Number(bill.discount) + Number(bill.concession || 0))}. For a discount on one charge use Change under Charges.`}>
          <Form key={String(bill.concession)} draftKey="concession" columns={3} busy={busy} submitLabel="Save Concession" initial={given ? { amount: bill.concession, reason: bill.concessionReason, approvedBy: bill.concessionApprovedBy } : {}} onSubmit={body => run('post', `${base}/concession`, body, Number(body.amount) ? 'Concession saved' : 'Concession removed')} keep
            fields={[
              { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, max: Number(bill.subtotal) - Number(bill.discount) + Number(bill.concession || 0), step: 0.01, unit: '₹', hint: given ? '0 removes the concession' : undefined },
              { name: 'reason', label: 'Reason', required: v => Number(v.amount) > 0, maxLength: 255, suggestions: ['Senior citizen', 'Staff or family of staff', 'Financial hardship', 'Management decision', 'Package rate'] },
              { name: 'approvedBy', label: 'Approved by', required: v => Number(v.amount) > 0, maxLength: 100 },
            ]} />
        </Card>
      ) : !given && <Card><Empty>{open ? 'No concession on this bill.' : 'No concession was given on this bill.'}</Empty></Card>}
    </Stack>
  );
}

function InsuranceShare({ d, bill, open, openCase, openInsurance }) {
  const c = d.insuranceCase;
  if (!c) return <Card title="Insurance"><Empty action={openInsurance && <Button onClick={openInsurance}>Open Insurance</Button>}>No insurance case for this admission, so the patient pays the bill.</Empty></Card>;
  return (
    <Stack>
      <Card title="Insurance case" sub={c.caseNumber} action={openCase && <Button small onClick={openCase}>Open Case</Button>}>
        <Facts columns={3} items={[['Insurer', c.payer?.payerName], ['TPA', c.tpaName], ['Policy', c.policyNumber], ['Status', words(c.status)], ['Approved', money(c.approvedAmount)], ['Co-pay', c.copayPercent && `${c.copayPercent}%`], ['Sum insured', c.sumInsured && money(c.sumInsured)], ['Balance of the policy', c.availableBalance && money(c.availableBalance)], ['Room rent limit', c.roomRentLimit && `${money(c.roomRentLimit)} per day`]]} />
      </Card>
      <Card title="How the bill is shared">
        <Facts columns={4} items={[['Net amount', money(bill.netAmount)], [open ? 'Approved by insurer' : 'Insurer pays', money(bill.insuranceAmount)], ['Patient pays', money(bill.patientPayable)], ['Claim', c.claimSubmittedAt ? `Sent ${fmtDate(c.claimSubmittedAt)}` : 'Not sent yet']]} />
        {open && <Note style={{ margin: '14px 0 0' }} icon={ShieldCheck}>The insurer’s share follows its approvals. The final approval, after you finalize the bill, sets the last amount.</Note>}
      </Card>
    </Stack>
  );
}

function Payments({ d, bill, live, open, mayEdit, mayCollect, busy, run, base, setDialog }) {
  const balance = balanceOf(bill);
  const advance = open && bill.billType === 'IPD';
  const canPay = live && mayCollect && (advance || (open ? true : balance.tone === 'red'));
  return (
    <Stack>
      <Kpis items={[{ label: 'Patient’s share', value: money(bill.patientPayable) }, { label: 'Paid by patient', value: money(bill.patientPaid) }, { label: balance.label, value: money(balance.amount), tone: { red: 'red', orange: 'orange' }[balance.tone] }]} />
      {canPay && (
        <Card title={advance ? 'Collect an advance' : 'Collect payment'} sub={advance ? 'The bill is still running, so this is kept as an advance.' : open ? 'The first payment finalizes this outpatient bill.' : undefined}>
          <Form key={`${bill.patientBalance}-${bill.stage}`} draftKey="payment" columns={4} busy={busy} submitLabel={v => (Number(v.amount) > 0 ? `Receive ${money(v.amount)}` : 'Receive')} submitTone="primary" initial={{ amount: !advance && balance.tone === 'red' ? balance.amount : '', mode: 'CASH' }} onSubmit={body => run('post', `${base}/payments`, body, r => `${r.payments[r.payments.length - 1].receiptNumber}: ${money(body.amount)} received`)}
            fields={[
              { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, max: advance ? undefined : balance.amount || undefined, step: 0.01, unit: '₹' }, { name: 'mode', label: 'Payment mode', type: 'select', required: true, options: MODES },
              { name: 'reference', label: 'Transaction reference', required: v => v.mode !== 'CASH', show: v => v.mode !== 'CASH', maxLength: 100 }, { name: 'remarks', label: 'Remarks', maxLength: 255 },
            ]} />
        </Card>
      )}
      {!open && live && balance.tone === 'orange' && <Note tone="orange" icon={Undo2}>The patient has paid {money(balance.amount)} more than the bill. {mayEdit && <Button tone="link" onClick={() => setDialog({ type: 'refund', amount: balance.amount })}>Pay it back now</Button>}</Note>}
      <Card title="Receipts" action={live && mayEdit && Number(bill.patientPaid) > 0 && <Button small icon={Undo2} onClick={() => setDialog({ type: 'refund', amount: balance.tone === 'orange' ? balance.amount : '' })}>Refund</Button>}>
        <MiniTable rows={[...d.payments].reverse()} empty="Nothing received yet." columns={[
          { label: 'Receipt', nowrap: true, render: p => <Two mono top={p.receiptNumber} bottom={fmtDateTime(p.paidAt)} /> }, { label: 'Type', render: p => <Badge tone={KIND[p.kind]?.tone}>{KIND[p.kind]?.label}</Badge> },
          { label: 'Mode', render: p => <Two top={p.mode ? words(p.mode) : '—'} bottom={p.reference} /> }, { label: 'Amount', align: 'right', nowrap: true, render: p => <strong style={{ color: p.kind === 'REFUND' ? C.red : C.ink }}>{p.kind === 'REFUND' ? '−' : ''}{money(p.amount)}</strong> },
          { label: 'Received by', render: p => p.receivedBy }, { label: 'Remarks', render: p => p.remarks || '—' },
          { label: '', align: 'right', render: p => <Button small icon={Printer} aria-label={`Print ${p.receiptNumber}`} onClick={() => printReceipt(p, { patientName: [bill.patient.firstName, bill.patient.lastName].filter(Boolean).join(' '), mrn: bill.patient.mrn, billNumber: bill.billNumber })}>Print</Button> },
        ]} />
      </Card>
    </Stack>
  );
}

function Finalize({ d, bill, lines, unpriced, live, open, mayEdit, busy, run, base, setDialog, go }) {
  const c = d.insuranceCase, sent = !!c?.claimSubmittedAt, balance = balanceOf(bill);
  if (!live) return <Card><Empty>The bill is cancelled.</Empty></Card>;
  if (open) return (
    <Stack>
      <Card title="Finalize the bill" sub="Brings in the last charges and fixes the bill. After that the final payment is taken and the discharge can go on.">
        <Facts columns={4} items={[['Charges', String(lines.length)], ['Net amount', money(bill.netAmount)], ['Approved by insurer', money(bill.insuranceAmount)], ['Patient’s share', money(bill.patientPayable)]]} />
        {unpriced.length > 0 && <Note tone="red" style={{ margin: '14px 0 0' }}>{plural(unpriced.length, 'charge')} without a price. <Button tone="link" onClick={() => go('charges')}>Set the prices first</Button></Note>}
        {c && <Note style={{ margin: '14px 0 0' }} icon={ShieldCheck}>{Number(c.approvedAmount) > 0 ? '' : 'The insurer has not approved anything yet, so the whole bill is the patient’s share for now. '}After you finalize, the insurance desk asks for the final approval. That sets the insurer’s share.</Note>}
        {mayEdit && <div style={{ display: 'flex', gap: 10, marginTop: 16 }}><Button tone="primary" icon={Lock} busy={busy} disabled={unpriced.length > 0 || lines.length === 0} onClick={() => run('post', `${base}/finalize`, {}, 'Bill finalized')}>Finalize Bill</Button><Button tone="danger" onClick={() => setDialog({ type: 'cancel' })}>Cancel Bill</Button></div>}
      </Card>
    </Stack>
  );
  return (
    <Card title="The bill is finalized" sub={`${bill.finalizedBy}, ${fmtDateTime(bill.finalizedAt)}`} action={<Badge tone={balance.tone}>{balance.amount ? `${balance.label}: ${money(balance.amount)}` : balance.label}</Badge>}>
      <Facts columns={4} items={[['Net amount', money(bill.netAmount)], ['Insurer’s share', money(bill.insuranceAmount)], ['Patient’s share', money(bill.patientPayable)], ['Paid by patient', money(bill.patientPaid)]]} />
      {sent && <Note style={{ margin: '14px 0 0' }} icon={Lock}>The insurance claim was sent on {fmtDate(c.claimSubmittedAt)}, so this bill cannot be reopened.</Note>}
      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}><Button icon={Printer} onClick={() => printInvoice(d)}>Print Invoice</Button>{mayEdit && !sent && <Button onClick={() => setDialog({ type: 'reopen' })}>Reopen Bill</Button>}{mayEdit && <Button tone="danger" onClick={() => setDialog({ type: 'cancel' })}>Cancel Bill</Button>}</div>
    </Card>
  );
}

function Invoice({ d, bill, lines, open }) {
  const balance = balanceOf(bill);
  const row = (label, value, strong) => <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 24, padding: '5px 0', fontSize: strong ? 15 : 13, fontWeight: strong ? 700 : 400, color: strong ? C.ink : '#475569', borderTop: strong ? `1px solid ${C.line}` : 'none' }}><span>{label}</span><span style={{ whiteSpace: 'nowrap' }}>{value}</span></div>;
  return (
    <Card title={open ? 'Interim bill' : 'Final bill'} sub={open ? 'More charges may still come in.' : `Finalized ${fmtDateTime(bill.finalizedAt)}`} action={<Button tone="primary" icon={FileCheck2} onClick={() => printInvoice(d)}>Print or Save as PDF</Button>}>
      <Stack columns="minmax(0,1.5fr) minmax(0,1fr)" gap={28}>
        <MiniTable rows={sumBy(lines)} empty="No charges yet." columns={[{ label: 'Type of charge', render: r => r.name }, { label: 'Lines', align: 'right', render: r => r.count }, { label: 'Amount', align: 'right', render: r => money(r.amount) }]} />
        <div>
          {row('Total of charges', money(bill.subtotal))}
          {Number(bill.discount) > 0 && row('Discount and concession', `−${money(bill.discount)}`)}
          {Number(bill.tax) > 0 && row('Tax', money(bill.tax))}
          {row('Net amount', money(bill.netAmount), true)}
          {Number(bill.insuranceAmount) > 0 && row(open ? 'Approved by insurer' : 'Insurer’s share', money(bill.insuranceAmount))}
          {row('Patient’s share', money(bill.patientPayable))}
          {row('Paid by patient', money(bill.patientPaid))}
          {row(balance.label, money(balance.amount), true)}
        </div>
      </Stack>
    </Card>
  );
}

function Dialog({ dialog, onClose, bill, busy, run, base }) {
  const { type, i } = dialog;
  const reason = suggestions => ({ name: 'reason', label: 'Reason', required: true, maxLength: 255, suggestions });
  if (type === 'edit') return (
    <FormDialog title="Change charge" sub={i.serviceName} columns={3} width={520} busy={busy} onClose={onClose} submitLabel="Save Charge" initial={{ quantity: i.quantity, unitCost: i.unitCost, discount: i.discount || 0 }} onSubmit={body => run('put', `${base}/items/${i.id}`, body, 'Charge changed')}
      extra={v => <div style={{ marginTop: 12, fontSize: 13, color: C.sub }}>New amount before tax: <strong style={{ color: C.ink }}>{money(Math.max(0, Number(v.quantity || 0) * Number(v.unitCost || 0) - Number(v.discount || 0)))}</strong></div>}
      fields={[{ name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1, max: 10000, step: 1 }, { name: 'unitCost', label: 'Rate', type: 'number', required: true, min: 0, step: 0.01, unit: '₹' }, { name: 'discount', label: 'Discount', type: 'number', min: 0, max: v => Number(v.quantity || 0) * Number(v.unitCost || 0), step: 0.01, unit: '₹' }]} />
  );
  if (type === 'remove') return <FormDialog title="Take this charge off the bill?" sub={`${i.serviceName}, ${money(i.netAmount)}`} columns={1} width={440} busy={busy} onClose={onClose} submitLabel="Remove Charge" submitTone="danger" onSubmit={body => run('put', `${base}/items/${i.id}`, { active: false, reason: body.reason }, 'Charge removed')} fields={[reason(['Entered by mistake', 'Service not given', 'Billed twice', 'Part of a package'])]} />;
  if (type === 'refund') return (
    <FormDialog title="Refund to the patient" sub={`The patient has paid ${money(bill.patientPaid)} in total.`} columns={2} width={520} busy={busy} onClose={onClose} submitLabel="Pay Refund" submitTone="primary" initial={{ amount: dialog.amount, mode: 'CASH' }} onSubmit={body => run('post', `${base}/refunds`, body, 'Refund paid')}
      fields={[{ name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, max: Number(bill.patientPaid), step: 0.01, unit: '₹' }, { name: 'mode', label: 'Paid by', type: 'select', required: true, options: MODES }, { name: 'reference', label: 'Transaction reference', required: v => v.mode !== 'CASH', show: v => v.mode !== 'CASH', maxLength: 100, span: 'all' }, { name: 'remarks', label: 'Reason', required: true, maxLength: 255, span: 'all', suggestions: ['Advance left over', 'Test cancelled', 'Medicine returned', 'Paid twice'] }]} />
  );
  if (type === 'reopen') return <FormDialog title="Reopen the bill?" sub="New charges come in and everything can be changed until you finalize it again." columns={1} width={440} busy={busy} onClose={onClose} submitLabel="Reopen Bill" submitTone="primary" onSubmit={body => run('post', `${base}/reopen`, body, 'Bill is open again')} fields={[reason(['Charge missing', 'Wrong charge', 'Concession approved later'])]} />;
  return <FormDialog title="Cancel this bill?" sub={Number(bill.paidAmount) ? `${money(bill.paidAmount)} was received. Refund it first, then the bill can be cancelled.` : 'A cancelled bill cannot be used again. The charges can go on a new bill.'} columns={1} width={440} busy={busy} onClose={onClose} submitLabel="Cancel Bill" submitTone="danger" disabled={Number(bill.paidAmount) !== 0} onSubmit={body => run('post', `${base}/cancel`, body, 'Bill cancelled')} fields={[reason(['Opened by mistake', 'Wrong patient', 'Visit cancelled'])]} />;
}
