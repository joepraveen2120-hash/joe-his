// A doctor asks for blood. The blood bank desk uses the same form for a request that came on paper.
import { Tag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FormDialog } from '../../components/module/Form';
import { Button, Note } from '../../components/module/ui';
import { useLoad, useSave } from '../../components/module/hooks';
import { useSure } from '../../components/module/sure';
import { printLabels } from '../../components/module/labels';
import { ageSex, doctorName, fmtDate, fmtDateTime, isoMinute, mrnOf, personName, signedInDoctor } from '../../components/module/format';
import { COMPONENT, COMPONENT_ABOUT, REASONS, SPECIAL, URGENCY, amount } from './bloodData';

const HOUR = 3600000, later = hours => isoMinute(new Date(Date.now() + hours * HOUR));

/** patient: nothing at the desk of the blood bank, where it is chosen first. doctor: who treats the patient. onDone(view): the new request. */
export default function AskDialog({ patient, doctor, place, reason, urgent, onClose, onDone }) {
  const { user } = useAuth(), { busy, save } = useSave(), doctors = useLoad('/doctors/active'), sure = useSure(save);
  const own = signedInDoctor(doctors.data || [], user), send = async ({ patientId, ...body }, values) => {
    const done = await sure.send('/blood-bank/requests', { ...body, doctorId: own?.id ?? body.doctorId, patientId: patient?.id ?? patientId, place: patient ? place : body.place }, values, data => `Asked for ${amount(data.request)}`);
    if (done) onDone(done);
    return done;
  };
  return (
    <FormDialog title={patient ? 'Ask for blood' : 'New request'} sub={patient ? `${personName(patient)}, ${ageSex(patient)}, MRN ${mrnOf(patient)}` : 'For a request that reached the blood bank on paper or by phone'} width={820} columns={6} least={104} busy={busy} onClose={onClose} submitTone="primary"
      submitLabel={v => sure.label(v, 'Send request', 'Ask for more')} extra={sure.extra} onSubmit={send} change={(v, name) => (name === 'urgency' ? { neededAt: { URGENT: later(2), ROUTINE: later(24) }[v.urgency] ?? '' } : null)}
      initial={{ component: 'RED_CELLS', units: 1, urgency: urgent ? 'URGENT' : 'ROUTINE', neededAt: later(urgent ? 2 : 24), doctorId: doctor?.id }}
      fields={[
        ...(patient ? [] : [{ name: 'patientId', label: 'Patient', type: 'patient', numeric: true, required: true, span: 'all' }]),
        { name: 'component', label: 'What is needed', type: 'choice', tiles: 5, required: true, options: Object.entries(COMPONENT).map(([value, label]) => ({ value, label, detail: COMPONENT_ABOUT[value] })) },
        { name: 'units', label: 'Units', type: 'number', min: 1, max: 20, step: 1, required: true, check: v => (Number.isInteger(Number(v)) ? null : 'Enter a whole number') },
        { name: 'indication', label: 'Reason', required: true, maxLength: 300, span: 5, placeholder: 'e.g. Bleeding', suggestions: [...(reason ? [reason] : []), ...REASONS] },
        { name: 'urgency', label: 'How urgent', type: 'choice', tiles: 3, required: true, options: Object.entries(URGENCY).map(([value, [label, , detail]]) => ({ value, label, detail })) },
        { type: 'note', tone: 'red', show: v => v.urgency === 'EMERGENCY', label: 'Call the blood bank as well. Red cells of group O can go out before the cross-match when a doctor signs for it.' },
        { name: 'neededAt', label: 'Needed at', type: 'datetime', required: true, span: 2, show: v => v.urgency !== 'EMERGENCY', check: v => (new Date(v).getTime() < Date.now() - 5 * 60000 ? 'This lies in the past' : null) },
        { name: 'haemoglobin', label: 'Haemoglobin', type: 'number', unit: 'g/dL', min: 1, max: 25, step: 0.1, span: 2 }, { name: 'platelets', label: 'Platelets', type: 'number', unit: '/µL', min: 0, max: 2000000, step: 1, span: 2, check: v => (Number.isInteger(Number(v)) ? null : 'Enter a whole number') },
        { name: 'earlier', label: 'Earlier transfusions, reactions, births', maxLength: 300, span: 3, placeholder: 'e.g. 2 units in 2024, no reaction' }, { name: 'special', label: 'Special wishes', maxLength: 200, span: 3, suggestions: SPECIAL },
        { name: 'consentBy', label: 'Who signed the consent', maxLength: 120, span: 3, placeholder: 'The patient, or a relative with the name' },
        ...(own ? [] : [{ name: 'doctorId', label: 'Doctor who asks for it', type: 'select', numeric: true, required: true, span: 3, options: (doctors.data || []).map(d => ({ value: d.id, label: [doctorName(d), d.department?.name].filter(Boolean).join(', ') })) }]),
        ...(patient ? [] : [{ name: 'place', label: 'Where the patient is', maxLength: 80, span: 3, placeholder: 'Only without a bed, e.g. day clinic' }]),
      ]} />
  );
}

/** For the tube: it is stuck on at the bed, never before. */
export const tubeLabel = r => printLabels(`Sample ${r.requestNumber}`, [{ head: personName(r.patient), side: ageSex(r.patient), long: `Blood bank, ${amount(r)}`, lines: [`MRN ${mrnOf(r.patient)}, born ${fmtDate(r.patient.dateOfBirth)}`, 'Taken by ____________  at _______'], code: r.requestNumber, foot: `Asked for on ${fmtDateTime(r.requestedAt)}` }], true);
export const TubeButton = ({ request, small }) => <Button small={small} icon={Tag} onClick={() => tubeLabel(request)}>Label for the tube</Button>;
/** The most dangerous mistake is a tube with the wrong name. */
export const TubeNote = () => <Note style={{ margin: 0 }}>Take the sample at the bed, stick the label on there, and write down who took it and when.</Note>;
