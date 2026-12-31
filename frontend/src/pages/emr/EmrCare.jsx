import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircleReply } from 'lucide-react';
import { C } from '../../components/module/theme';
import { Badge, Button, Card, Empty, Facts, Fold, MiniTable, Note, Stack, Two } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { useSave } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtDateTime, fmtShort, fmtTime, plural, span, words } from '../../components/module/format';
import { COMPONENT, REACTION } from '../bloodbank/bloodData';
import { CONDITION, MODES, OUTCOME } from '../emergency/erData';
import { Level } from '../emergency/levels';
import { FROM, PRIORITY, REFERRAL, currentMedicines, howTo, isOverdue, isWaiting, medicineText, summaryText, vitalsText } from './emrData';

const same = (a, b) => a && b && a.slice(0, 10) === b.slice(0, 10);

// ─── OPD visits ──────────────────────────────────────────────────────────────

export function Visits({ d }) {
  const written = new Set(d.consultations.map(c => c.appointment?.id));
  const open = d.appointments.filter(a => !written.has(a.id));
  if (!d.consultations.length && !open.length) return <Card title="OPD Visits"><Empty>No OPD visit yet.</Empty></Card>;
  return (
    <Stack gap={10}>
      {open.length > 0 && (
        <Card title="Visits without a doctor's note">
          <MiniTable rows={open} columns={[{ label: 'Date', nowrap: true, render: a => <Two top={`${fmtDate(a.appointmentDate)}, ${fmtTime(`${a.appointmentDate}T${a.appointmentTime}`)}`} bottom={a.appointmentNumber} /> }, { label: 'Doctor', render: a => <Two top={doctorName(a.doctor)} bottom={a.department?.name} /> }, { label: 'For', render: a => a.reasonForVisit || '—' }, { label: 'Status', render: a => <Badge tone={a.status === 'COMPLETED' ? 'green' : 'orange'}>{{ CHECKED_IN: 'Waiting', IN_PROGRESS: 'With the doctor', COMPLETED: 'Done' }[a.status] ?? words(a.status)}</Badge> }]} />
        </Card>
      )}
      {d.consultations.map((c, i) => {
        const medicines = d.medications.filter(m => m.source === 'OPD' && m.date === c.consultedAt), signs = d.vitals.filter(v => v.source === 'OPD' && same(v.at, c.consultedAt)).pop();
        return (
          <Fold key={c.id} first={i === 0} title={c.diagnosisDescription || c.assessment || 'OPD consultation'} sub={[doctorName(c.doctor), c.doctor?.department?.name, fmtDateTime(c.consultedAt)].filter(Boolean).join(' · ')} badges={c.icd10Code && <Badge>{c.icd10Code}</Badge>}>
            <Facts items={[['Complaints', c.subjective, true], ['Findings', c.objective, true], ['Vital signs', signs && vitalsText(signs), true], ['Assessment', c.assessment !== c.diagnosisDescription && c.assessment, true], ['Plan', c.treatmentPlan || c.plan, true],
              ['Medicines', medicines.length > 0 && medicines.flatMap(medicineText).join('\n'), true], ['Advice', c.advice, true], ['Earlier illnesses', c.pastMedicalHistory], ['Earlier operations', c.surgicalHistory], ['Family history', c.familyHistory], ['Come back on', c.followUpDate && fmtDate(c.followUpDate)], ['Result of the visit', c.outcome && words(c.outcome)]]} />
          </Fold>
        );
      })}
    </Stack>
  );
}

// ─── Admissions ──────────────────────────────────────────────────────────────

export function Admissions({ d, go, hasPermission }) {
  const navigate = useNavigate();
  if (!d.admissions.length) return <Card title="Admissions"><Empty>Never admitted.</Empty></Card>;
  return (
    <Stack gap={10}>
      {[...d.admissions].sort((a, b) => b.admissionDate.localeCompare(a.admissionDate)).map((a, i) => {
        const icu = d.icuStays.filter(s => s.admission?.id === a.id), surgeries = d.surgeries.filter(s => s.admission?.id === a.id), here = !a.dischargeDate;
        const rounds = d.timeline.filter(e => e.type === 'ROUND' && e.at >= a.admissionDate && (here || e.at <= a.dischargeDate));
        return (
          <Fold key={a.id} first={i === 0} title={a.finalDiagnosis || a.admissionReason || a.admissionNumber} sub={`${a.department?.name ?? ''} · ${fmtDate(a.admissionDate)} to ${here ? 'now' : fmtDate(a.dischargeDate)} (${span(a.admissionDate, a.dischargeDate ?? new Date())})`}
            badges={<>{icu.length > 0 && <Badge tone="red">ICU</Badge>}{surgeries.length > 0 && <Badge tone="orange">Surgery</Badge>}<Badge tone={here ? 'purple' : a.dischargeType === 'EXPIRED' ? 'gray' : 'green'}>{here ? 'In hospital' : a.dischargeType === 'EXPIRED' ? 'Died' : 'Discharged'}</Badge></>}>
            <Facts columns={3} items={[['Reason', a.finalDiagnosis && a.admissionReason, true], ['Admission', a.admissionNumber], ['Doctor', doctorName(a.doctor)], ['Ward and bed', a.ward?.wardName && <>{a.ward.wardName}{a.bed && <>, <span style={{ whiteSpace: 'nowrap' }}>{a.bed.bedNumber}</span></>}</>], ['Admitted', fmtDateTime(a.admissionDate)], ['Discharged', a.dischargeDate && fmtDateTime(a.dischargeDate)], ['Type', a.admissionType && words(a.admissionType)], ['Payer', a.payer], ['How the patient left', a.dischargeType && a.dischargeType !== 'REGULAR' && words(a.dischargeType)]]} />
            {icu.length > 0 && <Part title="Intensive care"><MiniTable rows={icu} columns={[{ label: 'From', nowrap: true, render: s => fmtShort(s.admittedAt) }, { label: 'To', nowrap: true, render: s => (s.dischargedAt ? fmtShort(s.dischargedAt) : 'now') }, { label: 'Reason', render: s => s.reason }, { label: 'Intensivist', render: s => doctorName(s.intensivist) }, hasPermission('ICU_VIEW') && { label: '', align: 'right', render: s => <Button small tone="soft" onClick={() => navigate(`/icu?id=${s.id}`)}>ICU chart</Button> }].filter(Boolean)} /></Part>}
            {surgeries.length > 0 && <Part title="Operations"><MiniTable rows={surgeries} columns={[{ label: 'Date', nowrap: true, render: s => fmtShort(s.startTime) }, { label: 'Operation', render: s => s.procedureName }, { label: 'Surgeon', render: s => s.primarySurgeon }, { label: '', align: 'right', render: () => <Button small tone="soft" onClick={() => go('surgeries')}>Details</Button> }]} /></Part>}
            {rounds.length > 0 && <Part title="Ward rounds"><MiniTable rows={rounds} columns={[{ label: 'Time', nowrap: true, render: e => fmtShort(e.at) }, { label: 'Assessment and plan', render: e => e.details }, { label: 'Doctor', nowrap: true, render: e => e.by }]} /></Part>}
            {!here && d.dischargeSummaries.some(s => s.admission?.id === a.id) && <div style={{ marginTop: 14 }}><Button small onClick={() => go('summaries')}>Discharge summary</Button></div>}
          </Fold>
        );
      })}
    </Stack>
  );
}

const Part = ({ title, children }) => <div style={{ marginTop: 16 }}><h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 600, color: C.brand }}>{title}</h4>{children}</div>;

// ─── Medicines ───────────────────────────────────────────────────────────────

export function Medicines({ d }) {
  const now = currentMedicines(d), ward = !!d.currentAdmission, earlier = d.medications.filter(m => !now.includes(m));
  const lines = m => <div style={{ whiteSpace: 'pre-line' }}>{m.text ? medicineText(m).join('\n') : <Two top={<strong style={{ color: C.ink }}>{m.name}</strong>} bottom={[m.strength, howTo(m)].filter(Boolean).join(', ')} />}</div>;
  return (
    <Stack>
      <Card title={ward ? 'Given in the ward now' : 'To take at home'} sub={ward ? 'From the medication record of the nurses' : now[0] ? `${FROM[now[0].source][2]} on ${fmtDate(now[0].date)} by ${now[0].doctor}` : undefined}>
        {ward ? (
          <MiniTable rows={now} rowKey={(m, i) => i} empty="No medicine has been given in this stay yet." columns={[
            { label: 'Medicine', render: m => <strong style={{ color: C.ink }}>{m.name}</strong> }, { label: 'Dose', render: m => m.strength || '—' }, { label: 'Route', render: m => m.directions || '—' }, { label: 'Since', nowrap: true, render: m => fmtDate(m.date) },
            { label: 'Given', render: m => (m.doses === undefined ? 'Ordered in the pharmacy' : m.doses ? <Two top={plural(m.doses, 'time')} bottom={m.lastGiven && `last ${fmtShort(m.lastGiven)}`} /> : 'Not yet') }, { label: 'Not given', render: m => (m.missed ? <Badge tone="orange">{m.missed} missed or held</Badge> : '—') },
          ]} />
        ) : <MiniTable rows={now} rowKey={(m, i) => i} empty="No prescription on record." columns={[{ label: 'Medicine', render: lines }, { label: 'For', render: m => m.indication || '—' }]} />}
      </Card>
      {earlier.length > 0 && (
        <Card title="Earlier medicines">
          <MiniTable rows={earlier} rowKey={(m, i) => i} columns={[
            { label: 'Date', nowrap: true, render: m => fmtDate(m.date) }, { label: 'Medicine', render: lines }, { label: 'From', render: m => <Two top={FROM[m.source][0]} bottom={m.admissionNumber} /> }, { label: 'Doctor', render: m => m.doctor || '—' },
          ]} />
        </Card>
      )}
    </Stack>
  );
}

// ─── Emergency visits ────────────────────────────────────────────────────────

export function Emergencies({ d, hasPermission }) {
  const navigate = useNavigate();
  if (!d.emergencies.length) return <Card title="Emergency visits"><Empty>Never in the emergency department.</Empty></Card>;
  return (
    <Stack gap={10}>
      {d.emergencies.map((v, i) => {
        const medicines = d.medications.filter(m => m.source === 'EMERGENCY' && m.date === v.decidedAt), end = OUTCOME[v.outcome];
        return (
          <Fold key={v.id} first={i === 0} title={v.diagnosis || v.complaint} sub={[doctorName(v.doctor), fmtDateTime(v.arrivedAt), v.closedAt && `${span(v.arrivedAt, v.closedAt)} in the department`].filter(Boolean).join(' · ')} badges={<><Level level={v.level} />{end ? <Badge tone={end.tone}>{end.label}</Badge> : <Badge tone="blue">Here now</Badge>}</>}>
            <Facts items={[['Came with', v.diagnosis && [v.complaint, v.since && `since ${v.since}`].filter(Boolean).join(', '), true], ['History', v.history, true], ['What was done', v.summary, true], ['Medicines for home', medicines.length > 0 && medicines.flatMap(medicineText).join('\n'), true], ['Advice', v.advice, true],
              ['How the patient came', MODES[v.arrivalMode]], ['Condition when leaving', CONDITION[v.conditionAtEnd]], ['Hospital', v.sentTo], ['Come back on', v.reviewOn && fmtDate(v.reviewOn)], ['Visit', v.visitNumber]]} />
            {hasPermission('EMERGENCY_VIEW') && <div style={{ marginTop: 14 }}><Button small onClick={() => navigate(`/emergency?id=${v.id}`)}>Open the visit</Button></div>}
          </Fold>
        );
      })}
    </Stack>
  );
}

// ─── Transfusions ────────────────────────────────────────────────────────────

export function Transfusions({ d, p, hasPermission }) {
  const navigate = useNavigate(), bad = d.transfusions.filter(m => m.reaction);
  return (
    <Card title="Transfusions" sub={d.transfusions.length ? [`${plural(d.transfusions.length, 'unit')}, ${bad.length ? `${bad.length} with a reaction` : 'without a reaction'}`, p.bloodGroup && `blood group ${p.bloodGroup}`].filter(Boolean).join(', ') : undefined}>
      <MiniTable rows={d.transfusions} empty="This patient got no blood in this hospital." columns={[
        { label: 'Started', nowrap: true, render: m => <Two top={fmtShort(m.startedAt)} bottom={m.startedBy} /> }, { label: 'What', nowrap: true, render: m => <Two top={<strong style={{ color: C.ink }}>{COMPONENT[m.component]}</strong>} bottom={`${m.bloodGroup}, ${m.unitNumber}`} /> },
        { label: 'Reason', render: m => m.reason }, { label: 'Given', align: 'right', nowrap: true, render: m => (m.endedAt ? `${m.volume} mL` : 'Runs now') },
        { label: 'Reaction', render: m => (m.reaction ? <Two top={<Badge tone="red">{REACTION[m.reaction]?.[0] ?? words(m.reaction)}</Badge>} bottom={m.reactionNote} /> : 'None') },
        ...(hasPermission('BLOODBANK_VIEW') ? [{ label: '', align: 'right', render: m => <Button small onClick={() => navigate(`/blood-bank?id=${m.requestId}`)} aria-label={`Open the request of ${m.unitNumber}`}>Request</Button> }] : []),
      ]} />
    </Card>
  );
}

// ─── Surgeries ───────────────────────────────────────────────────────────────

export function Surgeries({ d }) {
  if (!d.surgeries.length) return <Card title="Surgeries"><Empty>No operation on record.</Empty></Card>;
  return (
    <Stack gap={10}>
      {d.surgeries.map((s, i) => (
        <Fold key={s.id} first={i === 0} title={s.procedureName} sub={[s.primarySurgeon, fmtDateTime(s.startTime), s.endTime && span(s.startTime, s.endTime)].filter(Boolean).join(' · ')} badges={s.procedureStatus && <Badge tone={{ COMPLETED: 'green', ABORTED: 'red' }[s.procedureStatus] ?? 'orange'}>{words(s.procedureStatus)}</Badge>}>
          <Facts columns={3} items={[['Diagnosis', s.diagnosisOnTable, true], ['Findings', s.intraOpFindings, true], ['What was done', s.procedureDetails, true], ['Complications', s.complications, true], ['Assistant', s.assistantSurgeon], ['Anesthetist', s.anesthesiologist], ['Approach', s.approach], ['Blood loss', s.bloodLossMl !== null && s.bloodLossMl !== undefined && `${s.bloodLossMl} mL`], ['Drain', s.drainInserted && (s.drainDetails || 'Yes')], ['Sent to the laboratory', s.specimenSent && (s.specimenDetails || 'Yes')], ['Result', s.outcome && words(s.outcome)], ['Condition at the end', s.patientConditionAtEnd && words(s.patientConditionAtEnd)], ['Admission', s.admission?.admissionNumber], ['Remarks', s.remarks, true]]} />
        </Fold>
      ))}
    </Stack>
  );
}

// ─── Specialist opinions ─────────────────────────────────────────────────────

export function Referrals({ d, p, stay, me, user, doctors, reload, tests, mayAdd, mayChange }) {
  const [dialog, setDialog] = useState(null);
  const { busy, save } = useSave();
  const departments = [...new Map(doctors.filter(x => x.department).map(x => [x.department.id, x.department])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const act = async (r, action, body, message) => { const done = await save('post', `/emr/referrals/${r.id}/${action}`, body, message); if (done) await reload(); return done; };
  const doctor = user?.role === 'DOCTOR' && me;
  // Doctors act for their own department; other staff with the permission can enter it for any doctor
  const mine = department => !doctor || !department || me.department?.id === department.id;
  const list = [...d.referrals].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)) || b.requestedAt.localeCompare(a.requestedAt));
  const r = dialog?.referral, team = r ? doctors.filter(x => x.department?.id === r.toDepartment.id) : [];
  const answering = String((doctor && team.some(x => x.id === me.id) ? me.id : r?.toDoctor?.id) ?? '');

  return (
    <Stack side columns={mayAdd ? 'minmax(0,1.5fr) minmax(0,1fr)' : 1}>
      <Stack>
        {list.length === 0 && <Card title="Specialist Opinions"><Empty>No other specialty has been asked yet.</Empty></Card>}
        {list.map(x => (
          <Card key={x.id} title={x.toDepartment?.name} sub={`${x.referralNumber} · asked by ${x.fromDoctor ? doctorName(x.fromDoctor) : x.requestedBy}${x.fromDepartment ? `, ${x.fromDepartment.name}` : ''} · ${fmtDateTime(x.requestedAt)}`}
            action={<span style={{ display: 'flex', gap: 6 }}>{x.priority !== 'ROUTINE' && <Badge tone={PRIORITY[x.priority].tone}>{PRIORITY[x.priority].label}</Badge>}<Badge tone={REFERRAL[x.status].tone}>{REFERRAL[x.status].label}</Badge></span>}>
            {isOverdue(x) && <Note tone="red">Asked {span(x.requestedAt)} ago. {PRIORITY[x.priority].within}</Note>}
            <Facts items={[['Question', x.reason, true], ['Clinical summary', x.clinicalSummary, true], isWaiting(x) && ['Doctor asked', x.toDoctor ? doctorName(x.toDoctor) : 'Any doctor of the department'], x.status === 'ACCEPTED' && ['Accepted by', `${x.acceptedBy}, ${fmtShort(x.acceptedAt)}`], [x.status === 'DECLINED' ? 'Declined because' : 'Withdrawn because', x.declineReason, true]]} />
            {x.status === 'RESPONDED' && (
              <div style={{ marginTop: 14, padding: 14, borderRadius: 10, background: C.quiet, border: `1px solid ${C.line}` }}>
                <div style={{ fontSize: 13, color: C.mut, marginBottom: 10 }}><strong style={{ color: C.brand }}>{x.respondedBy}</strong> answered on {fmtDateTime(x.respondedAt)}, after {span(x.requestedAt, x.respondedAt)}{x.reviewNeeded && <> · <Badge tone="orange">Wants to see the patient again</Badge></>}</div>
                <Facts items={[['Findings', x.findings, true], ['Opinion', x.opinion, true], ['Recommendations', x.recommendations, true]]} />
              </div>
            )}
            {isWaiting(x) && mayChange && (mine(x.toDepartment) || mine(x.fromDepartment)) && (
              <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                {mine(x.toDepartment) && <Button small tone="primary" icon={MessageCircleReply} onClick={() => setDialog({ kind: 'answer', referral: x })}>Give opinion</Button>}
                {mine(x.toDepartment) && x.status === 'REQUESTED' && (x.toDoctor || doctor) && <Button small busy={busy} onClick={() => act(x, 'accept', doctor ? { toDoctorId: me.id } : {}, 'Request accepted')}>Accept</Button>}
                {mine(x.toDepartment) && <Button small onClick={() => setDialog({ kind: 'decline', referral: x })}>Decline</Button>}
                {mine(x.fromDepartment) && <Button small onClick={() => setDialog({ kind: 'cancel', referral: x })}>Withdraw</Button>}
              </div>
            )}
          </Card>
        ))}
      </Stack>
      {mayAdd && (
        <Card title="Ask another specialty">
          <Form draftKey="referral" columns={2} busy={busy} submitTone="primary" submitLabel="Send request" initial={{ priority: 'ROUTINE' }} change={(v, name) => (name === 'toDepartmentId' ? { toDoctorId: '' } : null)}
            onSubmit={async body => { const sent = await save('post', '/emr/referrals', { ...body, patientId: p.id }, 'Request sent. The doctors of the department get a message.'); if (sent) await reload(); return sent; }}
            extra={(values, fill) => !values.clinicalSummary && <div style={{ marginTop: 10 }}><Button small tone="soft" onClick={() => fill({ clinicalSummary: summaryText(d, tests) })}>Fill summary from the record</Button></div>}
            fields={[
              { name: 'toDepartmentId', label: 'Department', type: 'select', required: true, numeric: true, options: departments.map(x => ({ value: x.id, label: x.name })) }, { name: 'toDoctorId', label: 'Doctor', type: 'select', numeric: true, placeholder: 'Any doctor', options: v => doctors.filter(x => String(x.department?.id) === v.toDepartmentId && x.id !== me?.id).map(x => ({ value: x.id, label: doctorName(x) })) },
              { name: 'priority', label: 'How soon', type: 'select', required: true, span: 'all', options: Object.entries(PRIORITY).map(([value, x]) => ({ value, label: `${x.label}: ${x.when}` })) },
              { name: 'reason', label: 'Question for the specialist', type: 'textarea', rows: 3, required: true, maxLength: 1000 }, { name: 'clinicalSummary', label: 'Clinical summary', type: 'textarea', rows: 6, maxLength: 4000 },
            ]} note={!stay && !d.appointments.length ? <Note>The patient has no visit yet, so this request is not tied to a bill.</Note> : null} />
        </Card>
      )}
      {dialog?.kind === 'answer' && (
        <FormDialog title={`Opinion of ${r.toDepartment.name}`} sub={r.reason} width={680} columns={1} busy={busy} submitTone="primary" submitLabel="Send opinion" onClose={() => setDialog(null)} initial={{ toDoctorId: answering }} onSubmit={body => act(r, 'respond', body, 'Opinion sent to the doctor who asked')} fields={[
          { name: 'toDoctorId', label: 'Doctor', type: 'select', required: true, numeric: true, disabled: !!doctor, options: team.map(x => ({ value: x.id, label: doctorName(x) })) }, { name: 'findings', label: 'Findings', type: 'textarea', rows: 3, maxLength: 4000 }, { name: 'opinion', label: 'Opinion', type: 'textarea', rows: 3, required: true, maxLength: 4000 },
          { name: 'recommendations', label: 'Recommendations', type: 'textarea', rows: 4, required: true, maxLength: 4000, placeholder: 'Tests, medicines, procedures' }, { name: 'reviewNeeded', label: 'I want to see the patient again', type: 'checkbox' },
        ]} note={<Note>The consultation is added to the patient's bill.</Note>} />
      )}
      {['decline', 'cancel'].includes(dialog?.kind) && (
        <FormDialog title={dialog.kind === 'decline' ? `Decline the request to ${r.toDepartment.name}` : 'Withdraw the request'} width={460} columns={1} busy={busy} submitTone="danger" submitLabel={dialog.kind === 'decline' ? 'Decline request' : 'Withdraw request'} onClose={() => setDialog(null)} onSubmit={body => act(r, dialog.kind, body, dialog.kind === 'decline' ? 'Declined. The doctor who asked gets a message.' : 'Request withdrawn')}
          fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 255, suggestions: dialog.kind === 'decline' ? ['Another specialty is needed', 'Seen already in another visit', 'Not available today'] : ['No longer needed', 'Asked the wrong department', 'Patient was discharged'] }]} />
      )}
    </Stack>
  );
}
