import { useRef, useState } from 'react';
import { ArrowRight, Eye, Images, Pencil, PhoneCall, Play, Printer, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { openDicomViewer } from '../../utils/api';
import { C } from '../../components/module/theme';
import { Activity, Badge, Button, Card, Empty, Facts, MiniTable, Modal, Note, Paper, RecordShell, StepBar, Two } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import { AiDraft } from '../../components/module/Ai';
import { AllergyChip, nameOf, useAllergies } from '../../components/module/care';
import { useLoad, useSave } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtShort, fmtTime, fmtWhen, plural, unique } from '../../components/module/format';
import { printDocument } from '../../components/module/print';
import { ViewOnly } from '../ipd/WardCare';
import { PRIORITY, ROOMS, STEPS, aiQuestion, catalogue, criticalWord, hasReport, isSigned, notTold, place as stepOf, preparation, reportPaper, stateOf } from './scanData';
import { Tags, scanChange, scanFields } from './ScanList';

const FIRST = ['order', 'appointment', 'report'];
const capital = text => (text ? text[0].toUpperCase() + text.slice(1) : '');

/** One scan: what was asked for, when it is made, the report with its signatures, and the other scans of the patient. */
export default function ScanRecord({ id, place, all }) {
  const { user, hasPermission } = useAuth();
  const mayEdit = hasPermission('RADIOLOGY_EDIT'), maySign = mayEdit || user?.role === 'DOCTOR', mayDelete = hasPermission('RADIOLOGY_DELETE');
  const order = useLoad(`/radiology/orders/${id}`), o = order.data, p = o?.patient, step = o ? stepOf(o.status) : 0;
  const others = useLoad(p ? `/radiology/orders/patient/${p.id}` : null), own = useLoad('/radiology/procedures'), doctors = useLoad(mayEdit ? '/doctors/active' : null);
  const { busy, save } = useSave();
  const [ask, setAsk] = useState(null);  // the dialog that is open: verify, told, change, delete
  const me = user?.role === 'DOCTOR' ? `Dr. ${nameOf(user)}` : nameOf(user), close = () => setAsk(null);

  const section = [...FIRST, 'others'].includes(place.section) ? place.section : FIRST[o && (step > 1 ? 2 : step === 1 || mayEdit ? 1 : 0)] ?? 'order', go = place.setSection;
  /** One step further on the server. The answer is the order as it is now. */
  const act = async (what, body, message, next) => {
    const done = await save('post', `/radiology/orders/${id}/${what}`, body, message);
    if (done) { order.setData(done); close(); if (next) go(next); }
    return done;
  };
  const handOver = async () => { const done = await act('deliver', {}, 'The report is handed over'); if (done) printDocument(reportPaper(done)); };
  const main = o && {
    ORDERED: mayEdit && section !== 'appointment' && <Button tone="primary" onClick={() => go('appointment')}>Plan the scan <ArrowRight size={17} /></Button>,
    SCHEDULED: mayEdit && <Button tone="primary" icon={Play} busy={busy} onClick={() => act('start-scan', {}, 'The scan has started', 'report')}>Start the scan</Button>,
    IN_PROGRESS: mayEdit && section !== 'report' && <Button tone="primary" onClick={() => go('report')}>Write the report <ArrowRight size={17} /></Button>,
    REPORTED: maySign && <Button tone="primary" onClick={() => setAsk('verify')}>Verify the report</Button>,
    VERIFIED: maySign && <Button tone="primary" busy={busy} onClick={() => act('approve', { approvedBy: me }, 'The report is approved')}>Approve the report</Button>,
    APPROVED: maySign && <Button tone="primary" icon={Printer} busy={busy} onClick={handOver}>Hand over and print</Button>,
    DELIVERED: <Button icon={Printer} onClick={() => printDocument(reportPaper(o))}>Print report</Button>,
  }[o.status];

  const allergies = useAllergies(p?.id), rest = (others.data || []).filter(x => x.id !== id);
  const shared = { o, id, me, mayEdit, maySign, busy, save, order, setAsk };
  return (
    <RecordShell backLabel="All scans" onBack={place.close} patient={p} about={o?.orderNumber} loading={!o && order.loading} error={!o && order.error} onRetry={order.reload} section={section} onSection={go}
      chips={o && <><Tags o={o} /><AllergyChip list={allergies} /></>}
      facts={o ? [['Scan', o.procedure], ['Appointment', o.scheduledAt && [fmtShort(o.scheduledAt), o.room].filter(Boolean).join(', ')], ['Asked for by', o.referringDoctor && doctorName(o.referringDoctor)], ['Radiologist', o.radiologist && doctorName(o.radiologist)]] : []}
      actions={o && <>{o.studyInstanceUid && <Button icon={Images} onClick={() => openDicomViewer(o.studyInstanceUid)}>View images</Button>}{main}</>}
      banner={o && <StepBar steps={STEPS.map((s, i) => ({ key: s.key, label: s.step, done: i <= step }))} />}
      sections={[
        { key: 'order', label: 'Order Details' }, { key: 'appointment', label: 'Scheduling', flag: o && step > 0 ? true : 'Open' },
        { key: 'report', label: 'Radiologist Report', flag: o && (hasReport(o) ? true : step === 2 && 'Open') }, { key: 'others', label: 'Other Scans', count: rest.length },
      ]}>
      {o && (
        <div className="gaps">
          {o.criticalFinding && <Critical {...{ o, maySign }} onTell={() => setAsk('told')} />}
          {!mayEdit && !(maySign && step > 2) && <ViewOnly />}
          {section === 'order' && <Order {...shared} mayDelete={mayDelete} />}
          {section === 'appointment' && <Appointment key={o.status} {...shared} {...{ act, all, allergies }} doctors={doctors.data} procedure={own.data?.find(x => x.procedureName === o.procedure)} />}
          {section === 'report' && <Report key={o.status} {...shared} act={act} rest={rest} onOpen={place.open} go={go} />}
          {section === 'others' && <Others rest={rest} loading={others.loading} onOpen={place.open} />}
        </div>
      )}
      {ask === 'change' && <Change {...shared} list={catalogue(own.data)} doctors={doctors.data} onClose={close} />}
      {ask === 'verify' && (
        <FormDialog title="Verify the report" sub="Findings and impression are right. After this the report cannot be changed any more." width={520} columns={1} busy={busy} onClose={close} submitTone="primary" submitLabel="Verify" initial={{ verifiedBy: me }}
          onSubmit={body => act('verify', body, 'The report is verified')} fields={[{ name: 'verifiedBy', label: 'Verified by', required: true, maxLength: 100 }, { name: 'verificationNotes', label: 'Notes', type: 'textarea', rows: 3, maxLength: 500 }]} />
      )}
      {ask === 'told' && (
        <FormDialog title="Tell the doctor now" sub={`${o.criticalFinding}: call first, then write down who was told.`} width={520} columns={1} busy={busy} onClose={close} submitTone="primary" submitLabel="Record the call" initial={{ toldTo: o.referringDoctor && doctorName(o.referringDoctor), toldBy: me }}
          note={o.referringDoctor?.mobile && <Note icon={PhoneCall} style={{ marginBottom: 16 }}><strong>{doctorName(o.referringDoctor)}</strong>, who asked for the scan: {o.referringDoctor.mobile}</Note>}
          onSubmit={body => act('critical-told', body, 'The call is recorded')} fields={[{ name: 'toldTo', label: 'Who was told', required: true, maxLength: 100 }, { name: 'toldBy', label: 'Told by', required: true, maxLength: 100 }]} />
      )}
      {ask === 'delete' && (
        <Modal title="Delete this order?" sub={`${o.procedure}, ${o.orderNumber}`} width={460} onClose={close}
          footer={<><Button onClick={close}>Keep it</Button><Button tone="danger" busy={busy} onClick={async () => { if (await save('delete', `/radiology/orders/${id}`, null, 'The order is deleted')) place.close(); }}>Delete the order</Button></>}>
          <p style={{ margin: 0 }}>Do this only for an order that was entered by mistake. It disappears for good.</p>
        </Modal>
      )}
    </RecordShell>
  );
}

const Critical = ({ o, maySign, onTell }) => (!notTold(o)
  ? <Note tone="green" icon={PhoneCall} style={{ margin: 0 }}><strong>{o.criticalFinding}:</strong> {o.criticalToldTo} was told {fmtWhen(o.criticalToldAt)}{o.criticalToldBy && ` by ${o.criticalToldBy}`}.</Note>
  : <Note tone="red" style={{ margin: 0 }}><div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' }}><span style={{ flex: 1, minWidth: 220 }}><strong>Critical finding: {o.criticalFinding}.</strong> No doctor was told yet.</span>{maySign && <Button small icon={PhoneCall} onClick={onTell}>Record the call</Button>}</div></Note>);

// ─── Order ───────────────────────────────────────────────────────────────────

function Order({ o, mayEdit, mayDelete, setAsk }) {
  const early = stepOf(o.status) < 2, course = [
    { action: 'Ordered', performedBy: o.referringDoctor ? doctorName(o.referringDoctor) : o.createdBy, performedAt: o.createdDate },
    o.imagesArrivedAt && { action: 'Images arrived', details: o.imageCount && plural(o.imageCount, 'image'), performedAt: o.imagesArrivedAt },
    o.verifiedAt && { action: 'Report verified', details: o.verificationNotes, performedBy: o.verifiedBy, performedAt: o.verifiedAt },
    o.criticalToldAt && { action: `${o.criticalToldTo} was told about the critical finding`, performedBy: o.criticalToldBy, performedAt: o.criticalToldAt },
    o.approvedAt && { action: 'Report approved', performedBy: o.approvedBy, performedAt: o.approvedAt },
  ].filter(Boolean).sort((a, b) => String(b.performedAt).localeCompare(String(a.performedAt)));
  return (
    <div className="two">
      <Card title="What was ordered" action={early && (mayEdit || mayDelete) && <span style={{ display: 'flex', gap: 8 }}>{mayEdit && <Button small icon={Pencil} onClick={() => setAsk('change')}>Change</Button>}{mayDelete && <Button small tone="danger" icon={Trash2} onClick={() => setAsk('delete')}>Delete</Button>}</span>}>
        <Facts items={[['Scan', o.procedure], ['Kind', o.modality], ['Priority', PRIORITY[o.priority]?.[0] ?? o.priority], ['Ordered', o.createdDate && fmtWhen(o.createdDate)], ['Asked for by', o.referringDoctor && [doctorName(o.referringDoctor), o.referringDoctor.specialization].filter(Boolean).join(', ')], ['Phone', o.referringDoctor?.mobile], ['Clinical question', o.clinicalHistory, true]]} />
      </Card>
      <Card title="Course"><Activity entries={course} /></Card>
    </div>
  );
}

function Change({ o, id, busy, save, order, list, doctors, onClose }) {
  const change = async body => {
    const done = await save('put', `/radiology/orders/${id}`, { ...body, clinicalHistory: body.clinicalHistory ?? '' }, 'Order changed');
    if (done) order.setData(done);
    return done;
  };
  return <FormDialog title="Change the order" sub={o.orderNumber} width={820} columns={3} busy={busy} onClose={onClose} submitLabel="Save changes" initial={{ ...o, referringDoctorId: o.referringDoctor?.id }} change={scanChange(list)} onSubmit={change} fields={scanFields(list, doctors)} />;
}

// ─── Appointment ─────────────────────────────────────────────────────────────

function Appointment({ o, id, mayEdit, act, busy, all, doctors, procedure, allergies }) {
  const open = mayEdit && stepOf(o.status) < 2, first = o.status === 'ORDERED';
  /** What else is planned for this room on this day */
  const taken = v => (v.room && v.scheduledAt ? (all || []).filter(x => x.id !== id && x.room === v.room && x.scheduledAt?.slice(0, 10) === v.scheduledAt.slice(0, 10) && stepOf(x.status) < 3).map(x => x.scheduledAt).sort() : []);
  const hints = [procedure?.preparationRequired, procedure?.contrastRequired && 'Contrast medium is given'].filter(Boolean);
  return (
    <div className="two">
      <Card title={open ? (first ? 'When and where' : 'Change the appointment') : 'Appointment'}>
        {open ? (
          <Form draftKey="scan-appointment" columns={2} busy={busy} submitTone={first ? 'primary' : 'plain'} submitLabel={first ? 'Confirm appointment' : 'Save changes'} initial={{ ...o, radiologistId: o.radiologist?.id }} keep
            onSubmit={body => act('schedule', body, first ? 'The scan is planned' : 'Appointment changed')}
            fields={[
              { name: 'scheduledAt', label: 'Date and time', type: 'datetime', required: true },
              { name: 'room', label: 'Room', maxLength: 50, suggestions: unique([...ROOMS, ...(all || []).map(x => x.room)]), hint: v => { const times = taken(v); return times.length ? `Planned there on this day: ${times.map(fmtTime).join(', ')}` : null; } },
              { name: 'radiologistId', label: 'Radiologist', type: 'combo', numeric: true, placeholder: 'Name of the doctor', options: (doctors || []).map(d => ({ value: d.id, label: doctorName(d), detail: d.specialization, own: /radiolog/i.test(d.specialization || '') })).sort((a, b) => b.own - a.own || a.label.localeCompare(b.label)) },
              { name: 'technician', label: 'Technician', maxLength: 100, suggestions: unique((all || []).map(x => x.technician)) },
            ]} />
        ) : o.scheduledAt ? <Facts items={[['Date and time', `${fmtDate(o.scheduledAt)}, ${fmtTime(o.scheduledAt)}`], ['Room', o.room], ['Radiologist', o.radiologist && doctorName(o.radiologist)], ['Technician', o.technician]]} /> : <Empty>The scan is not planned yet.</Empty>}
      </Card>
      <Card title={`${o.modality}: how to prepare`}>
        {allergies?.length > 0 && <Note tone="orange" icon={ShieldAlert} style={{ marginBottom: 14 }}>Known allergy: <strong>{allergies.join(', ')}</strong>{procedure?.contrastRequired && '. Contrast medium is planned: ask the radiologist first.'}</Note>}
        {hints.length + preparation(o.modality).length ? <ul className="hints">{[...hints, ...preparation(o.modality)].map(text => <li key={text} className={hints.includes(text) ? 'own' : undefined}>{text}</li>)}</ul> : <Empty>Nothing special is known for this kind of scan.</Empty>}
      </Card>
    </div>
  );
}

// ─── Report ──────────────────────────────────────────────────────────────────

function Report({ o, mayEdit, busy, act, rest, onOpen, go, save, order, setAsk }) {
  const written = hasReport(o), signed = isSigned(o), [writing, setWriting] = useState(!written), [look, setLook] = useState(null);
  const send = async ({ critical, criticalFinding, ...body }) => {
    const done = await act('submit-report', { ...body, criticalFinding: critical ? criticalFinding : null }, written ? 'Report changed' : 'Report saved');
    if (done) setWriting(false);
    if (done && notTold(done)) setAsk('told');
    return done;
  };
  if (stepOf(o.status) < 2) return <Card title="Report"><Empty action={mayEdit && o.status === 'ORDERED' && <Button small onClick={() => go('appointment')}>Plan the scan</Button>}>{o.status === 'ORDERED' ? 'The scan is not planned yet.' : 'The scan has not started yet.'}</Empty></Card>;
  const earlier = rest.filter(x => x.impression && hasReport(x)).slice(0, 3);
  return (
    <div className="two">
      {writing && mayEdit ? <Writing {...{ o, busy, written }} onSend={send} onLook={setLook} onCancel={written ? () => setWriting(false) : undefined} /> : written ? (
        <Card title="Report" action={!signed && mayEdit && <Button small icon={Pencil} onClick={() => setWriting(true)}>Change the report</Button>}><Paper doc={reportPaper(o)} /></Card>
      ) : <Card title="Report"><Empty>The report is not written yet.</Empty></Card>}
      <div className="gaps">
        <Pictures {...{ o, busy, save, order, signed, mayEdit }} />
        {signed && <Card title="Signatures"><Facts columns={1} items={[['Verified', [o.verifiedBy, o.verifiedAt && fmtWhen(o.verifiedAt)].filter(Boolean).join(', ')], ['Notes', o.verificationNotes], ['Approved', o.approvedAt && [o.approvedBy, fmtWhen(o.approvedAt)].filter(Boolean).join(', ')]]} /></Card>}
        {o.clinicalHistory && <Card title="Clinical question"><p style={{ margin: 0, whiteSpace: 'pre-line' }}>{o.clinicalHistory}</p>{o.referringDoctor && <p className="second" style={{ margin: '6px 0 0' }}>{doctorName(o.referringDoctor)}</p>}</Card>}
        {earlier.length > 0 && (
          <Card title="Earlier reports">
            {earlier.map((x, i) => (
              <div key={x.id} style={{ borderTop: i ? `1px solid ${C.line}` : 'none', padding: i ? '12px 0 0' : 0, marginTop: i ? 12 : 0 }}>
                <button type="button" className="link" onClick={() => onOpen(x.id, 'report')}>{x.procedure}</button><span className="second">{fmtDate(x.scheduledAt ?? x.createdDate)}</span>
                <p style={{ margin: '4px 0 0' }}>{x.impression}</p>
              </div>
            ))}
          </Card>
        )}
      </div>
      {look && <Modal title="Preview" sub="This is how the report will be printed." width={820} onClose={() => setLook(null)}><Paper doc={reportPaper(o, look)} /></Modal>}
    </div>
  );
}

/** The report form. A critical finding that the text names is ticked by itself; the radiologist has the last word. */
function Writing({ o, busy, written, onSend, onLook, onCancel }) {
  const seen = useRef(criticalWord(o.findings, o.impression));
  const change = (v, name) => {
    if (name !== 'findings' && name !== 'impression') return null;
    const word = criticalWord(v.findings, v.impression), before = seen.current;
    if (word === before) return null;
    seen.current = word;
    return word ? { critical: true, criticalFinding: capital(word) } : v.criticalFinding === capital(before) ? { critical: false, criticalFinding: '' } : null;
  };
  return (
    <Card title={written ? 'Change the report' : 'Write the report'}>
      <Form draftKey="scan-report" columns={1} busy={busy} submitTone="primary" submitLabel="Save the report" initial={{ ...o, critical: !!o.criticalFinding }} keep change={change} onSubmit={onSend} onCancel={onCancel}
        note={(values, fill) => <AiDraft names={[['impression', 'Impression'], ['recommendation', 'Recommendation']]} title="Draft of the impression" question={aiQuestion(o)} values={values} missing={values.findings.trim() ? null : 'Write the findings first'} fill={more => { const next = { ...values, ...more }; fill({ ...more, ...change(next, 'impression') }); }} />}
        extra={values => (values.findings || values.impression) && <div style={{ marginTop: 14 }}><Button small icon={Eye} onClick={() => onLook(values)}>Preview</Button></div>}
        fields={[
          { name: 'findings', label: 'Findings', type: 'textarea', rows: 8, required: true, placeholder: 'What the images show, organ by organ' },
          { name: 'impression', label: 'Impression', type: 'textarea', rows: 4, required: true, placeholder: 'What it means' },
          { name: 'recommendation', label: 'Recommendation', type: 'textarea', rows: 3, maxLength: 500, placeholder: 'Further imaging, check-ups, biopsy' },
          { name: 'critical', label: 'Critical finding: a doctor has to be told at once', type: 'checkbox' },
          { name: 'criticalFinding', label: 'What is critical', required: true, maxLength: 200, show: v => v.critical },
        ]} />
    </Card>
  );
}

/** The images of the scanner. It sends them by itself; without a scanner the study number can be typed. */
function Pictures({ o, busy, save, order, signed, mayEdit }) {
  const [typing, setTyping] = useState(false), have = !!o.studyInstanceUid;
  const store = async body => {
    const done = await save('put', `/radiology/orders/${o.id}`, { studyInstanceUid: body.studyInstanceUid ?? '' }, 'Study number saved');
    if (done) { order.setData(done); setTyping(false); }
    return done;
  };
  return (
    <Card title="Images" sub={have ? [o.imageCount && plural(o.imageCount, 'image'), o.imagesArrivedAt && `arrived ${fmtWhen(o.imagesArrivedAt)}`].filter(Boolean).join(', ') || undefined : signed ? 'None are stored for this scan.' : 'The scanner sends them by itself.'} action={have && <Button small icon={Images} onClick={() => openDicomViewer(o.studyInstanceUid)}>View images</Button>}>
      {typing
        ? <Form columns={1} busy={busy} submitTone="plain" submitLabel="Save" initial={o} onSubmit={store} onCancel={() => setTyping(false)} fields={[{ name: 'studyInstanceUid', label: 'Study number (DICOM)', placeholder: '1.2.840.…', maxLength: 100, required: !have, check: v => (/^[\d.]+$/.test(v) ? null : 'Only digits and points') }]} />
        : <>{have && <p className="second" style={{ margin: 0, overflowWrap: 'anywhere' }}>Study number {o.studyInstanceUid}</p>}{!signed && mayEdit && <button type="button" className="link" style={{ marginTop: have ? 8 : 0 }} onClick={() => setTyping(true)}>{have ? 'Change the study number' : 'Enter a study number'}</button>}</>}
    </Card>
  );
}

// ─── Other scans ─────────────────────────────────────────────────────────────

const Others = ({ rest, loading, onOpen }) => (
  <Card title="Other scans of this patient">
    <MiniTable rows={rest} empty={loading ? 'Loading…' : 'This is the only scan.'} columns={[
      { label: 'Date', nowrap: true, render: x => fmtDate(x.scheduledAt ?? x.createdDate) }, { label: 'Scan', render: x => <Two top={x.procedure} bottom={x.modality} /> }, { label: 'State', nowrap: true, render: x => <Badge tone={stateOf(x.status).tone}>{stateOf(x.status).state}</Badge> },
      { label: 'Impression', render: x => x.impression || '—' },
      { label: '', align: 'right', nowrap: true, render: x => <span style={{ display: 'inline-flex', gap: 6 }}>{x.studyInstanceUid && <Button small square icon={Images} aria-label={`View images: ${x.procedure}`} title="View images" onClick={() => openDicomViewer(x.studyInstanceUid)} />}<Button small onClick={() => onOpen(x.id)}>Open</Button></span> },
    ]} />
  </Card>
);
