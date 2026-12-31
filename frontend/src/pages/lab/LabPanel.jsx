// The chosen order beside the list: its result on the normal range, the way of the sample, and the next step.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, FolderHeart, Gauge, Pencil, PhoneCall, Printer, Sparkles, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Modal, Note, Paper } from '../../components/module/ui';
import { PatientBox, QueuePanel, Trail } from '../../components/module/queue';
import { AiCard, AiLevel, useAi } from '../../components/module/Ai';
import { ResultRow } from '../../components/module/charts';
import { useLoad, useSave } from '../../components/module/hooks';
import { doctorName, fmtWhen, inText } from '../../components/module/format';
import { printDocument } from '../../components/module/print';
import { ChangeOrder, CallForm, CollectForm, DoneForm, RejectForm, ResultForm, VerifyForm, priorityTag } from './LabForms';
import { aiQuestion, hasResult, isProcedure, mustCall, readings, reportPaper, resultLine, stateOf, stepOf, trailOf } from './labData';
import { printLabels } from './labels';

const FORMS = { collect: ['Take the sample', CollectForm], reject: ['Reject the sample', RejectForm], result: ['Enter the result', ResultForm], verify: ['Verify the result', VerifyForm], call: ['Tell the ward now', CallForm], done: ['Procedure', DoneForm] };
const WAITING = {
  collect: 'The sample is not taken yet.', test: 'The sample is taken. The test has not started.', testing: 'The test is running.', verify: 'The laboratory checks the result first.', release: 'A doctor approves the result, then it is released.', done: '',
};

/** spot: ward, bed and reason of a patient in hospital. stopped: a rejected control of something this order measures. form, setForm: which form is open. onSaved(order) takes over the order as it is now; onStale loads it again after a refusal, because somebody else may have been faster. */
export default function LabPanel({ o, spot, stopped, me, doctors, form, setForm, onSaved, onStale, onGone, onBack }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate(), { busy, save } = useSave(), ai = useAi();
  const [ask, setAsk] = useState(null);  // the dialog that is open: change, delete, report
  const earlier = useLoad(`/lab/orders/patient/${o.patient.id}`, null, o.modifiedDate);
  const edit = hasPermission('LAB_EDIT'), doctor = user?.role === 'ADMIN' || user?.role === 'DOCTOR', step = stepOf(o), call = mustCall(o), procedure = isProcedure(o), given = hasResult(o);

  /** Sends one step. Without a name of the step it changes the order itself. */
  const act = async (what, body, message) => {
    const done = await save(what ? 'post' : 'put', `/lab/orders/${o.id}${what ? `/${what}` : ''}`, body, message);
    if (done) { setForm(null); onSaved(done); } else onStale();
    return done;
  };
  const release = async () => { const done = await act('release', {}, 'The result is released'); if (done) printDocument(reportPaper(done)); };
  const label = () => printLabels([o], () => spot?.bed);

  // The next step first, then what else is possible. What a user may not do is left out.
  const next = (text, run, icon) => ({ text, run, icon, next: true }), other = (text, run, icon) => ({ text, run, icon }), open = name => () => setForm(name), set = (status, message) => () => act(null, { status }, message);
  const reject = other('Reject sample', open('reject')), report = other('Show report', () => setAsk('report'));
  const ways = {
    collect: [edit && next('Mark as collected', open('collect')), other('Print label', label, Printer)],
    test: edit ? [o.status === 'RECEIVED' ? next('Start the test', set('TESTING', 'The test has started')) : next('Receive the sample', () => act('receive', { sampleCondition: 'ACCEPTABLE', receivedBy: me }, 'The sample is in the laboratory')), reject, other('Enter the result', open('result'))] : [],
    testing: edit ? [next('Enter the result', open('result')), reject] : [],
    verify: edit ? [next('Verify the result', open('verify')), other('Change the result', open('result')), other('Repeat the test', set('TESTING', 'The test is repeated'))] : [],
    release: [
      o.status === 'VERIFIED' && doctor && next('Validate the result', () => act('validate', { pathologist: me }, 'The result is validated')), o.status === 'VALIDATED' && doctor && next('Approve the result', () => act('approve', { approvedBy: me }, 'The result is approved')),
      o.status === 'APPROVED' && (edit || doctor) && next('Release and print', release, Printer), report,
    ],
    done: [other('Print report', () => printDocument(reportPaper(o)), Printer), report],
  };
  const way = !procedure ? ways[step] : step === 'done' ? [] : [edit && next('Mark as done', open('done'))];
  const chart = hasPermission('EMR_VIEW') && (() => navigate(`/emr?id=${o.patient.id}`));
  const acts = [call && next('Record the call', open('call'), PhoneCall), ...way, call && chart && other('Open chart', chart, FolderHeart)].filter(Boolean);

  const [title, FormOf] = FORMS[form] ?? [], early = step === 'collect' && o.status !== 'REJECTED';
  return (
    <QueuePanel label="Chosen order" title={o.testName} step={`${form} ${o.status}`} onBack={onBack} busy={busy} acts={form ? [] : acts}
      tags={<>{call && <Badge tone="red">Call the ward</Badge>}<Badge tone={stateOf(o)[1] ?? 'gray'}>{stateOf(o)[0]}</Badge>{priorityTag(o) && <Badge tone={priorityTag(o)[1]}>{priorityTag(o)[0]}</Badge>}</>}>
      <PatientBox patient={o.patient} spot={spot} lines={[...new Set([spot?.reason, o.clinicalNotes])]}>
        {chart && !call && <Button square small icon={FolderHeart} title="Open chart" aria-label="Open chart" onClick={chart} />}
        {step === 'test' && <Button square small icon={Printer} title="Print label" aria-label="Print label" onClick={label} />}
        {early && edit && <Button square small icon={Pencil} title="Change the order" aria-label="Change the order" onClick={() => setAsk('change')} />}
        {early && hasPermission('LAB_DELETE') && <Button square small tone="danger" icon={Trash2} title="Delete the order" aria-label="Delete the order" onClick={() => setAsk('delete')} />}
      </PatientBox>

      {FormOf && <section><h3>{form === 'result' && given ? 'Change the result' : title}</h3><FormOf {...{ o, spot, me, busy, act }} onCancel={() => setForm(null)} /></section>}
      {stopped && !procedure && !call && step !== 'collect' && step !== 'done' && (
        <Note tone="orange" icon={Gauge} style={{ margin: 0 }}>
          The control of <strong>{inText(stopped.control.analyte)}</strong> was rejected {fmtWhen(stopped.last.measuredAt)}. Put the analyser right before this result goes out. <button type="button" className="link" onClick={() => navigate(`/lab/quality?id=${stopped.control.id}`)}>Open the control</button>
        </Note>
      )}
      {call && !form && <Note tone="red" icon={PhoneCall} style={{ margin: 0 }}><strong>{o.criticalMessage || 'Critical result'}.</strong> Nobody was told yet.</Note>}
      {!call && o.criticalAcknowledgedAt && !form && <Note tone="green" icon={PhoneCall} style={{ margin: 0 }}><strong>{o.criticalAcknowledgedBy}</strong> was told about the critical result {fmtWhen(o.criticalAcknowledgedAt)}{o.criticalToldBy && ` by ${o.criticalToldBy}`}.</Note>}
      {form !== 'result' && (given ? <Result o={o} earlier={earlier.data} /> : !form && !procedure && (
        <div className="queue-none">
          <strong>{o.status === 'REJECTED' ? 'New sample needed' : 'No result yet'}</strong>{o.status === 'REJECTED' ? `The last one was rejected: ${o.rejectionReason || 'no reason given'}.` : WAITING[step]}{o.status === 'PENDING_PAYMENT' && ' The payment is still open.'}
        </div>
      ))}
      {given && !form && !procedure && (ai.data || ai.busy || ai.error
        ? <AiCard ai={ai} title="Interpretation" busyText="Reading the result…" width={250} onClose={ai.clear} onRetry={() => ai.ask(aiQuestion(o, o))} lead={d => d.interpretation} parts={d => [
          ['Result', d.status && <AiLevel>{d.status}</AiLevel>], ['Out of range', d.abnormalValues], ['What it means', d.clinicalSignificance], ['Possible causes', d.possibleCauses], ['What to do', d.recommendations], ['Further tests', d.followUpTests], ['For the patient', d.patientAdvice],
        ]} />
        : <div><Button small icon={Sparkles} onClick={() => ai.ask(aiQuestion(o, o))}>Interpret with AI</Button></div>)}

      {form !== 'result' && <Trail title={procedure ? 'This order' : 'This sample'} list={trailOf(o)} foot={[o.orderNumber, o.doctor && `asked for by ${doctorName(o.doctor)}`].filter(Boolean).join(', ')} />}
      {!form && !acts.some(a => a.next) && step !== 'done' && <p className="queue-note"><Clock size={16} />{procedure ? 'The laboratory marks it as done.' : edit || step === 'release' ? WAITING[step] : 'The laboratory does the next step.'}</p>}

      {ask === 'change' && <ChangeOrder o={o} doctors={doctors} onClose={() => setAsk(null)} onSaved={onSaved} onStale={onStale} />}
      {ask === 'report' && <Modal title="Laboratory report" sub={o.orderNumber} width={860} onClose={() => setAsk(null)} footer={<><Button onClick={() => setAsk(null)}>Close</Button><Button icon={Printer} onClick={() => printDocument(reportPaper(o))}>Print</Button></>}><Paper doc={reportPaper(o)} /></Modal>}
      {ask === 'delete' && (
        <Modal title="Delete this order?" sub={`${o.testName}, ${o.orderNumber}`} width={460} onClose={() => setAsk(null)}
          footer={<><Button onClick={() => setAsk(null)}>Keep it</Button><Button tone="danger" busy={busy} onClick={async () => { if (await save('delete', `/lab/orders/${o.id}`, null, 'The order is deleted')) onGone(); else onStale(); }}>Delete the order</Button></>}>
          <p style={{ margin: 0 }}>Do this only for an order that was entered by mistake. It disappears for good.</p>
        </Modal>
      )}
    </QueuePanel>
  );
}

function Result({ o, earlier }) {
  const rows = readings(o, earlier);
  return (
    <section>
      {rows.length ? <div className="results">{rows.map(r => <ResultRow key={r.part ?? r.name} {...r} first="" />)}</div> : (
        <><p className="queue-text">{resultLine(o)}</p>{o.referenceRange && <span className="second">Expected: {o.referenceRange}</span>}</>
      )}
      {o.remarks && <div style={{ marginTop: 14 }}><h3>Comment for the ward</h3><p style={{ margin: 0, whiteSpace: 'pre-line' }}>{o.remarks}</p></div>}
    </section>
  );
}
