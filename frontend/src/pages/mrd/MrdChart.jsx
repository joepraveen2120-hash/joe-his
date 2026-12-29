import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, ClipboardCheck, ClipboardList, Files, FileText, FolderInput, FolderSync, History, Plus, Printer, ScanSearch, Tags, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Chip, Empty, Facts, MiniTable, Note, Num, RecordShell, Stack, StepBar, Two, WorkflowCard } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { useRecord } from '../../components/module/hooks';
import { DIAGNOSES, PROCEDURES, fillFromCode } from '../../components/module/codes';
import { daysBetween, daysFromNow, doctorName, fmtDate, fmtDateTime, isoDate, plural, unique } from '../../components/module/format';
import { AUDIT_POINTS, DOCUMENT, KIND, STAGE, auditScore, daysOverdue, dischargeType, isLate, place as placeOf, printCover, printIssue, printMissing } from './mrdData';

export default function MrdChart({ id, place }) {
  const { hasPermission } = useAuth();
  const { data: d, loading, error, reload, busy, run } = useRecord(`/mrd/files/${id}`);
  const f = d?.file, stay = f?.admission;
  const base = `/mrd/files/${id}`, go = place.setSection, section = place.section || 'overview';
  const missing = (d?.documents || []).filter(x => x.status === 'MISSING');
  const out = d?.movements.find(m => !m.returnedAt);
  const mayEdit = hasPermission('MRD_EDIT');
  const open = !!f && !['AUDITED', 'ARCHIVED'].includes(f.status);  // documents and codes can still change
  const common = { d, f, stay, base, run, busy, go, missing, out, mayEdit, open, died: stay?.dischargeType === 'EXPIRED' };

  const steps = f && [
    { key: 'receipt', label: 'Receive the file', done: !!f.receivedAt, detail: f.receivedAt ? `From ${f.handedOverBy}, ${fmtDateTime(f.receivedAt)}` : `Discharged ${fmtDate(stay.dischargeDate)}${isLate(f) ? ', the ward is late' : ''}` },
    { key: 'documents', label: 'Check the documents', done: !!f.receivedAt && !missing.length, detail: missing.length ? `${plural(missing.length, 'document')} missing` : `${plural(d.documents.filter(x => x.status === 'PRESENT').length, 'document')} present` },
    { key: 'coding', label: 'Code the diagnoses', done: !!f.codedAt, detail: f.codedAt ? `By ${f.codedBy}, ${fmtDateTime(f.codedAt)}` : d.codes.length ? `${plural(d.codes.length, 'code')} so far` : 'No code yet' },
    { key: 'audit', label: 'Audit the file', done: !!f.auditedAt, detail: f.auditedAt ? `${f.auditScore}%, by ${f.auditedBy}, ${fmtDateTime(f.auditedAt)}` : 'After coding, when nothing is missing' },
    { key: 'storage', label: 'Archive', done: !!f.archivedAt, detail: f.archivedAt ? `${placeOf(f)}, ${fmtDateTime(f.archivedAt)}` : 'Rack, shelf and box' },
  ];
  const flag = key => steps?.find(s => s.key === key).done || null;

  const sections = [
    { key: 'overview', label: 'Overview', icon: ClipboardList, group: 'File' },
    { key: 'receipt', label: 'Receipt', icon: FolderInput, group: 'File', flag: flag('receipt') },
    { key: 'documents', label: 'Documents', icon: Files, group: 'File', flag: f?.receivedAt ? missing.length || true : null },
    { key: 'coding', label: 'Coding', icon: Tags, group: 'File', flag: flag('coding') },
    { key: 'audit', label: 'Audit', icon: ClipboardCheck, group: 'File', flag: flag('audit') },
    { key: 'storage', label: 'Archive', icon: Archive, group: 'File', flag: flag('storage') },
    { key: 'movement', label: 'Issue & Return', icon: FolderSync, group: 'More', flag: out ? 'out' : null },
    { key: 'summary', label: stay?.dischargeType === 'EXPIRED' ? 'Death Summary' : 'Discharge Summary', icon: FileText, group: 'More' },
    { key: 'activity', label: 'Activity', icon: History, group: 'More' },
  ];

  return (
    <RecordShell backLabel="Back to Medical Records" onBack={place.close} patient={stay?.patient} sections={sections} section={section} onSection={go} loading={loading && !d} error={error} onRetry={reload}
      chips={f && <><Chip mono tone="green">{f.fileNumber}</Chip><Chip>{stay.admissionNumber}</Chip>{stay.dischargeType && stay.dischargeType !== 'REGULAR' && <Chip tone={dischargeType(stay).tone}>{dischargeType(stay).label}</Chip>}{f.medicoLegal && <Chip tone="red">Medico-legal</Chip>}</>}
      right={f && <><div style={{ color: C.ink, fontWeight: 600, fontSize: 13 }}>{doctorName(stay.doctor)}</div><div>{stay.department?.name} · discharged {fmtDate(stay.dischargeDate)}</div></>}
      actions={f && <>{out ? <Badge tone={daysOverdue(out) ? 'red' : 'orange'}>Issued to {out.issuedTo}</Badge> : <Badge tone={STAGE[f.status].tone}>{STAGE[f.status].label}</Badge>}<Button small icon={Printer} onClick={() => printCover(d)}>Cover</Button></>}
      banner={f && <div style={{ background: C.white, borderBottom: `1px solid ${C.line}`, padding: '10px 24px', flexShrink: 0 }}><StepBar steps={steps} /></div>}>
      {d && (
        <>
          {section === 'overview' && <Overview {...common} steps={steps} />}
          {section === 'receipt' && <Receipt {...common} />}
          {section === 'documents' && <Documents {...common} />}
          {section === 'coding' && <Coding {...common} />}
          {section === 'audit' && <Audit {...common} />}
          {section === 'storage' && <Storage {...common} />}
          {section === 'movement' && <Movement {...common} />}
          {section === 'summary' && <Summary s={d.summary} died={common.died} />}
          {section === 'activity' && <Card title="Activity"><Activity entries={d.timeline} /></Card>}
        </>
      )}
    </RecordShell>
  );
}

// ─── Overview ────────────────────────────────────────────────────────────────

function Overview({ d, f, stay, go, missing, out, steps }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const primary = d.codes.find(c => c.kind === 'PRIMARY');
  return (
    <Stack columns="minmax(0,1.15fr) minmax(0,1fr)">
      <Stack>
        <WorkflowCard title="Way of the file" steps={steps.map(s => ({ ...s, go: () => go(s.key) }))} />
        {missing.length > 0 && f.receivedAt && (
          <Card title="Missing documents" action={<Button small icon={Printer} onClick={() => printMissing(d)}>Print Request</Button>}>
            {missing.map(m => <div key={m.id} style={{ display: 'flex', gap: 10, padding: '6px 0', fontSize: 13 }}><strong style={{ flex: 1, color: C.ink, fontWeight: 600 }}>{m.document}</strong><span style={{ color: C.sub }}>{m.responsible}</span></div>)}
          </Card>
        )}
      </Stack>
      <Stack>
        <Card title="Stay" action={hasPermission('EMR_VIEW') && <Button small onClick={() => navigate(`/emr?id=${stay.patient.id}`)}>Clinical Record</Button>}>
          <Facts items={[['Admitted', fmtDateTime(stay.admissionDate)], ['Discharged', fmtDateTime(stay.dischargeDate)], ['Length of stay', plural(Math.max(1, daysBetween(stay.admissionDate, stay.dischargeDate)), 'day')], ['Type', dischargeType(stay).label], ['Payer', stay.payer], ['Reason for admission', stay.admissionReason, true], ['Final diagnosis', stay.finalDiagnosis, true], ['Coded as', primary && `${primary.code} ${primary.description ?? ''}`, true]]} />
        </Card>
        <Card title="Paper file">
          <Facts items={[['Pages', f.pageCount], ['Scanned', f.archivedAt && (f.scanned ? 'Yes' : 'No')], ['Place', out ? `Issued to ${out.issuedTo}` : placeOf(f), true], ['Kept for', plural(f.retentionYears, 'year')], ['Keep until', f.retainUntil && fmtDate(f.retainUntil)]]} />
        </Card>
      </Stack>
    </Stack>
  );
}

// ─── Receipt ─────────────────────────────────────────────────────────────────

function Receipt({ f, stay, base, run, busy, go, mayEdit }) {
  if (f.receivedAt || !mayEdit) return (
    <Card title="Receipt" action={f.receivedAt && <Button small tone="soft" onClick={() => go('documents')}>Check Documents</Button>}>
      {f.receivedAt ? <Facts items={[['Received', fmtDateTime(f.receivedAt)], ['Received by', f.receivedBy], ['Handed over by', f.handedOverBy], ['Pages', f.pageCount], ['Medico-legal case', f.medicoLegal ? 'Yes' : 'No'], ['Reached the department after', plural(daysBetween(stay.dischargeDate, f.receivedAt), 'day')]]} /> : <Empty>The ward has not handed over the file yet.</Empty>}
    </Card>
  );
  return (
    <Card title="Receive the file" sub="Count the pages together with the person who brings the file.">
      {isLate(f) && <Note tone="orange">The patient left {plural(daysBetween(stay.dischargeDate), 'day')} ago. The file should reach the department within 2 days.</Note>}
      <Form draftKey="receipt" columns={3} busy={busy} submitTone="primary" submitIcon={FolderInput} submitLabel="Receive File" initial={{ medicoLegal: f.medicoLegal }}
        onSubmit={async body => { const ok = await run('post', `${base}/receive`, body, 'File received. The documents were compared with the software.'); if (ok) go('documents'); return ok; }}
        fields={[
          { name: 'handedOverBy', label: 'Handed over by', required: true, maxLength: 100, placeholder: 'Nurse or ward clerk' }, { name: 'pageCount', label: 'Number of pages', type: 'number', required: true, min: 1, max: 5000, step: 1, check: v => (Number.isInteger(Number(v)) ? null : 'Enter a whole number') },
          { name: 'medicoLegal', label: 'Medico-legal case (accident, assault, poisoning, burns)', type: 'checkbox', disabled: f.medicoLegal, hint: 'Kept for 10 years instead of 5, and needs the police intimation' },
        ]} />
    </Card>
  );
}

// ─── Documents ───────────────────────────────────────────────────────────────

function Documents({ d, f, base, run, busy, go, missing, mayEdit, open }) {
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const may = mayEdit && open;
  const mark = (item, status, remarks) => run('put', `${base}/documents/${item.id}`, { status, remarks }, `${item.document}: ${DOCUMENT[status].label.toLowerCase()}`);
  const groups = unique(d.documents.map(x => x.category)).sort((a, b) => d.documents.findIndex(x => x.category === a) - d.documents.findIndex(x => x.category === b));
  return (
    <>
      {!f.receivedAt && <Note>The paper file has not arrived yet. This is what the software already has.</Note>}
      {f.receivedAt && open && (missing.length
        ? <Note tone="orange">{missing.length === 1 ? 'One document is' : `${missing.length} documents are`} missing. The file can be coded now, but the audit has to wait until it is complete.</Note>
        : f.status === 'RECEIVED' && <Note tone="green">The file is complete. <Button tone="link" onClick={() => go('coding')} style={{ display: 'inline', fontSize: 13 }}>Go on with coding</Button></Note>)}
      <Card title="Documents in the file" sub="What the software has is ticked off by itself. Look for the rest in the paper file."
        action={<div style={{ display: 'flex', gap: 8 }}>{missing.length > 0 && f.receivedAt && <Button small icon={Printer} onClick={() => printMissing(d)}>Print Request</Button>}{may && <Button small icon={ScanSearch} busy={busy} onClick={() => run('post', `${base}/recheck`, {}, 'Compared with the software again')}>Check Again</Button>}{may && <Button small tone="soft" icon={Plus} onClick={() => setAdding(true)}>Add Document</Button>}</div>}>
        {groups.map(group => (
          <div key={group} style={{ marginBottom: 10 }}>
            <div style={{ color: C.sub, fontSize: 11, fontWeight: 700, padding: '6px 0 2px' }}>{group}</div>
            {d.documents.filter(x => x.category === group).map(x => (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderTop: `1px solid ${C.soft}`, fontSize: 13 }}>
                <span style={{ width: 84, flexShrink: 0 }}><Badge tone={DOCUMENT[x.status].tone}>{DOCUMENT[x.status].label}</Badge></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: C.ink, fontWeight: 600 }}>{x.document}</div>
                  <div style={{ color: C.sub, fontSize: 11, marginTop: 1 }}>{[x.source === 'SYSTEM' ? (x.status === 'PRESENT' ? 'Found in the software' : 'Not found in the software') : x.updatedBy && `Checked by ${x.updatedBy}, ${fmtDateTime(x.updatedAt)}`, x.remarks].filter(Boolean).join(' · ')}</div>
                </div>
                <span style={{ width: 170, flexShrink: 0, color: C.label, fontSize: 12 }}>{x.responsible}</span>
                {may && <div style={{ display: 'flex', gap: 6, flexShrink: 0, width: 150, justifyContent: 'flex-end' }}>{x.status === 'MISSING' && <Button small tone="soft" busy={busy} onClick={() => mark(x, 'PRESENT', 'Seen in the paper file')}>Present</Button>}<Button small onClick={() => setEditing(x)} aria-label={`Change ${x.document}`}>Change</Button></div>}
              </div>
            ))}
          </div>
        ))}
      </Card>
      {editing && (
        <FormDialog title={editing.document} width={460} columns={1} busy={busy} onClose={() => setEditing(null)} submitLabel="Save" initial={editing} onSubmit={body => mark(editing, body.status, body.remarks)} fields={[
          { name: 'status', label: 'Status', type: 'select', required: true, options: Object.entries(DOCUMENT).map(([value, { label }]) => ({ value, label })) },
          { name: 'remarks', label: 'Remarks', maxLength: 255, required: v => v.status === 'NOT_APPLICABLE', suggestions: ['Seen in the paper file', 'Not in the paper file, the doctor was asked', 'Signature is missing', 'Page is missing', 'Report is still pending', 'Not done during this stay'] },
        ]} />
      )}
      {adding && (
        <FormDialog title="Add a document" sub="It is marked as missing until somebody has seen it." width={460} columns={1} busy={busy} onClose={() => setAdding(false)} submitLabel="Add" onSubmit={body => run('post', `${base}/documents`, body, 'Document added to the list')} fields={[
          { name: 'document', label: 'Document', required: true, maxLength: 100, suggestions: ['Blood transfusion record', 'Histology report', 'Dialysis chart', 'Physiotherapy notes', 'Diet chart', 'Referral letter', 'Implant sticker', 'Consent for HIV test', 'Insurance papers'], check: v => (d.documents.some(x => x.document.toLowerCase() === v.trim().toLowerCase()) ? 'This document is already on the list' : null) },
          { name: 'responsible', label: 'To be completed by', maxLength: 100 },
        ]} />
      )}
    </>
  );
}

// ─── Coding ──────────────────────────────────────────────────────────────────

function Coding({ d, f, stay, base, run, busy, go, mayEdit, open, died }) {
  const may = mayEdit && open && !!f.receivedAt;
  const s = d.summary, primary = d.codes.find(c => c.kind === 'PRIMARY'), cause = d.codes.some(c => c.kind === 'CAUSE_OF_DEATH');
  const order = Object.keys(KIND), codes = [...d.codes].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.id - b.id);
  return (
    <Stack columns="minmax(0,1.5fr) minmax(0,1fr)">
      <Stack>
        <Card title="Codes" sub={f.codedAt ? `Coded by ${f.codedBy}, ${fmtDateTime(f.codedAt)}` : 'Diagnoses in ICD-10, procedures in ICD-9-CM'}
          action={may && f.status === 'RECEIVED' && <Button small tone="primary" busy={busy} disabled={!primary || (died && !cause)} onClick={async () => { if (await run('post', `${base}/finish-coding`, {}, 'Coding finished')) go('audit'); }}>Finish Coding</Button>}>
          {may && died && !cause && <Note tone="orange">The patient died. Add the cause of death as well.</Note>}
          <MiniTable rows={codes} empty={f.receivedAt ? 'No code yet. Start with the primary diagnosis.' : 'Coding starts when the file has arrived.'} columns={[
            { label: 'Type', nowrap: true, render: c => <Badge tone={{ PRIMARY: 'blue', CAUSE_OF_DEATH: 'red', PROCEDURE: 'purple' }[c.kind]}>{KIND[c.kind] ?? c.kind}</Badge> }, { label: 'Code', nowrap: true, render: c => <Num>{c.code}</Num> }, { label: 'Description', render: c => c.description || '—' },
            ...(may ? [{ label: '', width: 40, render: c => <button type="button" disabled={busy} aria-label={`Remove ${c.code}`} title="Remove" onClick={() => run('delete', `${base}/codes/${c.id}`, null, `${c.code} removed`)} style={{ background: 'none', border: 'none', color: C.sub, cursor: 'pointer', padding: 4, display: 'flex' }}><Trash2 size={14} /></button> }] : []),
          ]} />
        </Card>
        {may && (
          <Card title="Add a code">
            <Form key={`${d.codes.length}-${!!primary}`} columns="165px 130px minmax(0,1fr)" busy={busy} submitLabel="Add Code" submitIcon={Plus} change={fillFromCode('code', 'description')}
              initial={primary ? { kind: died && !cause ? 'CAUSE_OF_DEATH' : 'SECONDARY' } : { kind: 'PRIMARY', code: s?.icd10Code, description: s?.finalDiagnosis ?? stay.finalDiagnosis }} onSubmit={body => run('post', `${base}/codes`, body, `${body.code.toUpperCase()} added`)}
              fields={[
                { name: 'kind', label: 'Type', type: 'select', required: true, options: Object.entries(KIND).filter(([value]) => (value !== 'PRIMARY' || !primary) && (value !== 'CAUSE_OF_DEATH' || died)).map(([value, label]) => ({ value, label })) },
                { name: 'code', label: 'Code', required: true, maxLength: 20, suggestions: v => (v.kind === 'PROCEDURE' ? PROCEDURES : DIAGNOSES), placeholder: 'Code or words', check: (v, all) => (d.codes.some(c => c.code === v.trim().toUpperCase() && c.kind === all.kind) ? 'This code is already on the list' : null) },
                { name: 'description', label: 'Description', required: true, maxLength: 255 },
              ]} />
          </Card>
        )}
      </Stack>
      <Card title="What the doctor wrote" action={<Button small tone="soft" onClick={() => go('summary')}>Full Summary</Button>}>
        <Facts columns={1} items={[['Final diagnosis', s?.finalDiagnosis ?? stay.finalDiagnosis], ['Code of the doctor', s?.icd10Code], ['Procedures', s?.proceduresPerformed], ['Course in the hospital', s?.hospitalCourse], ['Reason for admission', stay.admissionReason]]} />
      </Card>
    </Stack>
  );
}

// ─── Audit ───────────────────────────────────────────────────────────────────

function Audit({ f, base, run, busy, go, missing, mayEdit }) {
  if (f.auditedAt) return (
    <Card title="Audit" sub={`By ${f.auditedBy}, ${fmtDateTime(f.auditedAt)}`}><Facts items={[['Score', `${f.auditScore}%`], ['Remarks', f.auditRemarks, true]]} /></Card>
  );
  if (f.status !== 'CODED') return <Card title="Audit"><Empty action={f.receivedAt && <Button small tone="soft" onClick={() => go('coding')}>Go to Coding</Button>}>The audit comes after coding.</Empty></Card>;
  if (missing.length) return (
    <Card title="Audit"><Empty action={<Button small tone="soft" onClick={() => go('documents')}>Go to Documents</Button>}>The file is not complete yet: {missing.map(m => m.document).join(', ')}.</Empty></Card>
  );
  if (!mayEdit) return <Card title="Audit"><Empty>The file is ready for the audit.</Empty></Card>;
  const answers = [{ value: 'YES', label: 'Yes' }, { value: 'NO', label: 'No' }, { value: 'NA', label: 'Does not apply' }];
  return (
    <Card title="Audit the file" sub="After the audit, documents and codes can no longer be changed.">
      <Form draftKey="audit" columns={2} busy={busy} submitTone="primary" submitIcon={ClipboardCheck} submitLabel="Finish Audit"
        onSubmit={async (body, values) => {
          const failed = AUDIT_POINTS.filter(([key]) => values[key] === 'NO').map(([, label]) => label);
          const ok = await run('post', `${base}/audit`, { auditScore: auditScore(values), auditRemarks: [failed.length && `Not met: ${failed.join('; ')}`, body.notes].filter(Boolean).join('\n') || 'All points met' }, 'Audit finished');
          if (ok) go('storage');
          return ok;
        }}
        fields={[
          ...AUDIT_POINTS.map(([name, label]) => ({ name, label, type: 'select', required: true, options: answers })),
          { name: 'notes', label: 'Remarks', type: 'textarea', rows: 2, maxLength: 1000, required: v => AUDIT_POINTS.some(([key]) => v[key] === 'NO'), hint: v => (AUDIT_POINTS.some(([key]) => v[key] === 'NO') ? 'Write what was found and who was told' : null) },
        ]}
        extra={values => { const score = auditScore(values); return <div style={{ marginTop: 12, fontSize: 13, color: C.label }}>Score: <strong style={{ color: C.ink, fontSize: 16 }}>{score === null ? '—' : `${score}%`}</strong></div>; }} />
    </Card>
  );
}

// ─── Archive ─────────────────────────────────────────────────────────────────

function Storage({ f, stay, base, run, busy, go, mayEdit, out }) {
  if (f.archivedAt) return (
    <Card title="Archive" sub={`Archived by ${f.archivedBy}, ${fmtDateTime(f.archivedAt)}`} action={<Button small tone="soft" onClick={() => go('movement')}>{out ? 'Return File' : 'Issue File'}</Button>}>
      {out && <Note tone="orange">The file is not in its place. It is issued to {out.issuedTo}.</Note>}
      <Facts columns={3} items={[['Rack', f.rack], ['Shelf', f.shelf], ['Box', f.box], ['Scanned', f.scanned ? 'Yes' : 'No'], ['Kept for', plural(f.retentionYears, 'year')], ['Keep until', fmtDate(f.retainUntil)]]} />
    </Card>
  );
  if (f.status !== 'AUDITED' || !mayEdit) return <Card title="Archive"><Empty>{f.status === 'AUDITED' ? 'The file is ready for the archive.' : 'The file is archived after the audit.'}</Empty></Card>;
  const until = years => { const day = new Date(stay.dischargeDate); day.setFullYear(day.getFullYear() + Number(years)); return fmtDate(isoDate(day)); };
  return (
    <Card title="Archive the file">
      <Form draftKey="storage" columns={4} busy={busy} submitTone="primary" submitIcon={Archive} submitLabel="Archive File" initial={{ retentionYears: f.retentionYears }} onSubmit={body => run('post', `${base}/archive`, body, 'File archived')} fields={[
        { name: 'rack', label: 'Rack', required: true, maxLength: 30, placeholder: 'R1' }, { name: 'shelf', label: 'Shelf', required: true, maxLength: 30, placeholder: '2' }, { name: 'box', label: 'Box', maxLength: 30, placeholder: 'B025' },
        { name: 'retentionYears', label: 'Keep for', type: 'number', unit: 'years', required: true, min: f.medicoLegal ? 10 : 3, max: 99, step: 1, hint: v => (Number(v.retentionYears) > 0 && Number(v.retentionYears) < 100 ? `Until ${until(v.retentionYears)}` : null) },
        { name: 'scanned', label: 'All pages are scanned', type: 'checkbox', span: 'all' },
      ]} />
    </Card>
  );
}

// ─── Issue and return ────────────────────────────────────────────────────────

function Movement({ d, f, base, run, busy, out, mayEdit }) {
  const past = d.movements.filter(m => m.returnedAt), late = daysOverdue(out);
  return (
    <Stack>
      {out ? (
        <Card title={`Issued to ${out.issuedTo}`} sub={late ? undefined : `Due back ${fmtDate(out.dueBack)}`} action={<Button small icon={Printer} onClick={() => printIssue(f, out)}>Issue Slip</Button>}>
          {late > 0 && <Note tone="red">The file is {plural(late, 'day')} overdue. It should have come back on {fmtDate(out.dueBack)}.</Note>}
          <Facts columns={3} items={[['Department', out.department], ['For', out.purpose], ['Issued', fmtDateTime(out.issuedAt)], ['Issued by', out.issuedBy], ['Due back', fmtDate(out.dueBack)]]} />
          {mayEdit && <div style={{ borderTop: `1px solid ${C.soft}`, marginTop: 16, paddingTop: 14 }}><Form columns={3} busy={busy} submitTone="primary" submitLabel="File Is Back" onSubmit={body => run('post', `${base}/return`, body, 'File is back in the archive')} fields={[{ name: 'conditionOnReturn', label: 'Condition of the file', required: true, maxLength: 100, span: 2, suggestions: ['Complete, all pages counted', 'Pages missing', 'Pages damaged'] }]} /></div>}
        </Card>
      ) : f.status !== 'ARCHIVED' ? <Card title="Issue the file"><Empty>A file can be issued once it is archived.</Empty></Card> : mayEdit ? (
        <Card title="Issue the file" sub="For a review, a study, an insurance query or a court.">
          {f.medicoLegal && <Note tone="red">This is a medico-legal case. Issue it only with a written order.</Note>}
          <Form columns={4} busy={busy} submitTone="primary" submitLabel="Issue File" initial={{ dueBack: daysFromNow(7) }} onSubmit={body => run('post', `${base}/issue`, body, 'File issued')} fields={[
            { name: 'issuedTo', label: 'Issued to', required: true, maxLength: 100 }, { name: 'department', label: 'Department', maxLength: 100 },
            { name: 'purpose', label: 'For', required: true, maxLength: 200, suggestions: ['Follow-up visit', 'Readmission', 'Case presentation', 'Clinical audit', 'Research', 'Insurance query', 'Court order', 'Copy for the patient'] }, { name: 'dueBack', label: 'Due back', type: 'date', required: true, min: isoDate() },
          ]} />
        </Card>
      ) : null}
      <Card title="Earlier issues">
        <MiniTable rows={past} empty="The file has not been issued before." columns={[{ label: 'Issued', nowrap: true, render: m => <Two top={fmtDateTime(m.issuedAt)} bottom={`by ${m.issuedBy}`} /> }, { label: 'To', render: m => <Two top={m.issuedTo} bottom={m.department} /> }, { label: 'For', render: m => m.purpose }, { label: 'Returned', nowrap: true, render: m => <Two top={fmtDateTime(m.returnedAt)} bottom={`to ${m.returnedBy}`} /> }, { label: 'Condition', render: m => m.conditionOnReturn || '—' }]} />
      </Card>
    </Stack>
  );
}

const Summary = ({ s, died }) => (
  <Card title={died ? 'Death summary' : 'Discharge summary'}>
    {s ? <Facts items={[['Final diagnosis', s.finalDiagnosis], ['ICD-10 code', s.icd10Code], ['Complaints at admission', s.chiefPresentingComplaints, true], ['Course in the hospital', s.hospitalCourse, true], ['Important findings', s.significantFindings, true], ['Procedures', s.proceduresPerformed, true], ['Medicines at discharge', s.medicationsOnDischarge, true], ['Diet', s.dietaryAdvice], ['Activity', s.activityRestrictions], ['Follow-up', [s.followUpInstructions, s.followUpDate && fmtDate(s.followUpDate)].filter(Boolean).join(', '), true], ['Other notes', s.additionalNotes, true]]} /> : <Empty>No summary was written in the software.</Empty>}
  </Card>
);
