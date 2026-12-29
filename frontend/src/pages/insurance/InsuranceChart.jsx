import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, ClipboardList, FolderCheck, History, Landmark, MessageCircleQuestion, Printer, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, Empty, Facts, Kpis, Meter, MiniTable, Note, RecordShell, Stack, Two, WorkflowCard } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { useLoad, useRecord } from '../../components/module/hooks';
import { daysBetween, doctorName, fmtDate, fmtDateTime, isoDate, money, plural, span, toDate, words } from '../../components/module/format';
import { DISALLOWED, REQUEST, STEP, TYPE, planChange, policyFields, printClaim, printRequest } from './insuranceData';

export default function InsuranceChart({ id, place }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const { data: d, loading, error, reload, busy, run } = useRecord(`/insurance/cases/${id}`);
  const [cancelling, setCancelling] = useState(false);
  const c = d?.case, bill = d?.bill, stay = c?.admission, state = STEP[d?.step];
  const base = `/insurance/cases/${id}`;
  const section = place.section || 'overview', go = place.setSection;
  const mayEdit = hasPermission('INSURANCE_EDIT'), mayCreate = hasPermission('INSURANCE_CREATE');
  const beforeClaim = c?.status === 'OPEN';
  const openQueries = (d?.queries || []).filter(q => q.status === 'OPEN');
  const pending = (d?.preAuths || []).find(p => ['SUBMITTED', 'QUERY'].includes(p.status));
  const missing = stage => (d?.documents || []).filter(x => x.stage === stage && x.mandatory && !x.received);
  const finalBill = bill?.stage === 'FINALIZED';
  const approvedOf = type => (d?.preAuths || []).filter(p => p.type === type && p.status === 'APPROVED').pop();
  const common = { d, c, bill, stay, base, run, busy, go, mayEdit, mayCreate, beforeClaim, openQueries, pending, missing, finalBill, approvedOf, openBill: bill && hasPermission('BILLING_VIEW') ? () => navigate(`/billing?id=${bill.id}`) : null };

  const sections = [
    { key: 'overview', label: 'Overview', icon: ClipboardList, group: 'Case' },
    { key: 'policy', label: 'Policy Check', icon: ShieldCheck, group: 'Case', flag: c?.eligibilityStatus === 'ELIGIBLE' || (beforeClaim ? 'Due' : null) },
    { key: 'documents', label: 'Documents', icon: FolderCheck, group: 'Case', flag: d && beforeClaim ? missing(finalBill ? 'CLAIM' : 'PREAUTH').length || true : null },
    { key: 'preauth', label: 'Pre-Auth', icon: BadgeCheck, group: 'Approval', flag: pending ? 'Waiting' : !!approvedOf('INITIAL') },
    { key: 'queries', label: 'Queries', icon: MessageCircleQuestion, group: 'Approval', flag: openQueries.length || null },
    { key: 'claim', label: 'Claim', icon: Send, group: 'Payment', flag: c?.status === 'CLAIM_REJECTED' ? 'Rejected' : c?.claimSubmittedAt ? true : d?.step === 'SUBMIT_CLAIM' ? 'Due' : null },
    { key: 'settlement', label: 'Settlement', icon: Landmark, group: 'Payment', flag: c?.status === 'SETTLED' ? true : c?.status === 'CLAIM_APPROVED' ? 'Due' : null },
    { key: 'activity', label: 'Activity', icon: History, group: 'Payment' },
  ];

  return (
    <>
      <RecordShell backLabel="Back to Insurance" onBack={place.close} patient={stay?.patient} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
        chips={c && <><Chip mono tone="green">{c.caseNumber}</Chip><Chip>{stay.admissionNumber}</Chip><Chip>{c.payer?.payerName}</Chip></>}
        right={c && <><div style={{ color: C.ink, fontWeight: 600, fontSize: 13 }}>{doctorName(stay.doctor)}</div><div>{stay.department?.name} · {stay.dischargeDate ? `left ${fmtDate(stay.dischargeDate)}` : `${stay.ward?.wardName ?? ''} ${stay.bed?.bedNumber ?? ''}`}</div></>}
        actions={c && <><Badge tone={state.tone}>{state.label}</Badge>{common.openBill && <Button small onClick={common.openBill}>Open Bill</Button>}</>}>
        {d && (
          <>
            {c.status === 'CANCELLED' && <Note tone="gray">This case was cancelled on {fmtDate(c.closedAt)}. The patient pays the bill.</Note>}
            {d.dischargeInProgress && ['WAITING_INSURER', 'ANSWER_QUERY', 'SEND_FINAL', 'VERIFY_POLICY', 'SEND_PREAUTH', 'APPROVED'].includes(d.step) && <Note tone="orange" icon={AlertTriangle}><strong>The patient is being discharged.</strong> {finalBill ? 'The insurer’s final approval is needed before the patient can leave.' : 'Billing has to finalize the bill, then ask for the final approval.'}</Note>}
            {openQueries.length > 0 && section !== 'queries' && <Note tone="red" icon={MessageCircleQuestion}><strong>The insurer asked:</strong> {openQueries[0].queryText} <Button tone="link" onClick={() => go('queries')}>Answer</Button></Note>}
            {section === 'overview' && <Overview {...common} cancel={mayEdit && beforeClaim ? () => setCancelling(true) : null} />}
            {section === 'policy' && <Policy {...common} cancel={mayEdit && beforeClaim ? () => setCancelling(true) : null} />}
            {section === 'documents' && <Documents {...common} />}
            {section === 'preauth' && <PreAuth {...common} />}
            {section === 'queries' && <Queries {...common} />}
            {section === 'claim' && <Claim {...common} />}
            {section === 'settlement' && <Settlement {...common} />}
            {section === 'activity' && <Card title="Activity"><Activity entries={d.timeline} /></Card>}
          </>
        )}
      </RecordShell>
      {cancelling && (
        <FormDialog title="Convert to self-pay?" sub="The case is cancelled and the whole bill becomes the patient’s share." columns={1} width={460} busy={busy} onClose={() => setCancelling(false)} submitLabel="Cancel the Case" submitTone="danger" onSubmit={body => run('post', `${base}/cancel`, body, 'Case cancelled, the patient pays')}
          fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 255, suggestions: ['Insurer refused cashless treatment', 'Policy expired', 'Treatment not covered', 'Patient prefers to claim later'] }]} />
      )}
    </>
  );
}

/** What the insurer should pay of the final bill: without the co-pay, and not more than the policy has left. */
const expectedShare = (c, bill) => {
  const share = Number(bill?.netAmount || 0) * (1 - Number(c.copayPercent || 0) / 100);
  return Math.floor(c.availableBalance !== null ? Math.min(share, Number(c.availableBalance)) : share);
};

// ─── Overview ────────────────────────────────────────────────────────────────

function Overview({ d, c, bill, stay, go, missing, finalBill, approvedOf, beforeClaim, openQueries, pending, cancel, openBill }) {
  const first = approvedOf('INITIAL'), last = approvedOf('FINAL'), extra = d.preAuths.filter(p => p.type === 'ENHANCEMENT');
  const rent = Number(stay.bed?.chargePerDay || 0), used = Number(bill?.netAmount || 0) / Number(c.approvedAmount || 0);
  const expired = c.policyValidTo && c.policyValidTo < stay.admissionDate.slice(0, 10);
  const claimMissing = missing('CLAIM').length;
  return (
    <>
      {expired && beforeClaim && <Note tone="red">The policy ended on {fmtDate(c.policyValidTo)}, before the admission.</Note>}
      {beforeClaim && c.roomRentLimit !== null && rent > Number(c.roomRentLimit) && !stay.dischargeDate && <Note tone="orange">The bed costs {money(rent)} a day, but the policy pays up to {money(c.roomRentLimit)}. The patient pays the difference, and many insurers then cut the other charges as well. Tell the family.</Note>}
      {beforeClaim && first && !finalBill && used >= 0.8 && !pending && <Note tone="orange">The bill has reached {Math.round(used * 100)}% of the approved amount. <Button tone="link" onClick={() => go('preauth')}>Ask for an enhancement</Button></Note>}
      <Kpis items={[
        { label: finalBill ? 'Final bill' : 'Bill so far', value: money(bill?.netAmount), sub: bill?.billNumber ?? 'not opened yet' },
        { label: 'Approved by insurer', value: money(c.approvedAmount), sub: last ? 'final approval' : first ? plural(d.preAuths.filter(p => p.status === 'APPROVED').length, 'approval') : 'nothing approved yet' },
        { label: 'Patient’s share', value: money(bill?.patientPayable), sub: c.copayPercent ? `co-pay ${c.copayPercent}%${last ? '' : ', counted at the final approval'}` : undefined },
        c.settledAt ? { label: 'Received', value: money(c.settledAmount), sub: fmtDate(c.settledAt), tone: 'green' } : { label: 'Balance on the policy', value: c.availableBalance !== null ? money(c.availableBalance) : '—', sub: c.sumInsured ? `of ${money(c.sumInsured)}` : undefined },
      ]} />
      <Stack columns="minmax(0,1.15fr) minmax(0,1fr)">
        <WorkflowCard title="Steps of the case" steps={[
          { label: 'Policy checked', done: c.eligibilityStatus === 'ELIGIBLE', problem: c.eligibilityStatus === 'NOT_ELIGIBLE', detail: c.eligibilityCheckedAt ? `${c.eligibilityReference ? `Ref ${c.eligibilityReference} · ` : ''}${fmtDateTime(c.eligibilityCheckedAt)}` : 'Active, and covers this treatment?', go: () => go('policy') },
          { label: 'Papers for the approval', done: missing('PREAUTH').length === 0, detail: missing('PREAUTH').length ? `${missing('PREAUTH').length} missing` : 'All received', go: () => go('documents') },
          { label: 'First approval', done: !!first, problem: d.step === 'PREAUTH_REJECTED', detail: first ? `${money(first.approvedAmount)} · ref ${first.approvalReference}` : pending?.type === 'INITIAL' ? `Asked for ${money(pending.requestedAmount)}, ${span(pending.requestedAt)} ago` : 'Before or soon after the admission', go: () => go('preauth') },
          { label: 'Enhancement', optional: true, done: extra.some(p => p.status === 'APPROVED'), detail: extra.length ? `${plural(extra.length, 'request')}${pending?.type === 'ENHANCEMENT' ? `, ${openQueries.length ? 'the insurer has a question' : 'one waiting'}` : ''}` : 'When the bill grows beyond the approval', go: () => go('preauth') },
          { label: 'Bill finalized', done: finalBill, detail: finalBill ? `${money(bill.netAmount)} on ${fmtDate(bill.finalizedAt)}` : 'Done by billing at the discharge', go: openBill || undefined },
          { label: 'Final approval', done: !!last, detail: last ? `${money(last.approvedAmount)} · ref ${last.approvalReference}` : pending?.type === 'FINAL' ? `Asked for ${money(pending.requestedAmount)}, ${span(pending.requestedAt)} ago` : 'For the final bill, before the patient leaves', go: () => go('preauth') },
          { label: 'Claim sent', done: !!c.claimSubmittedAt, detail: c.claimSubmittedAt ? `${c.claimNumber} · ${fmtDate(c.claimSubmittedAt)}` : claimMissing ? `${plural(claimMissing, 'paper')} still missing` : 'All papers are ready', go: () => go('claim') },
          { label: 'Payment received', done: c.status === 'SETTLED', problem: ['CLAIM_REJECTED', 'CLOSED'].includes(c.status), detail: c.settledAt ? `${money(c.settledAmount)} on ${fmtDate(c.settledAt)}` : c.status === 'CLAIM_APPROVED' ? `${money(c.claimApprovedAmount)} approved` : c.status === 'CLAIM_REJECTED' ? 'Claim rejected' : 'After the claim is approved', go: () => go('settlement') },
        ]} />
        <Stack>
          <Card title="Policy" action={<Button small tone="soft" onClick={() => go('policy')}>Policy Check</Button>}>
            <Facts items={[['Insurer', c.payer?.payerName], ['TPA', c.tpaName], ['Plan', c.plan?.planName], ['Policy number', c.policyNumber], ['Policy holder', c.policyHolder && `${c.policyHolder}${c.relationToPatient ? ` (${words(c.relationToPatient)})` : ''}`], ['Valid until', fmtDate(c.policyValidTo)], ['Room rent limit', c.roomRentLimit && `${money(c.roomRentLimit)} per day`], ['Contact', [c.payer?.contactPerson, c.payer?.contactPhone].filter(Boolean).join(', ')], ['Not covered', c.plan?.exclusions, true]]} />
          </Card>
          <Card title="Treatment">
            <Facts items={[['Reason for admission', stay.admissionReason, true], ['Diagnosis', d.preAuths[d.preAuths.length - 1]?.diagnosis ?? stay.finalDiagnosis, true], ['Admitted', fmtDateTime(stay.admissionDate)], [stay.dischargeDate ? 'Discharged' : 'In hospital for', stay.dischargeDate ? fmtDateTime(stay.dischargeDate) : span(stay.admissionDate)]]} />
          </Card>
          {Number(c.approvedAmount) > 0 && beforeClaim && <Card title="Approval used"><div style={{ display: 'flex', alignItems: 'center', gap: 20 }}><Meter value={bill?.netAmount} max={c.approvedAmount} text="of the approval" width={200} /><span style={{ fontSize: 13, color: C.sub }}>{money(bill?.netAmount)} of {money(c.approvedAmount)}</span></div></Card>}
          {cancel && <div style={{ textAlign: 'right' }}><Button small tone="danger" onClick={cancel}>Convert to Self-Pay</Button></div>}
        </Stack>
      </Stack>
    </>
  );
}

// ─── Policy ──────────────────────────────────────────────────────────────────

function Policy({ c, beforeClaim, mayEdit, run, busy, base, go, cancel }) {
  const payers = useLoad('/payers/active');
  const [payerId, setPayerId] = useState(c.payer?.id);
  const plans = useLoad(payerId ? `/insurance-plans/payer/${payerId}` : null);
  const list = plans.data || [], edit = beforeClaim && mayEdit;
  const result = c.eligibilityStatus, checked = result && result !== 'PENDING';
  const [checking, setChecking] = useState(!checked);
  return (
    <Stack>
      <Card title="Check with the insurer" sub="Call the insurer or the TPA, or use their website, and write down the answer." action={checked && <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Badge tone={result === 'ELIGIBLE' ? 'green' : 'red'}>{result === 'ELIGIBLE' ? 'Covered' : 'Not covered'}</Badge>{edit && !checking && <Button small onClick={() => setChecking(true)}>Check Again</Button>}</div>}>
        {checked && <div style={{ marginBottom: edit && checking ? 16 : 0 }}><Facts columns={4} items={[['Reference', c.eligibilityReference], ['Checked by', c.eligibilityCheckedBy], ['Checked', fmtDateTime(c.eligibilityCheckedAt)], ['Balance left', c.availableBalance !== null && money(c.availableBalance)], ['Notes', c.eligibilityNotes, true]]} /></div>}
        {result === 'NOT_ELIGIBLE' && beforeClaim && <Note tone="red" style={{ margin: '14px 0' }}>The insurer does not cover this treatment. Tell the family, then check again with other details or convert the case. {cancel && <Button tone="link" onClick={cancel}>Convert to self-pay</Button>}</Note>}
        {edit && checking ? (
          <Form key={c.eligibilityCheckedAt} draftKey="eligibility" columns={4} busy={busy} submitLabel={checked ? 'Save New Result' : 'Save Result'} onCancel={checked ? () => setChecking(false) : undefined} initial={{ availableBalance: c.availableBalance ?? c.sumInsured }} onSubmit={async body => { const saved = await run('post', `${base}/eligibility`, body, body.eligibilityStatus === 'ELIGIBLE' ? 'Policy is active. Ask for the approval next.' : 'Result saved'); if (saved) { setChecking(false); if (!checked && body.eligibilityStatus === 'ELIGIBLE') go('preauth'); } return saved; }}
            fields={[{ name: 'eligibilityStatus', label: 'Result', type: 'select', required: true, options: [{ value: 'ELIGIBLE', label: 'Covered' }, { value: 'NOT_ELIGIBLE', label: 'Not covered' }] }, { name: 'eligibilityReference', label: 'Reference number', maxLength: 50 }, { name: 'availableBalance', label: 'Balance left', type: 'number', min: 0, unit: '₹', show: v => v.eligibilityStatus !== 'NOT_ELIGIBLE' }, { name: 'eligibilityNotes', label: 'Notes', span: 'all', required: v => v.eligibilityStatus === 'NOT_ELIGIBLE', placeholder: 'Waiting period, room limit, what is not covered…' }]} />
        ) : !checked && <Empty>Not checked yet.</Empty>}
      </Card>
      <Card title="Policy details" sub={edit ? undefined : beforeClaim ? undefined : 'The claim is sent, so these details can no longer be changed.'}>
        {edit ? (
          <Form draftKey="policy" keep columns={3} busy={busy} submitLabel="Save Details" initial={{ ...c, payerId: c.payer?.id, planId: c.plan?.id }} change={(v, name) => { if (name === 'payerId') setPayerId(v.payerId); return planChange(list)(v, name); }} onSubmit={body => run('put', base, body, 'Policy details saved')} fields={policyFields(payers.data || [c.payer].filter(Boolean), plans.data || [c.plan].filter(Boolean))} />
        ) : <Facts columns={3} items={[['Insurer', c.payer?.payerName], ['Plan', c.plan?.planName], ['TPA', c.tpaName], ['Policy number', c.policyNumber], ['Member ID', c.memberId], ['Valid until', fmtDate(c.policyValidTo)], ['Policy holder', c.policyHolder], ['Relation to the patient', words(c.relationToPatient)], ['Sum insured', c.sumInsured && money(c.sumInsured)], ['Balance left', c.availableBalance && money(c.availableBalance)], ['Co-pay', c.copayPercent && `${c.copayPercent}%`], ['Room rent limit', c.roomRentLimit && `${money(c.roomRentLimit)} per day`], ['Remarks', c.remarks, true]]} />}
      </Card>
    </Stack>
  );
}

// ─── Documents ───────────────────────────────────────────────────────────────

function Documents({ d, base, run, busy, mayEdit, c }) {
  const [adding, setAdding] = useState(null);
  const live = !['SETTLED', 'CLOSED', 'CANCELLED'].includes(c.status);
  const List = ({ stage, title, sub }) => {
    const list = d.documents.filter(x => x.stage === stage), got = list.filter(x => x.received).length;
    return (
      <Card title={title} sub={sub} action={<div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Badge tone={got === list.length ? 'green' : 'orange'}>{got} of {list.length}</Badge>{mayEdit && live && <Button small onClick={() => setAdding(stage)}>Add</Button>}</div>}>
        {list.map(x => (
          <label key={x.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '9px 0', borderTop: `1px solid ${C.soft}`, cursor: mayEdit && live ? 'pointer' : 'default' }}>
            <input type="checkbox" checked={x.received} disabled={!mayEdit || !live || busy} onChange={e => run('put', `${base}/documents/${x.id}`, { received: e.target.checked }, e.target.checked ? 'Marked as received' : 'Marked as missing')} style={{ width: 16, height: 16, marginTop: 1, accentColor: C.navy }} />
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontSize: 13, color: C.ink, fontWeight: 500 }}>{x.name}{!x.mandatory && <span style={{ color: C.sub, fontWeight: 400 }}> (if needed)</span>}</span><span style={{ fontSize: 11, color: C.sub }}>{x.received ? `${x.receivedBy ?? ''} · ${fmtDateTime(x.receivedAt)}` : 'Not received'}</span></span>
            {!x.received && x.mandatory && <Badge tone="orange">Missing</Badge>}
          </label>
        ))}
      </Card>
    );
  };
  return (
    <>
      <Stack columns={2}>{List({ stage: 'PREAUTH', title: 'For the approval', sub: 'Sent with the pre-authorization request' })}{List({ stage: 'CLAIM', title: 'For the claim', sub: 'Collected at the discharge, sent with the claim' })}</Stack>
      {adding && <FormDialog title="Add a document" columns={1} width={440} busy={busy} onClose={() => setAdding(null)} submitLabel="Add Document" initial={{ mandatory: true }} onSubmit={body => run('post', `${base}/documents`, { ...body, stage: adding }, 'Document added')} fields={[{ name: 'name', label: 'Document', required: true, maxLength: 100, suggestions: ['Police report (MLC)', 'Operation notes', 'Angiography report', 'Past treatment records', 'Cancelled cheque', 'KYC form'] }, { name: 'mandatory', label: 'The claim cannot go out without it', type: 'checkbox' }]} />}
    </>
  );
}

// ─── Pre-authorization ───────────────────────────────────────────────────────

function PreAuth({ d, c, bill, stay, base, run, busy, go, mayEdit, mayCreate, beforeClaim, pending, missing, finalBill, approvedOf }) {
  const [again, setAgain] = useState(false);
  const first = approvedOf('INITIAL'), last = approvedOf('FINAL'), latest = d.preAuths[d.preAuths.length - 1];
  const types = first ? [finalBill ? 'FINAL' : 'ENHANCEMENT'] : ['INITIAL'];
  const balance = c.availableBalance !== null ? Number(c.availableBalance) : null;
  const ready = beforeClaim && c.eligibilityStatus === 'ELIGIBLE' && !pending;
  const type = types[0], papers = missing('PREAUTH');
  const most = balance === null ? undefined : type === 'ENHANCEMENT' ? Math.max(0, balance - Number(c.approvedAmount || 0)) : balance;
  return (
    <Stack>
      {pending && (
        <Card title={`${TYPE[pending.type]}: waiting for the insurer`} sub={`${pending.requestNumber} · asked for ${money(pending.requestedAmount)}, ${span(pending.requestedAt)} ago`} action={<Badge tone={REQUEST[pending.status].tone}>{REQUEST[pending.status].label}</Badge>}>
          {pending.status === 'QUERY' && <Note tone="red">The insurer has a question. <Button tone="link" onClick={() => go('queries')}>Answer it</Button></Note>}
          {mayEdit ? (
            <Form key={pending.id} draftKey="decision" columns={4} busy={busy} submitLabel="Save Decision" submitTone="primary" initial={{ approvedAmount: '' }} onSubmit={body => run('post', `${base}/preauths/${pending.id}/decision`, body, body.decision === 'APPROVED' ? `Approval of ${money(body.approvedAmount)} saved` : 'Refusal saved')}
              fields={[{ name: 'decision', label: 'The insurer’s decision', type: 'select', required: true, options: [{ value: 'APPROVED', label: 'Approved' }, { value: 'REJECTED', label: 'Refused' }] }, { name: 'approvedAmount', label: 'Approved amount', type: 'number', unit: '₹', required: true, min: 1, max: pending.requestedAmount, show: v => v.decision !== 'REJECTED' }, { name: 'approvalReference', label: 'Approval reference', required: true, maxLength: 100, show: v => v.decision !== 'REJECTED' }, { name: 'decisionRemarks', label: 'Conditions or reason', span: 'all', required: v => v.decision === 'REJECTED', maxLength: 1000, placeholder: 'What the approval letter says' }]} />
          ) : <Empty>The insurance desk records the decision here.</Empty>}
          {mayEdit && pending.status === 'SUBMITTED' && <div style={{ marginTop: 12, fontSize: 13, color: C.sub }}>The insurer wants to know something first? <Button tone="link" onClick={() => go('queries')}>Record the question</Button></div>}
        </Card>
      )}
      {!pending && beforeClaim && c.eligibilityStatus !== 'ELIGIBLE' && <Card title="Ask for approval"><Empty action={<Button onClick={() => go('policy')}>Policy Check</Button>}>Check the policy with the insurer first.</Empty></Card>}
      {ready && last && !again && <Note tone="green" icon={BadgeCheck}>The final approval of {money(last.approvedAmount)} is in. <Button tone="link" onClick={() => go('claim')}>Submit the claim</Button>{mayCreate && <> or <Button tone="link" onClick={() => setAgain(true)}>ask again for another amount</Button></>}</Note>}
      {ready && mayCreate && (!last || again) && (
        <Card title={{ INITIAL: d.preAuths.length ? 'Ask again for the first approval' : 'Ask for the first approval', ENHANCEMENT: 'Ask for an enhancement', FINAL: 'Ask for the final approval' }[type]} sub={{ INITIAL: 'The expected cost of the whole stay.', ENHANCEMENT: `More money on top of the ${money(c.approvedAmount)} already approved, because the stay or the treatment has changed.`, FINAL: `For the final bill of ${money(bill?.netAmount)}. It replaces the earlier approvals.` }[type]}>
          {type !== 'FINAL' && papers.length > 0 && <Note tone="orange">Still missing: {papers.map(x => x.name).join(', ')}. <Button tone="link" onClick={() => go('documents')}>Documents</Button></Note>}
          <Form key={`${type}-${d.preAuths.length}`} draftKey={`request-${type}`} columns={3} busy={busy} submitIcon={Send} submitLabel="Send Request" submitTone="primary"
            initial={{ diagnosis: stay.finalDiagnosis || latest?.diagnosis, icd10Code: latest?.icd10Code, treatmentPlan: type === 'ENHANCEMENT' ? '' : latest?.treatmentPlan, treatingDoctor: latest?.treatingDoctor || doctorName(stay.doctor), expectedStayDays: type === 'FINAL' ? Math.max(1, daysBetween(stay.admissionDate, stay.dischargeDate || isoDate())) : latest?.expectedStayDays, requestedAmount: type === 'FINAL' ? expectedShare(c, bill) : '' }}
            onSubmit={async body => { const saved = await run('post', `${base}/preauths`, { ...body, type }, 'Request sent. Record the decision when the insurer answers.'); if (saved) setAgain(false); return saved; }}
            fields={[
              { name: 'diagnosis', label: 'Diagnosis', required: true, span: 2, maxLength: 255 }, { name: 'icd10Code', label: 'ICD-10 code', maxLength: 20 },
              { name: 'treatmentPlan', label: type === 'ENHANCEMENT' ? 'Reason for the enhancement' : 'Treatment plan', type: 'textarea', required: true, rows: 3 },
              { name: 'treatingDoctor', label: 'Treating doctor', maxLength: 100 }, { name: 'expectedStayDays', label: type === 'FINAL' ? 'Days in hospital' : 'Expected stay', type: 'number', min: 1, max: 365, step: 1, unit: 'days' },
              { name: 'requestedAmount', label: 'Amount requested', type: 'number', required: true, min: 1, max: most, unit: '₹', hint: type === 'FINAL' ? (c.copayPercent ? `Bill ${money(bill?.netAmount)} less ${c.copayPercent}% co-pay` : undefined) : most !== undefined ? `Up to ${money(most)} is left on the policy` : undefined },
            ]} />
        </Card>
      )}
      <Card title="Requests so far">
        <MiniTable rows={[...d.preAuths].reverse()} empty="No request sent yet." columns={[
          { label: 'Request', render: p => <Two mono top={p.requestNumber} bottom={`${fmtDateTime(p.requestedAt)} · ${p.requestedBy ?? ''}`} /> }, { label: 'Type', render: p => TYPE[p.type] }, { label: 'Asked for', align: 'right', nowrap: true, render: p => money(p.requestedAmount) },
          { label: 'Approved', align: 'right', nowrap: true, render: p => (p.status === 'APPROVED' ? <strong>{money(p.approvedAmount)}</strong> : '—') }, { label: 'Status', render: p => <Badge tone={REQUEST[p.status]?.tone}>{REQUEST[p.status]?.label}</Badge> },
          { label: 'Answer', render: p => (p.decidedAt ? <Two top={[p.approvalReference && `Ref ${p.approvalReference}`, `after ${span(p.requestedAt, p.decidedAt)}`].filter(Boolean).join(', ')} bottom={p.decisionRemarks} /> : '—') }, { label: '', align: 'right', render: p => <Button small icon={Printer} aria-label={`Print ${p.requestNumber}`} onClick={() => printRequest(c, p)}>Print</Button> },
        ]} />
      </Card>
    </Stack>
  );
}

// ─── Queries ─────────────────────────────────────────────────────────────────

function Queries({ d, c, base, run, busy, mayEdit, openQueries, pending }) {
  const waiting = pending || c.status === 'CLAIM_SUBMITTED', answered = d.queries.filter(q => q.status !== 'OPEN');
  return (
    <Stack>
      {openQueries.map(q => {
        const late = q.dueBy && toDate(q.dueBy) < new Date();
        return (
          <Card key={q.id} title="The insurer asks" sub={`${q.stage === 'CLAIM' ? 'About the claim' : 'About the approval'} · ${fmtDateTime(q.raisedAt)}`} action={q.dueBy && <Badge tone={late ? 'red' : 'orange'}>{late ? 'Was due' : 'Answer by'} {fmtDateTime(q.dueBy)}</Badge>}>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: C.ink, lineHeight: 1.6, whiteSpace: 'pre-line' }}>{q.queryText}</p>
            {mayEdit && <Form draftKey={`answer-${q.id}`} columns={1} busy={busy} submitLabel="Save Answer" submitTone="primary" onSubmit={body => run('post', `${base}/queries/${q.id}/answer`, body, 'Answer saved. It is with the insurer again.')} fields={[{ name: 'response', label: 'Our answer', type: 'textarea', required: true, placeholder: 'What was sent: reports, notes of the doctor…' }]} />}
          </Card>
        );
      })}
      {mayEdit && waiting && (
        <Card title="Record a question from the insurer" sub={openQueries.length ? 'One more question' : 'By e-mail, portal or phone'}>
          <Form draftKey="query" columns={2} busy={busy} submitLabel="Save Question" onSubmit={body => run('post', `${base}/queries`, body, 'Question saved')} fields={[{ name: 'queryText', label: 'Question', type: 'textarea', required: true }, { name: 'dueBy', label: 'Answer by', type: 'datetime' }]} />
        </Card>
      )}
      <Card title="Earlier questions">
        {answered.length === 0 ? <Empty>{d.queries.length ? 'None answered yet.' : waiting ? 'The insurer has not asked anything.' : 'No questions. They can come while a request or a claim is with the insurer.'}</Empty> : answered.map((q, i) => (
          <div key={q.id} style={{ padding: '10px 0', borderTop: i ? `1px solid ${C.soft}` : 'none', fontSize: 13, lineHeight: 1.6 }}>
            <div style={{ color: C.ink, fontWeight: 600 }}>{q.queryText}</div><div style={{ color: C.text, whiteSpace: 'pre-line' }}>{q.status === 'CLOSED' ? 'Not answered: the insurer had already decided, or the case was cancelled.' : q.response}</div>
            <div style={{ fontSize: 11, color: C.sub }}>Asked {fmtDateTime(q.raisedAt)} · {q.status === 'CLOSED' ? `closed ${fmtDateTime(q.respondedAt)}` : `answered by ${q.respondedBy} after ${span(q.raisedAt, q.respondedAt)}`}</div>
          </div>
        ))}
      </Card>
    </Stack>
  );
}

// ─── Claim ───────────────────────────────────────────────────────────────────

const ClaimFacts = ({ c }) => <Facts columns={4} items={[['Claim number', c.claimNumber], ['Claimed', c.claimAmount && money(c.claimAmount)], ['Sent', fmtDateTime(c.claimSubmittedAt)], ['Sent by', c.claimSubmittedBy], ['Decided', fmtDateTime(c.claimDecidedAt)], ['Approved', c.claimApprovedAmount !== null && money(c.claimApprovedAmount)], [c.status === 'CLAIM_REJECTED' ? 'Reason of the insurer' : 'Remarks', c.claimRemarks, true]]} />;

function Claim({ d, c, bill, base, run, busy, go, mayEdit, missing, finalBill, approvedOf, openBill, openQueries }) {
  const [closing, setClosing] = useState(false);
  const papers = missing('CLAIM'), last = approvedOf('FINAL');
  const ready = finalBill && last && !papers.length;
  const print = <Button small icon={Printer} onClick={() => printClaim(d)}>Print Claim</Button>;
  if (c.status === 'CANCELLED') return <Card><Empty>The case was cancelled, so there is no claim.</Empty></Card>;
  if (c.status === 'OPEN') return (
    <Stack>
      <WorkflowCard title="Before the claim can go out" steps={[
        { label: 'Bill finalized', done: finalBill, detail: finalBill ? `${bill.billNumber} · ${money(bill.netAmount)}` : 'Done by billing at the discharge', go: openBill || undefined },
        { label: 'Final approval', done: !!last, detail: last ? `${money(last.approvedAmount)} · ref ${last.approvalReference}` : 'Ask the insurer once the bill is final', go: () => go('preauth') },
        { label: 'All papers collected', done: !papers.length, detail: papers.length ? `Missing: ${papers.map(x => x.name).join(', ')}` : 'Everything is there', go: () => go('documents') },
      ]} />
      {ready && (
        <Card title="Submit the claim" sub={`${money(bill.insuranceAmount)} of the ${money(bill.netAmount)} bill. After this the bill cannot be reopened.`} action={print}>
          {mayEdit ? <Form draftKey="claim" columns={1} busy={busy} submitLabel="Submit Claim" submitIcon={Send} submitTone="primary" onSubmit={body => run('post', `${base}/claim`, body, 'Claim submitted')} fields={[{ name: 'claimRemarks', label: 'Remarks', maxLength: 1000, placeholder: 'How it was sent: portal, courier number…' }]} /> : <Empty>The insurance desk submits the claim.</Empty>}
        </Card>
      )}
    </Stack>
  );
  return (
    <Stack>
      <Card title="Claim" action={<div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Badge tone={STEP[c.status].tone}>{STEP[c.status].label}</Badge>{print}</div>}><ClaimFacts c={c} /></Card>
      {c.status === 'CLAIM_SUBMITTED' && (
        <Card title="The insurer’s decision" sub={`Waiting for ${span(c.claimSubmittedAt)}`}>
          {openQueries.length > 0 && <Note tone="orange">A question of the insurer is still open. <Button tone="link" onClick={() => go('queries')}>Answer it</Button></Note>}
          {mayEdit ? <Form draftKey="claimDecision" columns={3} busy={busy} submitLabel="Save Decision" submitTone="primary" initial={{ claimApprovedAmount: c.claimAmount }} onSubmit={async body => { const saved = await run('post', `${base}/claim/decision`, body, body.decision === 'APPROVED' ? 'Claim approved. Record the payment when it arrives.' : 'Rejection saved'); if (saved && body.decision === 'APPROVED') go('settlement'); return saved; }}
            fields={[{ name: 'decision', label: 'Decision', type: 'select', required: true, options: [{ value: 'APPROVED', label: 'Approved' }, { value: 'REJECTED', label: 'Rejected' }] }, { name: 'claimApprovedAmount', label: 'Approved amount', type: 'number', unit: '₹', required: true, min: 1, max: c.claimAmount, show: v => v.decision !== 'REJECTED' }, { name: 'claimRemarks', label: 'Remarks or reason', span: 'all', required: v => v.decision === 'REJECTED', maxLength: 1000 }]} /> : <Empty>The insurance desk records the decision.</Empty>}
        </Card>
      )}
      {c.status === 'CLAIM_REJECTED' && mayEdit && (
        <Card title="Appeal the rejection" sub="Sends the claim again with your reasons. Attach new papers in Documents first." action={<Button small tone="danger" onClick={() => setClosing(true)}>Accept the Rejection</Button>}>
          {papers.length > 0 && <Note tone="orange">Missing: {papers.map(x => x.name).join(', ')}.</Note>}
          <Form draftKey="appeal" columns={1} busy={busy} disabled={papers.length > 0} submitLabel="Send Appeal" submitTone="primary" onSubmit={body => run('post', `${base}/claim`, body, 'Appeal sent')} fields={[{ name: 'claimRemarks', label: 'Grounds for the appeal', type: 'textarea', required: true, maxLength: 1000 }]} />
        </Card>
      )}
      {closing && <FormDialog title="Accept the rejection?" sub={`Nothing comes from the insurer. Decide who carries the ${money(c.claimAmount)}.`} columns={1} width={460} busy={busy} onClose={() => setClosing(false)} submitLabel="Close the Case" submitTone="danger" onSubmit={body => run('post', `${base}/claim/accept-rejection`, body, 'Case closed')} fields={[{ name: 'disallowedAction', label: 'Who pays?', type: 'select', required: true, options: DISALLOWED }]} />}
    </Stack>
  );
}

// ─── Settlement ──────────────────────────────────────────────────────────────

function Settlement({ c, base, run, busy, go, mayEdit, openBill }) {
  const short = v => Math.max(0, Math.round((Number(c.claimAmount || 0) - Number(v.settledAmount || 0) - Number(v.tdsAmount || 0)) * 100) / 100);
  if (['SETTLED', 'CLOSED'].includes(c.status)) return (
    <Card title={c.status === 'SETTLED' ? 'Paid by the insurer' : 'Closed without payment'} sub={`${fmtDateTime(c.settledAt)}${c.claimSubmittedAt ? `, ${plural(daysBetween(c.claimSubmittedAt, c.settledAt), 'day')} after the claim` : ''}`} action={openBill && <Button small onClick={openBill}>Open Bill</Button>}>
      <Facts columns={3} items={[['Claimed', money(c.claimAmount)], ['Received', money(c.settledAmount)], ['TDS deducted', money(c.tdsAmount)], ['Not paid', money(c.disallowedAmount)], ['Amount not paid', Number(c.disallowedAmount) > 0 && DISALLOWED.find(x => x.value === c.disallowedAction)?.label], ['Bank reference', c.settlementReference]]} />
    </Card>
  );
  if (c.status !== 'CLAIM_APPROVED') return <Card title="Settlement"><Empty action={<Button onClick={() => go('claim')}>Claim</Button>}>The payment is recorded here once the insurer has approved the claim.</Empty></Card>;
  return (
    <Card title="Record the payment" sub={`The insurer approved ${money(c.claimApprovedAmount)} of the ${money(c.claimAmount)} claimed.`}>
      {mayEdit ? (
        <Form draftKey="settlement" columns={3} busy={busy} submitLabel={v => (Number(v.settledAmount) > 0 ? `Record ${money(v.settledAmount)}` : 'Record Payment')} submitTone="primary" initial={{ settledAmount: c.claimApprovedAmount }} onSubmit={body => run('post', `${base}/claim/settlement`, body, 'Payment recorded. The bill is updated.')}
          fields={[
            { name: 'settledAmount', label: 'Amount received in the bank', type: 'number', unit: '₹', required: true, min: 1, max: c.claimApprovedAmount }, { name: 'tdsAmount', label: 'TDS deducted by the insurer', type: 'number', unit: '₹', min: 0, max: v => Math.max(0, Number(c.claimApprovedAmount) - Number(v.settledAmount || 0)), hint: 'Tax the insurer paid for the hospital' },
            { name: 'settlementReference', label: 'Bank reference (UTR)', required: true, maxLength: 100 }, { name: 'disallowedAction', label: 'What happens to the part not paid?', type: 'select', required: true, options: DISALLOWED, show: v => short(v) > 0, hint: v => `${money(short(v))} of the claim is not paid`, span: 2 },
          ]} />
      ) : <Empty>The insurance desk records the payment.</Empty>}
    </Card>
  );
}
