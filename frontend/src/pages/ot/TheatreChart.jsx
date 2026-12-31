import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, FolderHeart } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { OT_WRITE } from '../../utils/permissions';
import { Badge, Button, Chip, Note, RecordShell, Spinner } from '../../components/module/ui';
import { AllergyChip, nameOf, useAllergies } from '../../components/module/care';
import { useLoad, useNow, useSave } from '../../components/module/hooks';
import { fmtDay, unique } from '../../components/module/format';
import { activeProblems, currentMedicines, medicineText } from '../emr/emrData';
import PatientBlood from '../bloodbank/PatientBlood';
import { bankState } from '../bloodbank/bloodData';
import { inHouse } from '../ipd/stayData';
import { useStay } from '../ipd/StayChart';
import { ViewOnly } from '../ipd/WardCare';
import Step, { whole } from './Step';
import TheatreSummary from './TheatreSummary';
import { GROUPS, STEPS, oldBooking, requestTags } from './steps';
import { isPast, planStart } from './roomTimes';

const STAFF = ['scrubNurse', 'circulatingNurse', 'preparedBy', 'siteMarkingBy', 'shiftedBy', 'escortedBy', 'receivedBy', 'transferredBy', 'recordedBy', 'conductedBy', 'confirmedBy', 'billedBy', 'implantedBy', 'otCoordinator'];

/** The records of all steps, newest first. STEPS never changes, so the hooks always run in the same order. */
function useSteps(id) {
  const loads = {};
  for (const { key, path } of STEPS) loads[key] = useLoad(id ? `/ot/${id}/${path}` : null); // eslint-disable-line react-hooks/rules-of-hooks
  return loads;
}

/** Everything about the operation of one stay, step by step. */
export default function TheatreChart({ id, requests, place }) {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate(), now = useNow();
  const { stay, loading, error, reload } = useStay(id, { data: requests.data && requests.data.map(r => r.admission).filter(Boolean), loading: requests.loading }), p = stay?.patient;
  const loads = useSteps(stay && id), may = { write: hasPermission(...OT_WRITE), edit: hasPermission('OT_EDIT'), remove: hasPermission('OT_EDIT', 'OT_DELETE') };
  const doctors = useLoad(may.write ? '/doctors/active' : null), clinical = useLoad(stay && hasPermission('EMR_VIEW') ? `/emr/patients/${p.id}` : null), seesBlood = hasPermission('BLOODBANK_VIEW'), bank = useLoad(stay && seesBlood ? `/blood-bank/patients/${p.id}` : null);
  const { save } = useSave();

  const all = key => loads[key].data || [], over = (s, r) => s.end && r[s.end.field] === 'CANCELLED', valid = s => all(s.key).filter(r => !over(s, r)), step = key => STEPS.find(s => s.key === key);
  const x = {
    id, stay, patient: p, me: nameOf(user), doctors: doctors.data, all, last: key => valid(step(key))[0] ?? {},
    blood: bankState(bank.data), names: unique([nameOf(user), ...STEPS.flatMap(s => all(s.key).flatMap(r => STAFF.map(name => r[name])))]),
  };
  const allergies = useAllergies(stay && p.id, 0, x.last('preop').allergies), record = clinical.data;
  // What the clinical record already knows for the assessment before the operation, once it is all there
  x.known = { allergies: allergies && allergies.join(', '), problems: record && activeProblems(record).map(d => d.problem).join(', '), medicines: record && currentMedicines(record).flatMap(medicineText).join('\n') };
  const waits = section => loads[section].data === null || (section === 'preop' && (allergies === null || (hasPermission('EMR_VIEW') && !record && !clinical.error)));
  const request = x.last('request').id ? x.last('request') : all('request')[0] ?? {}, plan = x.last('schedule'), stopped = request.status === 'CANCELLED';
  const late = request.status === 'SCHEDULED' && !!plan.scheduledDate && !x.last('anesthesia').id && !x.last('procedure').id && isPast(planStart(plan), now);
  const furthest = STEPS.reduce((far, s, i) => (valid(s).length ? i : far), -1), next = stopped ? null : STEPS.find((s, i) => i > furthest && !s.optional);

  const failed = STEPS.map(s => loads[s.key]).find(l => l.error), ready = STEPS.every(s => loads[s.key].data !== null || loads[s.key].error) && (!seesBlood || bank.data !== null || !!bank.error);
  // The blood stands where it is prepared: after the assessment before the anesthesia
  const sections = [{ key: 'summary', label: 'OT Overview' }, ...STEPS.flatMap(s => [
    { key: s.key, label: s.label, tab: s.group === GROUPS[0] ? undefined : s.group, optional: s.optional, flag: s.optional ? null : valid(s).length ? true : s.key === next?.key ? 'Next' : null, count: s.optional ? all(s.key).length : 0 },
    ...(s.key === 'preop' && seesBlood ? [{ key: 'blood', label: 'Blood', tab: s.group, optional: true }] : []),
  ])];
  const section = sections.some(s => s.key === place.section) ? place.section : 'summary', shown = step(section), go = place.setSection, seeing = key => { if (section === 'blood') bank.reload(); go(key); };

  // The state of the request follows the plan and the operation, so that nobody has to set it by hand
  const saved = async (s, r) => {
    loads[s.key].reload();
    if (s.key === 'request') loads.schedule.reload();  // a cancelled operation gives its room back
    const from = { schedule: r && r.status !== 'CANCELLED' ? ['SCHEDULED', 'PENDING'] : ['PENDING', 'SCHEDULED'], procedure: r?.endTime ? ['COMPLETED', 'PENDING', 'SCHEDULED', 'IN_PROGRESS'] : ['IN_PROGRESS', 'PENDING', 'SCHEDULED'] }[s.key];
    if (from && request.id && may.edit && from.slice(1).includes(request.status) && await save('put', `/ot/request/${request.id}`, { ...whole(request), status: from[0] })) loads.request.reload();
  };

  return (
    <RecordShell backLabel="All operations" onBack={place.close} patient={p} section={section} onSection={seeing} loading={!stay ? loading : !ready} error={!stay ? error : failed?.error} onRetry={!stay ? reload : failed?.reload} about={request.requestNumber ?? stay?.admissionNumber}
      chips={stay && (
        <>
          {requestTags(request).filter(Boolean).map(([text, tone]) => <Badge key={text} tone={tone ?? 'gray'}>{text}</Badge>)}
          {late && <Badge tone="orange">Not started</Badge>}
          <AllergyChip list={allergies} />
          {x.last('preanesthesia').anticipatedDifficultAirway && <Chip tone="orange">Difficult airway expected</Chip>}
        </>
      )}
      facts={stay ? [['Operation', request.proposedProcedure], ['Planned', plan.scheduledDate && [fmtDay(plan.scheduledDate), plan.scheduledTime, plan.otRoom].filter(Boolean).join(', ')], ['Surgeon', plan.surgeonName ?? request.surgeonName], ['Bed', stay.bed?.bedNumber]] : []}
      sections={sections}
      actions={stay && (
        <>
          {hasPermission('EMR_VIEW') && <Button icon={FolderHeart} onClick={() => navigate(`/emr?id=${p.id}`)}>Clinical record</Button>}
          {hasPermission('IPD_VIEW') && <Button icon={Building2} onClick={() => navigate(`/ipd?id=${id}`)}>IPD chart</Button>}
          {may.write && ready && next && section !== next.key && <Button tone="primary" onClick={() => go(next.key)}>Next: {next.label} <ArrowRight size={17} /></Button>}
        </>
      )}>
      {stay && (section === 'summary' ? <TheatreSummary {...{ x, next, go, now, late }} /> : section === 'blood' ? (
        <PatientBlood patient={p} doctor={stay.doctor} place={plan.otRoom} reason={request.proposedProcedure && `Reserve for ${request.proposedProcedure}`} active={inHouse(stay)} />
      ) : waits(section) ? <Spinner /> : (
        <>
          {!may.write && <div style={{ marginBottom: 18 }}><ViewOnly /></div>}
          {section === 'booking' && oldBooking(x) && <Note tone="orange" style={{ margin: '0 0 18px' }}><strong>The plan has changed.</strong> {oldBooking(x)}</Note>}
          <Step key={section} step={shown} x={x} list={all(section)} may={may} onSaved={saved} />
        </>
      ))}
    </RecordShell>
  );
}
