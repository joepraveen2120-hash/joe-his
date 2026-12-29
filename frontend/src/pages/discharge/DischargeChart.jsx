import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, BedDouble, Building, ClipboardList, DoorOpen, FileText, History, MessagesSquare, Printer, Sparkles, UserX, WalletCards } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, Empty, Facts, Note, RecordShell, Stack, StepBar, WorkflowCard } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { errorText, useNotify, useRecord } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtDateTime, isoDate, isoMinute, money, plural, span, words } from '../../components/module/format';
import api from '../../utils/api';
import { DEPARTMENT, STEP_SECTION, TYPE, goesHome, nextStep, printGatePass, printSummary, summaryFields } from './dischargeData';

export default function DischargeChart({ id, place }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const { data: d, loading, error, reload, busy, run } = useRecord(`/discharges/${id}`);
  const [cancelling, setCancelling] = useState(false);
  const c = d?.case, stay = c?.admission, type = c?.dischargeType;
  const running = c?.status === 'IN_PROGRESS';
  const mayEdit = hasPermission('DISCHARGE_EDIT');
  const base = `/discharges/${id}`, go = place.setSection, section = place.section || 'overview';
  const next = d && nextStep({ case: c, steps: d.steps, pendingDepartments: d.clearances.filter(x => x.clearance.status === 'PENDING').map(x => x.clearance.department) });
  const step = key => d?.steps.find(s => s.key === key);
  const pending = (d?.clearances || []).filter(x => x.clearance.status === 'PENDING');
  const links = {
    BILLING: d?.bill && `/billing?id=${d.bill.id}`, INSURANCE: d?.insuranceCaseId && `/insurance?id=${d.insuranceCaseId}`,
  };
  const visit = key => { const x = DEPARTMENT[key]; return x?.path && hasPermission(x.perm) ? () => navigate(links[key] || x.path) : null; };
  const common = {
    d, c, stay, type, running, base, run, busy, go, step, pending, visit, mayEdit, mayApprove: mayEdit && ['DOCTOR', 'ADMIN'].includes(user?.role), isAdmin: user?.role === 'ADMIN',
    mayCounsel: mayEdit || hasPermission('NURSING_EDIT'), mayRelease: mayEdit || hasPermission('ADT_EDIT'), hasPermission, navigate,
  };
  const flag = key => (!step(key) ? null : step(key).done || null);

  const sections = [
    { key: 'overview', label: 'Overview', icon: ClipboardList, group: 'Discharge' },
    { key: 'summary', label: type === 'EXPIRED' ? 'Death Summary' : 'Summary', icon: FileText, group: 'Discharge', flag: flag('SUMMARY') },
    { key: 'details', label: type === 'EXPIRED' ? 'Death Details' : 'Receiving Hospital', icon: Building, group: 'Discharge', hidden: !step('DETAILS'), flag: flag('DETAILS') },
    { key: 'clearances', label: 'Clearances', icon: BadgeCheck, group: 'Discharge', hidden: d && !step('CLEARANCE'), flag: flag('CLEARANCE') || (running ? pending.length || null : null) },
    { key: 'counselling', label: 'Counselling', icon: MessagesSquare, group: 'Leaving', hidden: d && !step('COUNSELLING'), flag: flag('COUNSELLING') },
    { key: 'leave', label: type === 'ABSCONDED' ? 'Close the Stay' : 'Gate Pass & Exit', icon: DoorOpen, group: 'Leaving', flag: flag('EXIT') },
    { key: 'activity', label: 'Activity', icon: History, group: 'Leaving' },
  ];

  return (
    <>
      <RecordShell backLabel="Back to Discharge" onBack={place.close} patient={stay?.patient} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
        chips={c && <><Chip mono tone="green">{c.caseNumber}</Chip><Chip>{stay.admissionNumber}</Chip><Chip tone={TYPE[type]?.tone}>{TYPE[type]?.label}</Chip></>}
        right={c && <><div style={{ color: C.ink, fontWeight: 600, fontSize: 13 }}>{doctorName(stay.doctor)}</div><div>{stay.department?.name} · {[(stay.bed ?? c.releasedBed)?.ward?.wardName ?? stay.ward?.wardName, (stay.bed ?? c.releasedBed)?.bedNumber].filter(Boolean).join(' ')}</div></>}
        actions={c && <><Badge tone={next.tone}>{next.label === 'Finished' ? (type === 'EXPIRED' || type === 'ABSCONDED' ? 'Closed' : 'Discharged') : next.label}</Badge>{d.summary && <Button small icon={Printer} onClick={() => printSummary(c, d.summary)}>Summary</Button>}</>}
        banner={d && c.status !== 'CANCELLED' && <div style={{ background: C.white, borderBottom: `1px solid ${C.line}`, padding: '10px 24px', flexShrink: 0 }}><StepBar steps={d.steps} /></div>}>
        {d && (
          <>
            {c.status === 'CANCELLED' && <Note tone="gray">This discharge was cancelled and the patient stayed{c.cancelReason ? `: ${c.cancelReason}` : ''}.</Note>}
            {section === 'overview' && <Overview {...common} cancel={mayEdit && running ? () => setCancelling(true) : null} />}
            {section === 'summary' && <Summary {...common} />}
            {section === 'details' && <Details {...common} />}
            {section === 'clearances' && <Clearances {...common} />}
            {section === 'counselling' && <Counselling {...common} />}
            {section === 'leave' && <Leave {...common} />}
            {section === 'activity' && <Card title="Activity"><Activity entries={d.timeline} /></Card>}
          </>
        )}
      </RecordShell>
      {cancelling && (
        <FormDialog title="Cancel this discharge?" sub="The patient stays in the hospital. A new discharge can be ordered later." columns={1} width={440} busy={busy} onClose={() => setCancelling(false)} submitLabel="Cancel Discharge" submitTone="danger" onSubmit={body => run('post', `${base}/cancel`, body, 'Discharge cancelled, the patient stays')}
          fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 255, suggestions: ['Condition got worse', 'More tests needed', 'Family asked to stay longer', 'Ordered by mistake'] }]} />
      )}
    </>
  );
}

// ─── Overview ────────────────────────────────────────────────────────────────

function Overview({ d, c, stay, running, go, step, pending, visit, cancel, hasPermission, navigate }) {
  const bill = d.bill, open = pending.filter(x => x.pending.length > 0);
  const detail = s => {
    if (s.key === 'CLEARANCE') return s.done ? 'All departments cleared' : `${s.detail} cleared`;
    if (s.done) return [s.detail, s.at && fmtDateTime(s.at)].filter(Boolean).join(' · ');
    return { SUMMARY: d.summary ? 'Written, not approved yet' : 'Not written yet', DETAILS: 'Needed before the patient leaves', COUNSELLING: 'Medicines, diet, follow-up and warning signs', GATE_PASS: 'After everything above', EXIT: 'Frees the bed', BED: 'By housekeeping' }[s.key];
  };
  return (
    <Stack columns="minmax(0,1.15fr) minmax(0,1fr)">
      <WorkflowCard title="Steps of the discharge" steps={d.steps.map(s => ({ label: s.label, done: s.done, detail: detail(s), go: s.key === 'ORDER' ? undefined : () => go(STEP_SECTION[s.key]) }))} />
      <Stack>
        <Card title="Discharge order" action={cancel && <Button small tone="danger" onClick={cancel}>Cancel Discharge</Button>}>
          <Facts items={[['Type', TYPE[c.dischargeType]?.label], ['Ordered by', c.orderedBy], ['Ordered', fmtDateTime(c.orderedAt)], [running ? 'In progress for' : 'From order to exit', running ? span(c.orderedAt) : c.exitedAt && span(c.orderedAt, c.exitedAt)], ['Planned for', c.plannedAt && fmtDateTime(c.plannedAt)], ['In hospital since', fmtDate(stay.admissionDate)], ['Reason', c.reason, true], ['Reason for admission', stay.admissionReason, true]]} />
        </Card>
        {running && step('CLEARANCE') && (
          <Card title="Still open in the departments" action={<Button small tone="soft" onClick={() => go('clearances')}>Clearances</Button>}>
            {open.length === 0 ? <Empty>{pending.length ? `${plural(pending.length, 'department')} can clear the patient now.` : 'Nothing is open.'}</Empty> : open.map(x => (
              <div key={x.clearance.id} style={{ display: 'flex', gap: 10, padding: '6px 0', fontSize: 13 }}><strong style={{ width: 110, flexShrink: 0, color: C.ink }}>{DEPARTMENT[x.clearance.department]?.label}</strong><span style={{ color: C.text }}>{x.pending[0]}{x.pending.length > 1 && <span style={{ color: C.sub }}> and {x.pending.length - 1} more</span>}</span></div>
            ))}
          </Card>
        )}
        <Card title="Bill" icon={WalletCards} action={visit('BILLING') && bill && <Button small onClick={visit('BILLING')}>Open Bill</Button>}>
          {bill ? <Facts items={[['Bill', bill.billNumber], ['Status', bill.stage === 'FINALIZED' ? 'Finalized' : 'Still running'], ['Net amount', money(bill.netAmount)], ['Insurer’s share', bill.insuranceAmount > 0 && money(bill.insuranceAmount)], ['Paid by patient', money(bill.patientPaid)], [Number(bill.patientBalance) === 0 ? 'Balance' : bill.patientBalance > 0 ? 'Patient owes' : bill.stage === 'FINALIZED' ? 'To refund' : 'Advance left', money(Math.abs(bill.patientBalance))]]} /> : <Empty>No bill yet.</Empty>}
        </Card>
        {c.status === 'COMPLETED' && (
          <Card title="After the discharge">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {goesHome(c.dischargeType) && <Button small onClick={() => navigate('/followup?tab=all')}>Follow-up Calls</Button>}
              {hasPermission('MRD_VIEW') && <Button small onClick={() => navigate('/mrd')}>Medical Records</Button>}
              {hasPermission('EMR_VIEW') && <Button small onClick={() => navigate(`/emr?id=${stay.patient.id}`)}>Clinical Record</Button>}
            </div>
          </Card>
        )}
      </Stack>
    </Stack>
  );
}

// ─── Summary ─────────────────────────────────────────────────────────────────

function Summary({ d, c, type, running, base, run, busy, mayEdit, mayApprove }) {
  const notify = useNotify();
  const [drafting, setDrafting] = useState(false);
  const s = d.summary, approved = !!c.summaryApprovedAt;
  const fields = summaryFields(type, isoDate());
  const title = type === 'EXPIRED' ? 'Death summary' : 'Discharge summary';

  if (approved || !running || !mayEdit) return (
    <Card title={title} sub={approved ? `Approved by ${c.summaryApprovedBy}, ${fmtDateTime(c.summaryApprovedAt)}` : s ? 'Not approved yet' : undefined}
      action={s && <div style={{ display: 'flex', gap: 10 }}>{running && mayEdit && approved && !c.gatePassAt && <Button small busy={busy} onClick={() => run('post', `${base}/summary/reopen`, {}, 'The summary can be changed again')}>Change</Button>}<Button small icon={Printer} onClick={() => printSummary(c, s)}>Print</Button></div>}>
      {s ? <Facts items={fields.map(f => [f.label, f.type === 'date' ? s[f.name] && fmtDate(s[f.name]) : f.name === 'conditionAtDischarge' ? words(s[f.name]) : s[f.name], f.type === 'textarea' || f.name === 'followUpInstructions'])} /> : <Empty>{running ? 'The doctor has not written the summary yet.' : 'No summary was written.'}</Empty>}
    </Card>
  );

  // Only fills what is still empty, so nothing that was typed is lost.
  const draft = async (values, fill) => {
    setDrafting(true);
    try {
      const { data } = await api.get(`${base}/summary-draft`);
      const more = Object.fromEntries(Object.entries(data).filter(([key, value]) => key in values && !values[key] && value).map(([key, value]) => [key, String(value)]));
      if (Object.keys(more).length) { fill(more); notify('Filled in from the chart. Please read it and correct it.'); } else notify('There is nothing more to take over from the chart.');
    } catch (e) { notify(errorText(e), 'error'); } finally { setDrafting(false); }
  };
  return (
    <Card title={title} sub={s ? 'Saved, not approved yet. The departments need it for their clearance.' : 'Start from the chart, then correct and complete it.'}>
      <Form key={s?.modifiedDate ?? 'new'} draftKey="summary" keep columns={4} busy={busy} submitTone="primary" submitLabel={v => (v.approve === true ? 'Save and Approve' : 'Save Summary')} initial={s ?? { conditionAtDischarge: type === 'EXPIRED' ? 'EXPIRED' : '' }}
        onSubmit={async ({ approve, ...body }) => { const saved = await run('put', `${base}/summary`, body, approve ? undefined : 'Summary saved'); return saved && approve ? run('post', `${base}/summary/approve`, {}, 'Summary approved') : saved; }}
        fields={[...fields.map(f => ({ ...f, required: f.required && (v => v.approve === true) })), mayApprove && { name: 'approve', label: 'I have read the summary and approve it', type: 'checkbox', span: 'all' }].filter(Boolean)}
        extra={(values, fill) => <div style={{ marginTop: 14 }}><Button icon={Sparkles} busy={drafting} onClick={() => draft(values, fill)}>Fill Empty Fields from the Chart</Button></div>} />
      {!mayApprove && <Note style={{ margin: '14px 0 0' }}>A doctor has to approve the summary.</Note>}
    </Card>
  );
}

// ─── Clearances ──────────────────────────────────────────────────────────────

function Clearances({ d, running, base, run, busy, visit, isAdmin }) {
  const [department, setDepartment] = useState(null);
  // The dialog follows the record: it closes by itself when a colleague was faster
  const clearing = d.clearances.find(c => c.clearance.department === department && c.clearance.status === 'PENDING');
  const name = DEPARTMENT[department]?.label ?? department, blocked = clearing?.pending.length > 0;
  return (
    <>
      <Stack columns={2}>
        {d.clearances.map(({ clearance: x, pending, allowed }) => {
          const dep = DEPARTMENT[x.department] ?? { label: x.department }, open = x.status === 'PENDING', block = pending.length > 0;
          const mayForce = x.department !== 'BILLING' || isAdmin;
          return (
            <Card key={x.id} title={dep.label} sub={dep.about} action={<Badge tone={x.status === 'CLEARED' ? 'green' : x.status === 'OVERRIDDEN' ? 'orange' : block ? 'red' : 'blue'}>{x.status === 'CLEARED' ? 'Cleared' : x.status === 'OVERRIDDEN' ? 'Cleared with open items' : block ? plural(pending.length, 'open item') : 'Ready to clear'}</Badge>}>
              {block && <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 13, color: C.text, lineHeight: 1.7 }}>{pending.map(p => <li key={p}>{p}</li>)}</ul>}
              {!open && <Facts items={[['Cleared by', x.clearedBy], ['Time', fmtDateTime(x.clearedAt)], ['Remarks', x.remarks, true]]} />}
              {open && running && (
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  {allowed && !block && <Button small tone="save" busy={busy} onClick={() => setDepartment(x.department)}>Clear {dep.label}</Button>}
                  {allowed && block && mayForce && <Button small tone="danger" onClick={() => setDepartment(x.department)}>Clear Anyway</Button>}
                  {visit(x.department) && <Button small onClick={visit(x.department)}>Open {dep.label}</Button>}
                  {!allowed && <span style={{ fontSize: 12, color: C.sub }}>{dep.label} clears this itself.</span>}
                  {allowed && block && !mayForce && <span style={{ fontSize: 12, color: C.sub }}>Only an administrator can release a patient with an open bill.</span>}
                </div>
              )}
            </Card>
          );
        })}
      </Stack>
      {clearing && (
        <FormDialog key={department} title={blocked ? `Clear ${name} with open items?` : `Clear ${name}`} columns={1} width={480} busy={busy} onClose={() => setDepartment(null)} submitLabel={blocked ? 'Clear Anyway' : 'Clear'} submitTone={blocked ? 'danger' : 'save'}
          note={blocked && <Note tone="orange">{clearing.pending.join('. ')}.</Note>} onSubmit={body => run('post', `${base}/clearances/${department}`, { ...body, override: blocked }, `${name} cleared`)}
          fields={[{ name: 'remarks', label: blocked ? 'Why is this acceptable?' : 'Remarks', type: 'textarea', required: blocked, rows: 3 }]} />
      )}
    </>
  );
}

// ─── Details for a transfer or a death ───────────────────────────────────────

function Details({ c, stay, type, running, base, run, busy, mayEdit, step }) {
  const died = type === 'EXPIRED', done = step('DETAILS')?.done;
  const [editing, setEditing] = useState(!done);
  const facts = died ? [['Time of death', fmtDateTime(c.deathAt)], ['Cause of death', c.causeOfDeath], ['Death certificate', c.deathCertificateNumber], ['Body handed to', c.bodyHandedTo], ['Relation', c.bodyHandedRelation], ['Medico-legal case', c.medicoLegal ? 'Yes, police informed' : 'No']] : [['Receiving hospital', c.referredTo], ['Transport', words(c.transportMode)]];
  if (!running || !mayEdit || !editing) return (
    <Card title={died ? 'Death details' : 'Receiving hospital'} action={running && mayEdit && done && <Button small onClick={() => setEditing(true)}>Change</Button>}>{done ? <Facts items={facts} /> : <Empty>Not recorded yet.</Empty>}</Card>
  );
  return (
    <Card title={died ? 'Death details' : 'Receiving hospital'} sub={died ? 'Needed for the certificate and for handing over the body.' : 'Who takes over the treatment, and how the patient travels.'}>
      <Form draftKey="details" keep columns={3} busy={busy} submitTone="primary" submitLabel="Save Details" initial={{ ...c, transportMode: c.transportMode || (died ? '' : 'AMBULANCE') }} onSubmit={async body => { const saved = await run('put', `${base}/details`, body, 'Details saved'); if (saved) setEditing(false); return saved; }}
        fields={died ? [
          { name: 'deathAt', label: 'Time of death', type: 'datetime', required: true, min: String(stay.admissionDate).slice(0, 16), max: () => isoMinute() }, { name: 'deathCertificateNumber', label: 'Death certificate number', required: true, maxLength: 50 }, { name: 'medicoLegal', label: 'Medico-legal case (police informed)', type: 'checkbox' },
          { name: 'causeOfDeath', label: 'Cause of death', type: 'textarea', required: true, rows: 2 }, { name: 'bodyHandedTo', label: 'Body handed to', required: true, maxLength: 100 }, { name: 'bodyHandedRelation', label: 'Relation', maxLength: 50, suggestions: ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Police'] },
        ] : [
          { name: 'referredTo', label: 'Receiving hospital', required: true, span: 2, maxLength: 200 }, { name: 'transportMode', label: 'Transport', type: 'select', required: true, options: [{ value: 'AMBULANCE', label: 'Ambulance' }, { value: 'ICU_AMBULANCE', label: 'ICU ambulance' }, { value: 'AIR_AMBULANCE', label: 'Air ambulance' }, { value: 'OWN_VEHICLE', label: 'Own vehicle' }] },
        ]} />
    </Card>
  );
}

// ─── Counselling ─────────────────────────────────────────────────────────────

const TALK = [['medicinesExplained', 'Medicines: what for, how much, how long'], ['dietExplained', 'Diet and activity at home'], ['followUpExplained', 'Follow-up date and doctor'], ['warningSignsExplained', 'Warning signs, and whom to call'], ['documentsHandedOver', 'Summary, reports and prescriptions handed over']];

function Counselling({ d, c, type, running, base, run, busy, mayCounsel }) {
  const done = !!c.counselledAt, against = type === 'AGAINST_MEDICAL_ADVICE', s = d.summary;
  const [again, setAgain] = useState(false);
  return (
    <Stack columns="minmax(0,1.2fr) minmax(0,1fr)">
      {done && !again ? (
        <Card title="Explained to the patient" sub={`${c.counselledBy}, ${fmtDateTime(c.counselledAt)}`} action={running && !c.gatePassAt && mayCounsel && <Button small onClick={() => setAgain(true)}>Repeat</Button>}>
          <Facts items={[['Spoken with', c.counselledPerson], ['Relation', c.counselledRelation], ['Topics', TALK.filter(([key]) => c[key]).map(([, label]) => label).join('\n'), true], against && ['Form signed', c.lamaFormSigned ? `Yes, witness ${c.lamaWitness ?? ''}` : 'No'], ['Remarks', c.counsellingRemarks, true]]} />
        </Card>
      ) : running && mayCounsel ? (
        <Card title="Explain to the patient or family" sub="Tick each point once it has been explained.">
          <Form draftKey="counselling" keep columns={2} busy={busy} submitTone="primary" submitLabel="Save Counselling" initial={again ? c : { counselledPerson: '', counselledRelation: 'Self' }} onSubmit={async body => { const saved = await run('post', `${base}/counselling`, body, 'Counselling saved'); if (saved) setAgain(false); return saved; }}
            fields={[
              ...TALK.map(([name, label]) => ({ name, label, type: 'checkbox', required: true, span: 'all' })),
              { name: 'counselledPerson', label: 'Spoken with', required: true, maxLength: 100, placeholder: 'Name' }, { name: 'counselledRelation', label: 'Relation', maxLength: 50, suggestions: ['Self', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister'] },
              against && { name: 'lamaFormSigned', label: 'The form “leaving against medical advice” is signed', type: 'checkbox', required: true }, against && { name: 'lamaWitness', label: 'Witness', required: true, maxLength: 100 },
              { name: 'counsellingRemarks', label: 'Remarks', span: 'all' },
            ].filter(Boolean)} />
        </Card>
      ) : <Card title="Counselling"><Empty>{running ? 'Not done yet.' : 'Not recorded.'}</Empty></Card>}
      <Card title="What the summary says" sub={c.summaryApprovedAt ? undefined : 'Not approved yet'}>{s ? <Facts columns={1} items={[['Medicines', s.medicationsOnDischarge], ['Diet', s.dietaryAdvice], ['Activity', s.activityRestrictions], ['Follow-up', [s.followUpInstructions, s.followUpDate && `On ${fmtDate(s.followUpDate)}`].filter(Boolean).join('\n')], ['Come back at once if there is', s.returnToHospitalWarnings]]} /> : <Empty>No summary yet.</Empty>}</Card>
    </Stack>
  );
}

// ─── Gate pass, exit and bed ─────────────────────────────────────────────────

function Leave({ d, c, stay, type, running, base, run, busy, go, mayRelease, mayCounsel }) {
  const [leaving, setLeaving] = useState(false);
  const before = d.steps.filter(s => ['SUMMARY', 'DETAILS', 'CLEARANCE', 'COUNSELLING'].includes(s.key) && !s.done);
  const gone = type === 'ABSCONDED', died = type === 'EXPIRED', bed = c.releasedBed;
  const heading = { fontSize: 13, color: C.text, margin: '0 0 12px', lineHeight: 1.6 };
  return (
    <Stack>
      {!gone && (
        <Card title="1. Gate pass" action={c.gatePassAt && <Button small icon={Printer} onClick={() => printGatePass(c)}>Print Gate Pass</Button>}>
          {c.gatePassAt ? <Facts columns={4} items={[['Number', c.gatePassNumber], [died ? 'Accompanied by' : 'Leaves with', c.escortName], ['Issued by', c.gatePassBy], ['Issued', fmtDateTime(c.gatePassAt)]]} /> : !running ? <Empty>No gate pass was issued.</Empty> : before.length > 0 ? (
            <Note tone="orange" icon={AlertTriangle} style={{ margin: 0 }}>First finish: {before.map((s, i) => <span key={s.key}>{i > 0 && ', '}<Button tone="link" onClick={() => go(STEP_SECTION[s.key])}>{s.label}</Button></span>)}.</Note>
          ) : mayRelease ? (
            <Form draftKey="gatePass" keep columns={3} busy={busy} submitTone="primary" submitLabel="Issue Gate Pass" initial={{ escortName: died ? c.bodyHandedTo : c.counselledRelation && c.counselledRelation !== 'Self' ? c.counselledPerson : '' }} onSubmit={body => run('post', `${base}/gate-pass`, body, 'Gate pass issued')} fields={[{ name: 'escortName', label: died ? 'Accompanied by' : 'Who takes the patient home?', required: true, maxLength: 100, hint: died ? undefined : 'Write “Alone” if nobody comes along' }]} />
          ) : <Empty>The ward or the front desk issues the gate pass.</Empty>}
        </Card>
      )}
      <Card title={gone ? 'Close the stay' : '2. Exit'} icon={gone ? UserX : undefined}>
        {c.exitedAt ? <Facts columns={4} items={[[gone ? 'Recorded' : 'Left', fmtDateTime(c.exitedAt)], ['Recorded by', c.exitedBy], ['In hospital for', span(stay.admissionDate, c.exitedAt)], ['From order to exit', span(c.orderedAt, c.exitedAt)]]} /> : !running ? <Empty>The patient stayed.</Empty> : !gone && !c.gatePassAt ? <Empty>After the gate pass.</Empty> : !mayRelease ? <Empty>The ward or the front desk records this.</Empty> : (
          <>
            <p style={heading}>{gone ? 'The patient is gone without telling anyone. This closes the admission. The bill stays open in Billing.' : `This closes the admission, frees bed ${stay.bed?.bedNumber ?? ''}, sends the file to medical records${goesHome(type) ? ' and plans the follow-up call' : ''}.`}</p>
            <Button tone="primary" icon={DoorOpen} busy={busy} onClick={() => setLeaving(true)}>{gone ? 'Record as Absconded' : died ? 'Body Has Left' : 'Patient Has Left'}</Button>
          </>
        )}
      </Card>
      <Card title={gone ? 'Bed' : '3. Bed'} icon={gone ? BedDouble : undefined}>
        {!c.exitedAt ? <Empty>The bed goes to housekeeping when the patient has left.</Empty> : !bed ? <Empty>No bed was in use.</Empty> : c.bedCleanedAt ? <Facts columns={4} items={[['Bed', bed.bedNumber], ['Cleaned', fmtDateTime(c.bedCleanedAt)], ['Recorded by', c.bedCleanedBy], ['Empty for', span(c.exitedAt, c.bedCleanedAt)]]} /> : (
          <>
            <p style={heading}>Bed {bed.bedNumber} has been waiting for cleaning for {span(c.exitedAt)}. Nobody can be admitted to it until it is clean.</p>
            {mayCounsel && <Button tone="save" icon={BedDouble} busy={busy} onClick={() => run('post', `${base}/bed-cleaned`, {}, `Bed ${bed.bedNumber} is ready for the next patient`)}>Bed Is Clean</Button>}
          </>
        )}
      </Card>
      {leaving && <FormDialog title={gone ? 'Close this stay?' : 'Has the patient left?'} sub="This cannot be undone." columns={1} width={420} busy={busy} onClose={() => setLeaving(false)} submitLabel={gone ? 'Close the Stay' : 'Yes, Record the Exit'} submitTone="primary" onSubmit={() => run('post', `${base}/exit`, {}, gone ? 'Stay closed' : 'The patient has left. The bed is sent for cleaning.')} fields={[]} />}
    </Stack>
  );
}
