import { useState } from 'react';
import { ClipboardCheck, Hourglass, IndianRupee, Landmark, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C, S } from '../../components/module/theme';
import { Badge, Button, DataTable, ListHeader, Meter, ModulePage, PatientCell, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { Bars, ChartCard } from '../../components/module/charts';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { daysBetween, doctorName, fmtDate, fmtShort, isoDate, matches, money, moneyShort, personName, plural, span, toDate, unique } from '../../components/module/format';
import { CLAIM_STEPS, STEP, TYPE, onFile, outstanding, planChange, policyFields } from './insuranceData';
import InsuranceChart from './InsuranceChart';

export default function Insurance() {
  return <ModulePage><InsuranceHome /></ModulePage>;
}

function InsuranceHome() {
  const { hasPermission } = useAuth();
  const [round, setRound] = useState(0);
  const again = () => setRound(n => n + 1);
  const place = usePlace('todo', again);
  const cases = useLoad('/insurance/cases', null, round);
  const without = useLoad('/insurance/without-case', null, round);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [insurer, setInsurer] = useState('');
  const [creating, setCreating] = useState(null);  // { admission } while the dialog is open
  const mayCreate = hasPermission('INSURANCE_CREATE');

  if (place.id) return <InsuranceChart key={place.id} id={place.id} place={place} />;

  const rows = (cases.data || []).map(r => ({ ...r, ...r.case, id: r.case.id, patient: r.case.admission.patient, state: STEP[r.step] }));
  const waiting = without.data || [];
  const group = key => rows.filter(r => r.state.group === key);
  const urgency = r => (r.dischargeInProgress ? 0 : r.query ? 1 : 2);
  const lists = {
    todo: group('desk').sort((a, b) => urgency(a) - urgency(b) || a.id - b.id),
    insurer: group('insurer').sort((a, b) => urgency(a) - urgency(b) || a.id - b.id),
    covered: group('covered'),
    claims: rows.filter(r => CLAIM_STEPS.includes(r.step)),
    all: rows,
  };
  const fits = r => matches(search, personName(r.patient), r.patient.mrn, r.caseNumber, r.claimNumber, r.policyNumber, r.admission.admissionNumber, r.payer?.payerName)
    && (!department || r.admission.department?.name === department) && (!insurer || r.payer?.payerName === insurer);
  const month = isoDate().slice(0, 7);
  const received = rows.filter(r => r.settledAt?.startsWith(month)).reduce((all, r) => all + Number(r.settledAmount || 0), 0);
  const sum = (list, value) => list.reduce((all, r) => all + value(r), 0);
  const tab = place.tab;

  const about = [
    { label: 'Case', render: r => <Two mono top={r.caseNumber} bottom={r.admission.admissionNumber} /> },
    { label: 'Patient', minWidth: 140, render: r => <PatientCell patient={r.patient} detail={r.patient.mrn} /> },
    { label: 'Department', render: r => <Two top={r.admission.department?.name} bottom={doctorName(r.admission.doctor)} /> },
    { label: 'Insurer', minWidth: 150, render: r => <Two top={r.payer?.payerName} bottom={r.tpaName} /> },
  ];
  const bill = { label: 'Bill / approved', align: 'right', nowrap: true, render: r => <Two top={r.billAmount > 0 ? money(r.billAmount) : '—'} bottom={r.approvedAmount > 0 ? `${money(r.approvedAmount)} approved` : 'nothing approved'} /> };
  const step = { label: 'Next step', render: r => <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}><Badge tone={r.state.tone}>{r.state.label}</Badge>{r.dischargeInProgress && r.state.group !== 'done' && <Badge tone="purple">Patient is leaving</Badge>}</div> };
  const COLUMNS = {
    todo: [...about, bill, step, { label: 'Details', minWidth: 150, render: r => <span style={{ fontSize: 12, color: C.sub }}>{r.query ? <><span style={{ color: C.text }}>{r.query.queryText}</span>{r.query.dueBy && <strong style={{ display: 'block', color: toDate(r.query.dueBy) < new Date() ? C.red : C.sub }}>Answer by {fmtShort(r.query.dueBy)}</strong>}</> : r.step === 'CLAIM_REJECTED' ? r.claimRemarks : r.step === 'NOT_ELIGIBLE' ? r.eligibilityNotes : r.step === 'SUBMIT_CLAIM' ? `Discharged ${fmtDate(r.admission.dischargeDate)}` : '—'}</span> }],
    insurer: [...about, step, { label: 'Asked for', nowrap: true, render: r => (r.request ? <Two top={money(r.request.requestedAmount)} bottom={TYPE[r.request.type]} /> : <Two top={money(r.step === 'CLAIM_APPROVED' ? r.claimApprovedAmount : r.claimAmount)} bottom={r.claimNumber} />) }, { label: 'Waiting since', nowrap: true, render: r => { const since = r.request?.requestedAt ?? r.claimDecidedAt ?? r.claimSubmittedAt; return <Two top={span(since)} bottom={fmtShort(since)} />; } }],
    covered: [...about, { label: 'Bed', render: r => <Two top={r.admission.bed?.bedNumber} bottom={r.admission.ward?.wardName} /> }, { label: 'Approved', align: 'right', nowrap: true, render: r => <strong>{money(r.approvedAmount)}</strong> }, { label: 'Bill so far', nowrap: true, render: r => <><div style={{ marginBottom: 4 }}>{money(r.billAmount)}</div><Meter value={r.billAmount} max={r.approvedAmount} text="of the approval" /></> }],
    claims: [{ label: 'Claim', render: r => <Two mono top={r.claimNumber || 'Not sent yet'} bottom={r.caseNumber} /> }, ...about.slice(1), { label: 'Claimed', align: 'right', nowrap: true, render: r => (r.claimAmount ? <Two top={money(r.claimAmount)} bottom={fmtDate(r.claimSubmittedAt)} /> : '—') }, { label: 'Approved', align: 'right', nowrap: true, render: r => (r.claimApprovedAmount !== null ? money(r.claimApprovedAmount) : '—') }, { label: 'Received', align: 'right', nowrap: true, render: r => (r.settledAmount !== null ? <Two top={money(r.settledAmount)} bottom={Number(r.tdsAmount) > 0 ? `+ ${money(r.tdsAmount)} TDS` : null} /> : '—') }, { ...step, label: 'Status' }],
    all: [...about, bill, { ...step, label: 'Status' }],
  };

  return (
    <>
      <ListHeader title="Insurance" sub="Policy checks, approvals, claims and settlements" search={search} onSearch={setSearch} placeholder="Search patient, case, policy, claim…" onRefresh={again} loading={cases.loading}>
        {mayCreate && <Button tone="primary" icon={Plus} onClick={() => setCreating({})}>New Case</Button>}
      </ListHeader>
      <StatStrip items={[
        { label: 'Waiting for us', value: lists.todo.length, icon: ClipboardCheck, tone: 'orange', onClick: () => place.setTab('todo'), active: tab === 'todo' },
        { label: 'Waiting for the insurer', value: lists.insurer.length, icon: Hourglass, tone: 'blue', onClick: () => place.setTab('insurer'), active: tab === 'insurer' },
        { label: 'Approved for patients in treatment', value: moneyShort(sum(lists.covered, r => Number(r.approvedAmount || 0))), icon: ShieldCheck, tone: 'green', onClick: () => place.setTab('covered'), active: tab === 'covered' },
        { label: 'Claims not paid yet', value: moneyShort(sum(rows, outstanding)), icon: Landmark, tone: 'purple', onClick: () => place.setTab('claims'), active: tab === 'claims' },
        { label: 'Received this month', value: moneyShort(received), icon: IndianRupee, tone: 'green' },
      ]} />
      <Tabs value={tab} onChange={place.setTab} tabs={[
        { key: 'todo', label: 'To Do', count: lists.todo.length, alert: true }, { key: 'insurer', label: 'With Insurer', count: lists.insurer.length }, { key: 'covered', label: 'Approved', count: lists.covered.length },
        { key: 'claims', label: 'Claims', count: lists.claims.length }, { key: 'without', label: 'No Case Yet', count: waiting.length, alert: true }, { key: 'all', label: 'All Cases' }, { key: 'insurers', label: 'By Insurer' },
      ]}>
        {!['without', 'insurers'].includes(tab) && <Pick label="Insurer" value={insurer} onChange={setInsurer} all="All insurers" options={unique(rows.map(r => r.payer?.payerName))} width={170} />}
        {tab !== 'insurers' && <Pick label="Department" value={department} onChange={setDepartment} all="All departments" options={unique([...rows.map(r => r.admission), ...waiting].map(a => a.department?.name))} width={170} />}
      </Tabs>
      <div style={S.scroll}>
        {tab === 'without' ? (
          <DataTable rows={without.data && waiting.filter(a => matches(search, personName(a.patient), a.patient.mrn, a.admissionNumber) && (!department || a.department?.name === department))} loading={without.loading} error={without.error} onRetry={without.reload}
            onOpen={mayCreate ? a => setCreating({ admission: a }) : undefined} openLabel="Create Case" empty="Every insured patient in the hospital has a case." columns={[
              { label: 'Admission', render: a => <Two mono top={a.admissionNumber} bottom={`since ${fmtDate(a.admissionDate)}`} /> }, { label: 'Patient', render: a => <PatientCell patient={a.patient} detail={a.patient.mrn} /> },
              { label: 'Department', render: a => <Two top={a.department?.name} bottom={doctorName(a.doctor)} /> }, { label: 'Bed', render: a => <Two top={a.bed?.bedNumber} bottom={a.ward?.wardName} /> },
              { label: 'Payer', render: a => <Two top={a.payer || '—'} bottom={a.patient.insurancePayer?.payerName} /> }, { label: 'Policy on file', render: a => a.patient.insurancePolicyNumber || <span style={{ color: C.sub }}>None</span> },
            ]} />
        ) : tab === 'insurers' ? <Insurers rows={rows} /> : (
          <DataTable key={tab} rows={cases.data && (lists[tab] || lists.todo).filter(fits)} loading={cases.loading} error={cases.error} onRetry={cases.reload} onOpen={r => place.open(r.id, tab === 'all' ? 'overview' : r.state.section)} openLabel={r => (tab === 'all' ? 'Open Case' : r.state.open)}
            empty={{ todo: 'Nothing to do. All cases are with the insurer or approved.', insurer: 'Nothing is waiting with an insurer.', covered: 'No approved patient is in the hospital now.' }[tab] || 'No case matches.'} columns={COLUMNS[tab] || COLUMNS.todo} />
        )}
      </div>
      {creating && <NewCase admission={creating.admission} onClose={() => setCreating(null)} onCreated={id => place.open(id, 'policy')} />}
    </>
  );
}

// ─── By insurer ──────────────────────────────────────────────────────────────

function Insurers({ rows }) {
  const list = unique(rows.map(r => r.payer?.payerName)).map(name => {
    const own = rows.filter(r => r.payer?.payerName === name && r.status !== 'CANCELLED'), claimed = own.filter(r => r.claimAmount), paid = own.filter(r => r.status === 'SETTLED');
    const sum = key => own.reduce((all, r) => all + Number(r[key] || 0), 0);
    return {
      name, cases: own.length, claims: claimed.length, claimed: sum('claimAmount'), received: sum('settledAmount') + sum('tdsAmount'), disallowed: sum('disallowedAmount'), open: own.reduce((all, r) => all + outstanding(r), 0),
      rejected: own.filter(r => ['CLAIM_REJECTED', 'CLOSED'].includes(r.status)).length, days: paid.length ? Math.round(paid.reduce((all, r) => all + daysBetween(r.claimSubmittedAt, r.settledAt), 0) / paid.length) : null,
    };
  }).sort((a, b) => b.open - a.open || b.claimed - a.claimed);
  const owing = list.filter(x => x.open > 0);
  return (
    <>
      {owing.length > 0 && (
        <div style={{ marginBottom: 14 }}><ChartCard title="Claims not paid yet, by insurer" sub="Submitted or approved claims, without the ones already settled" table={{ columns: ['Insurer', 'Not paid yet'], rows: owing.map(x => [x.name, money(x.open)]) }}>
          <Bars label="Claims not paid yet by insurer" rows={owing.map(x => ({ name: x.name, value: x.open }))} format={money} nameWidth={210} />
        </ChartCard></div>
      )}
      <DataTable rows={list} rowKey={x => x.name} empty="No insurance case yet." columns={[
        { label: 'Insurer', render: x => <strong>{x.name}</strong> }, { label: 'Cases', align: 'right', render: x => x.cases }, { label: 'Claims', align: 'right', render: x => x.claims },
        { label: 'Claimed', align: 'right', nowrap: true, render: x => (x.claimed ? money(x.claimed) : '—') }, { label: 'Received with TDS', align: 'right', nowrap: true, render: x => (x.received ? money(x.received) : '—') },
        { label: 'Disallowed', align: 'right', nowrap: true, render: x => (x.disallowed ? money(x.disallowed) : '—') }, { label: 'Not paid yet', align: 'right', nowrap: true, render: x => (x.open ? <strong>{money(x.open)}</strong> : '—') },
        { label: 'Rejected', align: 'right', render: x => x.rejected || '—' }, { label: 'Days to pay', align: 'right', render: x => x.days ?? '—' },
      ]} />
    </>
  );
}

// ─── New case ────────────────────────────────────────────────────────────────

function NewCase({ admission, onClose, onCreated }) {
  const { busy, save } = useSave();
  const payers = useLoad('/payers/active'), admissions = useLoad(admission ? null : '/admissions/active'), cases = useLoad(admission ? null : '/insurance/cases');
  const [payerId, setPayerId] = useState(onFile(admission)?.payerId || '');
  const plans = useLoad(payerId ? `/insurance-plans/payer/${payerId}` : null);
  const planList = (payerId && plans.data) || [];
  const taken = new Set((cases.data || []).filter(r => r.case.status !== 'CANCELLED').map(r => r.case.admission.id));
  const open = (admissions.data || []).filter(a => !taken.has(a.id));

  const change = (v, name) => {
    let more = planChange(planList)(v, name) || {};
    if (name === 'admissionId') more = Object.fromEntries(Object.entries(onFile(open.find(a => String(a.id) === v.admissionId)) || {}).map(([k, x]) => [k, x ? String(x) : '']));
    if (name === 'payerId' || more.payerId !== undefined) setPayerId(more.payerId ?? v.payerId);
    return more;
  };
  return (
    <FormDialog title="New insurance case" sub={admission ? `${personName(admission.patient)} · ${admission.admissionNumber} · ${admission.department?.name ?? ''}` : 'For a patient who is in the hospital now.'} width={820} columns={3} busy={busy} onClose={onClose}
      submitLabel="Create Case" submitTone="primary" initial={onFile(admission)} change={change} onSubmit={async body => { const made = await save('post', '/insurance/cases', { ...body, admissionId: admission?.id ?? body.admissionId }, 'Case created. Check the policy next.'); if (made) onCreated(made.case.id); return made; }}
      fields={[
        !admission && { name: 'admissionId', label: 'Admission', type: 'combo', numeric: true, required: true, span: 'all', options: open.map(a => ({ value: a.id, label: `${personName(a.patient)} · ${a.admissionNumber}`, detail: `${a.patient.mrn} · ${a.department?.name ?? ''} · payer ${a.payer ?? 'not given'}` })), hint: admissions.data && cases.data ? `${plural(open.length, 'patient')} without a case` : 'Loading…' },
        ...policyFields(payers.data || [], planList),
      ].filter(Boolean)} />
  );
}
