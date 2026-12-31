// The blood of one patient: what was asked for, how far it is, and the transfusion. For the wards, the ICU, the theatre and the emergency.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, Empty, Facts, MiniTable, Problem, Spinner, StepBar, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useLoad, useNow, useRecord, useRound } from '../../components/module/hooks';
import { fmtDate, fmtShort, fmtWhen } from '../../components/module/format';
import AskDialog, { TubeButton, TubeNote } from './AskDialog';
import Transfusion from './Transfusion';
import { STEP, URGENCY, amount, givenOf, isOpen, stepsOf } from './bloodData';

const NEXT = {
  GROUP: 'The blood bank has the sample and tests the group.', MATCH: 'The blood bank looks for units that fit.', READY: 'The units are ready. Send somebody to the blood bank as soon as the patient can get them.',
  ISSUED: 'The unit is on its way or in the ward.', RUNNING: null,
};

/** active: the patient is still here, so blood can be asked for. urgent: the usual urgency of this place. */
export default function PatientBlood({ patient, doctor, place, reason, active, urgent }) {
  const { hasPermission } = useAuth(), navigate = useNavigate(), [round, again] = useRound(), list = useLoad(`/blood-bank/patients/${patient.id}`, null, round), [asking, setAsking] = useState(false);
  const may = active && hasPermission('BLOODBANK_CREATE'), all = list.data || [], open = all.filter(x => isOpen(x.request)), old = all.filter(x => !isOpen(x.request)), tested = all.find(x => x.request.bloodGroup)?.request;
  const ask = may && <Button tone="primary" icon={Plus} onClick={() => setAsking(true)}>Ask for blood</Button>;
  if (!list.data) return list.error ? <Problem text={list.error} onRetry={again} /> : <Spinner />;
  return (
    <div className="gaps">
      {list.error && <Problem text={list.error} onRetry={again} />}
      {(open.length > 0 || old.length > 0) && <div className="section-bar"><h2 className="part-title">Blood<span>{tested ? `Group ${tested.bloodGroup}, tested here on ${fmtDate(tested.groupedAt)}` : 'The group was not tested here yet'}</span></h2>{ask}</div>}
      {!all.length && <Card><Empty action={ask}>No blood was asked for.</Empty></Card>}
      {open.map(x => <RequestCard key={x.request.id} id={x.request.id} may={may} onChange={again} />)}
      {old.length > 0 && (
        <Card title={open.length ? 'Earlier requests' : 'Requests'}>
          <MiniTable rows={old} rowKey={x => x.request.id} columns={[
            { label: 'Asked for', nowrap: true, render: x => <Two top={fmtShort(x.request.requestedAt)} bottom={x.request.requestNumber} /> }, { label: 'What', render: x => <Two top={<strong>{amount(x.request)}</strong>} bottom={x.request.indication} /> },
            { label: 'Given', nowrap: true, render: x => (x.given ? `${x.given} of ${x.request.units}` : 'Nothing') }, { label: 'Reaction', nowrap: true, render: x => (x.reaction ? <Badge tone="red">Yes</Badge> : x.given ? 'No' : '—') },
            { label: 'State', nowrap: true, render: x => <Badge tone={STEP[x.step][1]}>{STEP[x.step][0]}</Badge> }, { label: '', align: 'right', render: x => <Button small onClick={() => navigate(`/blood-bank?id=${x.request.id}`)} aria-label={`Open ${x.request.requestNumber}`}>Open</Button> },
          ]} />
        </Card>
      )}
      {asking && <AskDialog {...{ patient, doctor, place, reason, urgent }} onClose={() => setAsking(false)} onDone={again} />}
    </div>
  );
}

/** One open request with its steps, and the units that are at the bed. */
function RequestCard({ id, may, onChange }) {
  const { hasPermission } = useAuth(), navigate = useNavigate(), now = useNow(), { data: d, error, reload, busy, run: change } = useRecord(`/blood-bank/requests/${id}`), [closing, setClosing] = useState(false);
  useEffect(() => { const timer = setInterval(reload, 60000); return () => clearInterval(timer); }, [reload]);
  const run = async (method, path, body, message, refused) => { const done = await change(method, `/blood-bank/requests/${id}/${path}`, body, message, refused); if (done && !isOpen(done.request)) onChange(); return done; };
  if (!d) return <Card>{error ? <Problem text={error} onRetry={reload} /> : <Spinner />}</Card>;
  const r = d.request, [step, tone] = STEP[d.step], [urgency, loud] = URGENCY[r.urgency], sent = d.matches.some(m => ['ISSUED', 'RUNNING', 'GIVEN', 'RETURNED'].includes(m.status)), atBed = d.matches.some(m => ['ISSUED', 'RUNNING'].includes(m.status));
  return (
    <Card title={amount(r).replace(/^./, c => c.toUpperCase())} sub={`${r.requestNumber}, asked for ${fmtWhen(r.requestedAt)} by ${r.requestedBy}`} action={<span className="tags">{r.urgency !== 'ROUTINE' && <Badge tone={loud}>{urgency}</Badge>}{d.late && <Badge tone="red">Late</Badge>}<Badge tone={tone}>{step}</Badge></span>}>
      <div style={{ maxWidth: 760, margin: '4px 0 16px' }}><StepBar steps={stepsOf(d)} /></div>
      {error && <Problem text={error} onRetry={reload} />}
      {d.step === 'SAMPLE' && may && <div style={{ marginBottom: 14 }}><TubeNote /></div>}
      <Facts columns={4} items={[['Reason', r.indication], ['Needed', fmtWhen(r.neededAt)], ['Blood group', r.bloodGroup && `${r.bloodGroup}${r.antibodies === 'POSITIVE' ? `, antibodies: ${r.antibodyNote}` : ''}`], ['Ready in the bank', d.ready > 0 && `${d.ready} of ${r.units}`], ['Next', NEXT[d.step], !!NEXT[d.step]]]} />
      {sent && <div style={{ marginTop: 14 }}><Transfusion d={d} run={run} busy={busy} may={may} now={now} /></div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
        {d.step === 'SAMPLE' && may && <TubeButton small request={r} />}
        {hasPermission('BLOODBANK_VIEW') && <Button small onClick={() => navigate(`/blood-bank?id=${id}`)}>Open the request</Button>}
        {may && !atBed && <Button small tone="danger" onClick={() => setClosing(true)}>{givenOf(d).length ? 'No more blood needed' : 'Not needed any more'}</Button>}
      </div>
      {closing && <CloseDialog d={d} run={run} busy={busy} onClose={() => setClosing(false)} />}
    </Card>
  );
}

/** The request ends: what is kept for the patient becomes free for others. */
export function CloseDialog({ d, run, busy, onClose }) {
  const some = givenOf(d).length > 0;
  return (
    <FormDialog title={some ? 'End this request?' : 'Cancel this request?'} sub={d.ready ? `${d.ready === 1 ? 'The unit' : `The ${d.ready} units`} kept for the patient ${d.ready === 1 ? 'goes' : 'go'} back into the stock.` : undefined} width={480} columns={1} busy={busy} submitTone="danger" submitLabel={some ? 'End the request' : 'Cancel the request'} onClose={onClose}
      onSubmit={body => run('post', 'close', body, some ? 'The request is closed' : 'The request is cancelled')} fields={[{ name: 'reason', label: 'Reason', required: true, maxLength: 300, suggestions: ['Bleeding has stopped', 'Haemoglobin is good enough', 'Operation was put off', 'Patient went home', 'Asked for twice'] }]} />
  );
}
