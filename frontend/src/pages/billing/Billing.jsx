import { useMemo, useState } from 'react';
import { BadgeIndianRupee, Building2, Plus, Printer, ReceiptIndianRupee, UserRound, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, S } from '../../components/module/theme';
import { Badge, Button, Card, DataTable, DateRange, Kpis, ListHeader, MiniTable, ModulePage, Num, PatientCell, Pick, Problem, Spinner, Stack, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { Bars, ChartCard, DayColumns } from '../../components/module/charts';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { daysFromNow, fmtDate, fmtDateTime, isoDate, matches, money, moneyShort, personName, plural, unique, words } from '../../components/module/format';
import { KIND, MODES, balanceOf, billState, printReceipt } from './billData';
import BillChart from './BillChart';

export default function Billing() {
  return <ModulePage><BillingHome /></ModulePage>;
}

function BillingHome() {
  const { hasPermission } = useAuth();
  const [round, setRound] = useState(0);  // counts up to load everything again
  const place = usePlace('inpatients', () => setRound(n => n + 1));
  const today = useLoad('/billing/summary', { from: isoDate(), to: isoDate() }, round);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [walkIn, setWalkIn] = useState(false);
  const { busy, save } = useSave();
  const mayOpen = hasPermission('BILLING_CREATE');

  if (place.id) return <BillChart key={place.id} id={place.id} place={place} />;

  // Opening the bill also brings in everything that was recorded since the last time.
  const openBill = async row => {
    if (row.billId && (!mayOpen || row.stage === 'FINALIZED')) return place.open(row.billId);
    const target = row.admissionId ? { admissionId: row.admissionId } : row.appointmentId ? { appointmentId: row.appointmentId } : { patientId: row.patientId };
    const made = await save('post', '/billing/open', target);
    return made && place.open(made.bill.id);
  };
  const common = { round, search, department, setDepartment, place, openBill, busy, mayOpen };
  const sum = today.data || {};

  return (
    <>
      <ListHeader title="Billing" sub="Charges, payments and collections" search={search} onSearch={setSearch} placeholder="Search patient, MRN, bill number…" onRefresh={() => setRound(n => n + 1)} loading={today.loading}>
        {mayOpen && <Button tone="primary" icon={Plus} onClick={() => setWalkIn(true)}>Walk-in Bill</Button>}
      </ListHeader>
      <StatStrip items={[
        { label: 'Collected today', value: money(sum.collected), icon: BadgeIndianRupee, tone: 'green', hint: 'After refunds' },
        { label: 'Refunded today', value: money(sum.refunded), icon: ReceiptIndianRupee, tone: 'orange' },
        { label: 'Patients still owe', value: money(sum.patientDues), icon: UserRound, tone: 'red', hint: 'On finalized bills' },
        { label: 'Insurers still owe', value: money(sum.insurerDues), icon: Building2, tone: 'purple', hint: 'On finalized bills' },
        { label: 'Advances held', value: money(sum.advancesHeld), icon: Wallet, tone: 'blue', hint: 'On running bills' },
      ]} />
      {place.tab === 'inpatients' && <Inpatients {...common} />}
      {place.tab === 'outpatients' && <Outpatients {...common} />}
      {place.tab === 'bills' && <Bills {...common} />}
      {place.tab === 'receipts' && <Receipts {...common} />}
      {place.tab === 'collections' && <Collections {...common} />}
      {walkIn && <WalkIn onClose={() => setWalkIn(false)} busy={busy} onSubmit={async body => { const made = await save('post', '/billing/open', body); if (made) place.open(made.bill.id, 'charges'); return made; }} />}
    </>
  );
}

const TABS = [{ key: 'inpatients', label: 'Inpatients' }, { key: 'outpatients', label: 'Outpatients' }, { key: 'bills', label: 'All Bills' }, { key: 'receipts', label: 'Receipts' }, { key: 'collections', label: 'Collections' }];
const Bar = ({ place, counts = {}, children }) => <Tabs tabs={TABS.map(t => ({ ...t, count: counts[t.key] }))} value={place.tab} onChange={place.setTab}>{children}</Tabs>;

const Balance = ({ bill }) => {
  const b = balanceOf(bill);
  return <Two top={<strong style={{ color: b.tone === 'red' ? C.red : C.ink }}>{b.amount ? money(b.amount) : '—'}</strong>} bottom={b.label} />;
};
const amount = (label, key, extra) => ({ label, align: 'right', nowrap: true, render: r => (r.billId || r.id ? money(r[key]) : '—'), ...extra });

function Inpatients({ round, search, department, setDepartment, place, openBill, busy, mayOpen }) {
  const list = useLoad('/billing/inpatients', null, round);
  const [only, setOnly] = useState('');
  const rows = (list.data || []).map(r => ({ ...r, id: r.admissionId }));
  const shown = rows.filter(r => matches(search, r.patientName, r.mrn, r.admissionNumber, r.billNumber, r.ward, r.bed) && (!department || r.department === department)
    && (!only || (only === 'new' ? r.newCharges > 0 : only === 'discharge' ? r.dischargeInProgress : only === 'left' ? !r.inHouse : balanceOf(r).tone === 'red')));
  return (
    <>
      <Bar place={place} counts={{ inpatients: rows.length }}>
        <Pick label="Show" value={only} onChange={setOnly} all="All inpatients" options={[{ value: 'new', label: 'With new charges' }, { value: 'discharge', label: 'Discharge in progress' }, { value: 'due', label: 'Patient owes money' }, { value: 'left', label: 'Left without settling' }]} />
        <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique(rows.map(r => r.department))} />
      </Bar>
      <div style={S.scroll}>
        <DataTable rows={list.data && shown} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={r => !busy && openBill(r)} openLabel={r => (r.billId ? 'Open Bill' : mayOpen ? 'Create Bill' : 'No bill')} empty="No inpatient matches." columns={[
          { label: 'Admission', render: r => <Two mono top={r.admissionNumber} bottom={`since ${fmtDate(r.admissionDate)}`} /> },
          { label: 'Patient', minWidth: 140, render: r => <PatientCell name={r.patientName} detail={r.mrn} /> },
          { label: 'Department', render: r => <Two top={r.department} bottom={r.doctor} /> },
          { label: 'Bed', nowrap: true, render: r => (r.inHouse ? <Two top={r.bed} bottom={r.ward} /> : <Badge tone="orange">Left the hospital</Badge>) },
          { label: 'Payer', nowrap: true, render: r => <Two top={r.payer || 'Self'} bottom={r.insuranceAmount > 0 ? `${money(r.insuranceAmount)} approved` : null} /> },
          { label: 'Bill so far', align: 'right', nowrap: true, render: r => (r.billId ? <Two top={money(r.netAmount)} bottom={`${money(r.patientPaid)} paid`} /> : '—') },
          { label: 'Balance', align: 'right', nowrap: true, render: r => <Balance bill={r} /> },
          { label: 'To do', render: r => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
              {r.dischargeInProgress && <Badge tone="purple">Discharge in progress</Badge>}
              {r.newCharges > 0 && <Badge tone="blue">{plural(r.newCharges, 'new charge')} · {money(r.newAmount)}</Badge>}
              {r.unpriced > 0 && <Badge tone="red">{r.unpriced} without price</Badge>}
            </div>
          ) },
        ]} />
      </div>
    </>
  );
}

function Outpatients({ round, search, department, setDepartment, place, openBill, busy, mayOpen }) {
  const [[from, to], setDates] = useState([isoDate(), isoDate()]);
  const list = useLoad('/billing/outpatients', { from, to }, round);
  const rows = (list.data || []).map(r => ({ ...r, id: r.billId, key: r.appointmentId ? `v${r.appointmentId}` : `p${r.patientId}` }));
  const shown = rows.filter(r => matches(search, r.patientName, r.mrn, r.visitNumber, r.billNumber) && (!department || r.department === department));
  return (
    <>
      <Bar place={place} counts={{ outpatients: rows.length }}>
        <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />
        <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique(rows.map(r => r.department))} />
      </Bar>
      <div style={S.scroll}>
        <DataTable rowKey={r => r.key} rows={list.data && shown} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={r => !busy && openBill(r)} openLabel={r => (r.billId ? 'Open Bill' : mayOpen ? 'Create Bill' : 'No bill')} empty="No visits in this period. Patients appear here once they have checked in." columns={[
          { label: 'Visit', render: r => (r.walkIn ? <Two top="Walk-in" bottom={fmtDate(r.visitDate)} /> : <Two mono top={r.visitNumber} bottom={`${fmtDate(r.visitDate)}${r.token ? ` · token ${r.token}` : ''}`} />) },
          { label: 'Patient', minWidth: 140, render: r => <PatientCell name={r.patientName} detail={`${r.mrn}${r.phone ? ` · ${r.phone}` : ''}`} /> },
          { label: 'Department', render: r => (r.department ? <Two top={r.department} bottom={r.doctor} /> : '—') },
          { label: 'Bill', render: r => (r.billId ? <Num>{r.billNumber}</Num> : <span style={{ color: C.sub }}>Not billed yet</span>) },
          amount('Amount', 'netAmount'), amount('Paid', 'patientPaid'),
          { label: 'Balance', align: 'right', nowrap: true, render: r => (r.billId ? <Balance bill={r} /> : r.newAmount > 0 ? <Two top={<strong>{money(r.newAmount)}</strong>} bottom="to be billed" /> : '—') },
          { label: 'Status', render: r => { const s = billState(r); return <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}><Badge tone={s.tone}>{s.label}</Badge>{r.billId && r.newCharges > 0 && <Badge tone="blue">{plural(r.newCharges, 'new charge')}</Badge>}{r.unpriced > 0 && <Badge tone="red">{r.unpriced} without price</Badge>}</div>; } },
        ]} />
      </div>
    </>
  );
}

function Bills({ round, search, department, setDepartment, place }) {
  const [[from, to], setDates] = useState([daysFromNow(-30), isoDate()]);
  const [state, setState] = useState('');
  const list = useLoad('/billing/bills', { from, to }, round);
  const rows = (list.data || []).map(b => ({ ...b, department: (b.admission ?? b.appointment)?.department?.name }));
  const shown = rows.filter(b => matches(search, personName(b.patient), b.patient.mrn, b.billNumber, b.admission?.admissionNumber) && (!department || b.department === department) && (!state || billState(b).label === state));
  return (
    <>
      <Bar place={place} counts={{ bills: rows.length }}>
        <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />
        <Pick label="Status" width={140} value={state} onChange={setState} all="Any status" options={['Running', 'Finalized', 'Paid', 'Cancelled']} />
        <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique(rows.map(r => r.department))} />
      </Bar>
      <div style={S.scroll}>
        <DataTable rows={list.data && shown} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={b => place.open(b.id)} openLabel="Open Bill" empty="No bills in this period." columns={[
          { label: 'Bill', render: b => <Two mono top={b.billNumber} bottom={fmtDateTime(b.billDate)} /> },
          { label: 'Patient', minWidth: 140, render: b => <PatientCell patient={b.patient} detail={b.patient.mrn} /> },
          { label: 'Type', render: b => <Two top={b.billType === 'IPD' ? 'Inpatient' : b.appointment ? 'Outpatient' : 'Walk-in'} bottom={b.department} /> },
          { label: 'Payer', render: b => b.payer || 'Self' },
          amount('Net amount', 'netAmount'), { label: 'Insurer’s share', align: 'right', nowrap: true, render: b => (b.insuranceAmount > 0 ? money(b.insuranceAmount) : '—') }, amount('Patient paid', 'patientPaid'),
          { label: 'Balance', align: 'right', nowrap: true, render: b => <Balance bill={b} /> },
          { label: 'Status', render: b => { const s = billState(b); return <Badge tone={s.tone}>{s.label}</Badge>; } },
        ]} />
      </div>
    </>
  );
}

function Receipts({ round, search, place }) {
  const [[from, to], setDates] = useState([isoDate(), isoDate()]);
  const [mode, setMode] = useState('');
  const list = useLoad('/billing/receipts', { from, to }, round);
  const rows = list.data || [];
  const shown = rows.filter(r => matches(search, r.patientName, r.mrn, r.receiptNumber, r.billNumber, r.reference) && (!mode || r.mode === mode));
  const signed = r => (r.kind === 'REFUND' ? -r.amount : ['TDS', 'WRITE_OFF'].includes(r.kind) ? 0 : r.amount);
  const totals = MODES.map(m => ({ ...m, amount: rows.filter(r => r.mode === m.value).reduce((all, r) => all + signed(r), 0) })).filter(m => m.amount);
  return (
    <>
      <Bar place={place} counts={{ receipts: rows.length }}>
        <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />
        <Pick label="Payment mode" width={170} value={mode} onChange={setMode} all="All modes" options={MODES} />
      </Bar>
      <div style={S.scroll}>
        {totals.length > 0 && <Kpis items={[{ label: 'Total, after refunds', value: money(rows.reduce((all, r) => all + signed(r), 0)) }, ...totals.map(m => ({ label: m.label, value: money(m.amount) }))]} />}
        <DataTable rows={list.data && shown} loading={list.loading} error={list.error} onRetry={list.reload} onOpen={r => place.open(r.billId, 'payments')} openLabel="Open Bill" empty="No receipts in this period." columns={[
          { label: 'Receipt', render: r => <Two mono top={r.receiptNumber} bottom={fmtDateTime(r.paidAt)} /> },
          { label: 'Patient', minWidth: 140, render: r => <PatientCell name={r.patientName} detail={r.mrn} /> },
          { label: 'Bill', render: r => <Two mono top={r.billNumber} bottom={r.billType === 'IPD' ? 'Inpatient' : 'Outpatient'} /> },
          { label: 'Type', render: r => <Badge tone={KIND[r.kind]?.tone}>{KIND[r.kind]?.label ?? words(r.kind)}</Badge> },
          { label: 'Mode', render: r => <Two top={r.mode ? words(r.mode) : '—'} bottom={r.reference} /> },
          { label: 'Amount', align: 'right', nowrap: true, render: r => <strong style={{ color: r.kind === 'REFUND' ? C.red : C.ink }}>{r.kind === 'REFUND' ? '−' : ''}{money(r.amount)}</strong> },
          { label: 'Received by', render: r => r.receivedBy },
          { label: 'Print', render: r => <Button small icon={Printer} aria-label={`Print ${r.receiptNumber}`} onClick={() => printReceipt(r, r)} /> },
        ]} />
      </div>
    </>
  );
}

const PERIODS = [['Today', 0], ['Last 7 days', -6], ['Last 14 days', -13], ['Last 30 days', -29], ['Last 90 days', -89]];

function Collections({ round, place }) {
  const [[from, to], setDates] = useState([daysFromNow(-13), isoDate()]);
  const { data: d, loading, error, reload } = useLoad('/billing/summary', { from, to }, round);
  const table = (rows, name) => ({ rows, columns: [{ label: name, render: r => (r.date ? fmtDate(r.date) : words(r.name)) }, { label: 'Amount', align: 'right', render: r => money(r.amount) }] });
  return (
    <>
      <Bar place={place} />
      <div style={{ ...S.scroll, opacity: loading && d ? 0.6 : 1 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
          {PERIODS.map(([label, days]) => { const on = from === daysFromNow(days) && to === isoDate(); return <Button key={label} small tone={on ? 'primary' : 'plain'} aria-pressed={on} onClick={() => setDates([daysFromNow(days), isoDate()])}>{label}</Button>; })}
          <DateRange from={from} to={to} onChange={(a, b) => setDates([a, b])} />
        </div>
        {error && <Problem text={error} onRetry={reload} />}
        {!d && loading && <Spinner />}
        {d && (
          <>
            <Kpis items={[{ label: 'Collected, after refunds', value: money(d.collected) }, { label: 'Refunded', value: money(d.refunded) }, { label: 'Patients still owe', value: money(d.patientDues), sub: 'today, on finalized bills' }, { label: 'Insurers still owe', value: money(d.insurerDues), sub: 'today, on finalized bills' }, { label: 'Advances held', value: money(d.advancesHeld), sub: 'today, on running bills' }]} />
            <Stack>
              <ChartCard title="Money received by day" sub="After refunds" table={table(d.byDay, 'Day')}><DayColumns label="Money received by day" data={d.byDay.map(x => ({ date: x.date, value: Number(x.amount) }))} format={money} axis={moneyShort} height={220} /></ChartCard>
              <Stack columns={2}>
                <ChartCard title="Charges by type of service" sub="Billed in this period, before concessions" table={table(d.byCategory, 'Type')}><Bars label="Charges by type of service" nameWidth={110} rows={d.byCategory.map(x => ({ name: x.name, value: Number(x.amount) }))} format={money} /></ChartCard>
                <ChartCard title="Charges by department" sub="Billed in this period, before concessions" table={table(d.byDepartment, 'Department')}><Bars label="Charges by department" nameWidth={140} rows={d.byDepartment.slice(0, 12).map(x => ({ name: x.name, value: Number(x.amount) }))} format={money} /></ChartCard>
                <ChartCard title="Money received by payment mode" table={table(d.byMode, 'Mode')}><Bars label="Money received by payment mode" nameWidth={110} rows={d.byMode.map(x => ({ name: words(x.name), value: Number(x.amount), detail: plural(x.count, 'receipt') }))} format={money} /></ChartCard>
                <Card title="By cashier"><MiniTable rowKey={r => r.name} rows={d.byCashier} empty="Nothing in this period." columns={[{ label: 'Cashier', render: r => r.name }, { label: 'Receipts', align: 'right', render: r => r.count }, { label: 'Amount', align: 'right', render: r => <strong>{money(r.amount)}</strong> }]} /></Card>
              </Stack>
            </Stack>
          </>
        )}
      </div>
    </>
  );
}

function WalkIn({ onClose, onSubmit, busy }) {
  const patients = useLoad('/patients');
  const list = useMemo(() => (patients.data || []).map(p => ({ value: p.id, label: personName(p), detail: [p.mrn, p.phone].filter(Boolean).join(' · ') })), [patients.data]);
  return (
    <FormDialog title="Walk-in bill" sub="For a patient without a visit today, such as a test or medicine only. Lab, radiology and pharmacy orders of the last 30 days come in on their own." columns={1} width={520} onClose={onClose} busy={busy} submitLabel="Open Bill" submitTone="primary" onSubmit={onSubmit}
      note={patients.error && <Problem text={patients.error} onRetry={patients.reload} />}
      fields={[{ name: 'patientId', label: 'Patient', type: 'combo', numeric: true, required: true, options: list, placeholder: patients.loading ? 'Loading patients…' : 'Name, MRN or phone number' }]} />
  );
}
