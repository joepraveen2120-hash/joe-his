import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { C } from '../../components/module/theme';
import { bedDetail, bedFields, bedOf } from '../../components/module/beds';
import { Badge, Button, Facts, Modal, StepBar } from '../../components/module/ui';
import { Fields, FormDialog, check } from '../../components/module/Form';
import { useLoad, useSave } from '../../components/module/hooks';
import { doctorName, fmtDate, fmtWhen, isoMinute, money, personName, signedInDoctor, unique } from '../../components/module/format';
import { useAuth } from '../../context/AuthContext';

const TYPES = ['Elective', 'Emergency', 'Urgent', 'Observation', 'Daycare', 'Transfer from OPD', 'Transfer from ER', { value: 'Transfer from Facility', label: 'Transfer from another hospital' }];
const PAYERS = ['Cash', 'Insurance', 'Corporate', 'Government', 'TPA'];
/** What the emergency asked for, when it is not a bed in a usual ward */
export const PLACE_WANTED = { ICU: 'ICU bed wanted', OBSERVATION: 'Bed for observation wanted' };
const ENDINGS = ['Recovered', 'Referred', { value: 'Against Medical Advice', label: 'Against medical advice' }, 'Absconded', 'Expired', 'Transfer'];
const oneBed = (values, name) => (name === 'wardId' ? { bedId: '' } : null);

/** An admission without a request: the patient is in the hospital at once. */
export function NewAdmission({ wards, beds, bed, patientId, onClose, onDone }) {
  const { user } = useAuth();
  const doctors = useLoad('/doctors/active'), departments = useLoad('/departments'), known = useLoad(patientId ? `/patients/${patientId}` : null);
  const { busy, save } = useSave();
  if ((!doctors.data && !doctors.error) || (patientId && !known.data && !known.error)) return null;
  const list = doctors.data || [], me = signedInDoctor(list, user);
  return (
    <FormDialog title="New admission" sub="The patient is admitted at once. A request of a doctor is under Pending Requests." width={860} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Admit patient"
      initial={{ admissionType: 'Elective', payer: 'Cash', patientId: known.data?.id, doctorId: me?.id, departmentId: me?.department?.id, wardId: bed?.ward?.id, bedId: bed?.id }}
      change={(values, name) => (name === 'doctorId' ? { departmentId: String(list.find(d => String(d.id) === values.doctorId)?.department?.id ?? values.departmentId) } : oneBed(values, name))}
      fields={[
        { name: 'patientId', label: 'Patient', type: 'patient', patient: known.data ?? undefined, required: true, numeric: true, span: 'all' },
        { name: 'doctorId', label: 'Doctor', type: 'combo', required: true, options: list.map(d => ({ value: d.id, label: doctorName(d), detail: d.specialization || d.department?.name })) },
        { name: 'departmentId', label: 'Department', type: 'select', options: (departments.data || []).map(d => ({ value: d.id, label: d.name })) },
        { name: 'admissionType', label: 'Type of admission', type: 'select', required: true, options: TYPES },
        { name: 'admissionReason', label: 'Reason or first diagnosis', type: 'textarea', rows: 2, required: true, placeholder: 'e.g. acute appendicitis, for surgical review' },
        { name: 'payer', label: 'Who pays', type: 'choice', required: true, options: PAYERS },
        ...bedFields(wards, beds),
      ]}
      onSubmit={async body => { const ok = await save('post', '/admissions', body, saved => `${personName(saved.patient)} is admitted, IP number ${saved.admissionNumber}`); if (ok) onDone(); return ok; }} />
  );
}

export function TransferPatient({ wards, beds, stay, onClose, onDone }) {
  const { busy, save } = useSave();
  return (
    <FormDialog title="Transfer to another bed" sub={`${personName(stay.patient)} · now in ${stay.ward?.wardName ?? 'no ward'}, ${bedOf(stay)}`} width={680} columns={1} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Transfer patient" change={oneBed} fields={bedFields(wards, beds, { required: true, except: stay.bed?.id })}
      onSubmit={async body => { const ok = await save('post', `/admissions/${stay.id}/transfer`, body, saved => `${personName(stay.patient)} is in ${saved.ward?.wardName}, ${bedOf(saved)} now`); if (ok) onDone(); return ok; }} />
  );
}

export function DischargePatient({ stay, onClose, onDone }) {
  const { busy, save } = useSave();
  return (
    <FormDialog title="Discharge patient" sub={`${personName(stay.patient)} · ${stay.admissionNumber} · in ${[stay.ward?.wardName, stay.bed && bedOf(stay)].filter(Boolean).join(', ') || 'no ward'} since ${fmtDate(stay.admissionDate)}`} width={600} columns={2} busy={busy} onClose={onClose} submitTone="danger" submitLabel="Discharge patient"
      note={<p style={{ margin: '0 0 16px', color: C.mut }}>This ends the stay now and frees the bed. A stay with an open discharge case is finished in the menu under Records, Discharge.</p>}
      fields={[{ name: 'dischargeType', label: 'How the stay ends', type: 'select', required: true, options: ENDINGS }, { name: 'finalDiagnosis', label: 'Final diagnosis', placeholder: 'e.g. acute appendicitis' }, { name: 'dischargeSummary', label: 'Summary', type: 'textarea', rows: 4, placeholder: 'Treatment, and how the patient is now' }]}
      onSubmit={async body => { const ok = await save('post', `/admissions/${stay.id}/discharge`, body, `${personName(stay.patient)} is discharged`); if (ok) onDone(); return ok; }} />
  );
}

// ─── From a request to a bed ─────────────────────────────────────────────────

const insured = v => /insurance|tpa/i.test(v.payer), company = v => /corporate|government/i.test(v.payer), cash = v => !!v.payer && !insured(v) && !company(v);
const PAID = [
  { name: 'payer', label: 'Who pays', type: 'choice', required: true, options: [...PAYERS, 'Self-pay'] },
  { name: 'insuranceProvider', label: 'Insurance company', required: true, show: insured, placeholder: 'Choose or type a name' }, { name: 'insurancePolicyNumber', label: 'Policy number', required: true, show: insured, placeholder: 'Policy or member number' },
  { name: 'insuranceApprovalCode', label: 'Approval code', show: insured, placeholder: 'From the pre-authorization' }, { name: 'coverageLimit', label: 'Sum insured', type: 'number', unit: '₹', min: 0, show: insured },
  { name: 'company', label: 'Company or office', required: true, show: company, placeholder: 'Choose or type a name' }, { name: 'authorizationRef', label: 'Authorization number', required: true, show: company, placeholder: 'Number of the letter or order' }, { name: 'creditLimit', label: 'Credit limit', type: 'number', unit: '₹', min: 0, show: company },
  { name: 'depositAmount', label: 'Deposit', type: 'number', unit: '₹', min: 1, required: true, show: cash, placeholder: 'e.g. 10000' }, { name: 'depositReceiptNo', label: 'Receipt number', show: cash },
  { name: 'payerNotes', label: 'Notes', span: 'all', show: v => !!v.payer },
  { name: 'verifiedPolicy', label: 'The policy is valid and covers this stay', type: 'checkbox', required: true, span: 'all', show: insured }, { name: 'verifiedLetter', label: 'The authorization letter is here and was checked', type: 'checkbox', required: true, span: 'all', show: company }, { name: 'verifiedDeposit', label: 'The deposit is paid and the receipt was given', type: 'checkbox', required: true, span: 'all', show: cash },
];
const STEPS = [{ key: 'pay', label: 'Payment' }, { key: 'bed', label: 'Bed' }, { key: 'check', label: 'Check and admit' }];
const receipt = () => `RCP-${isoMinute().replace(/[-:]/g, '').replace('T', '-')}-${Math.floor(1000 + Math.random() * 9000)}`;

/** Turns the request of a doctor into an admission: how it is paid, then the bed, then a last look. */
export function AssignBed({ wards, beds, stay, onClose, onDone }) {
  const p = stay.patient ?? {}, payers = useLoad('/payers/active');
  const { busy, save } = useSave();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [values, setValues] = useState(() => {
    const kind = `${p.insurancePayer?.payerType ?? stay.payer ?? ''}`, name = p.insurancePayer?.payerName ?? '';
    return { payer: PAYERS.find(x => new RegExp(x, 'i').test(kind)) ?? 'Cash', insuranceProvider: name, company: name, insurancePolicyNumber: p.insurancePolicyNumber ?? '' };
  });
  const names = unique((payers.data || []).map(x => x.payerName)), pay = PAID.map(f => (['insuranceProvider', 'company'].includes(f.name) ? { ...f, type: 'combo', free: true, options: names.map(n => ({ value: n, label: n })) } : f)), fields = [pay, bedFields(wards, beds, { required: true }), []][step];
  const change = (name, value) => {
    setValues(v => ({ ...v, [name]: value, ...(name === 'wardId' && { bedId: '' }), ...(name === 'depositAmount' && value && !v.depositReceiptNo && { depositReceiptNo: receipt() }) }));
    setErrors(e => ({ ...e, [name]: undefined }));
  };
  const next = () => { const found = check(fields.map(f => ({ ...f })), Object.fromEntries(fields.filter(f => f.name).map(f => [f.name, values[f.name] ?? '']).concat([['payer', values.payer]]))); if (Object.values(found).some(Boolean)) setErrors(found); else setStep(step + 1); };
  const ward = wards.find(w => String(w.id) === String(values.wardId)), bed = beds.find(b => String(b.id) === String(values.bedId));

  const admit = async () => {
    const v = values, text = x => x || null;
    const ok = await save('post', `/admissions/${stay.id}/confirm`, {
      wardId: v.wardId, bedId: v.bedId, payer: v.payer, payerNotes: text(v.payerNotes),
      // Becomes the advance on the bill, or the insurance case
      ...(cash(v) ? { depositCollected: true, depositAmount: v.depositAmount, depositReceiptNo: text(v.depositReceiptNo) }
        : { insuranceProvider: text(insured(v) ? v.insuranceProvider : v.company), insurancePolicyNumber: insured(v) ? text(v.insurancePolicyNumber) : null, insuranceApprovalCode: insured(v) ? text(v.insuranceApprovalCode) : null, authorizationRef: company(v) ? text(v.authorizationRef) : null, coverageLimit: text(insured(v) ? v.coverageLimit : v.creditLimit) }),
    }, saved => `${personName(p)} is admitted${saved.ipdEncounterNumber ? `, IP number ${saved.ipdEncounterNumber}` : ''}`);
    if (ok) onDone();
  };

  return (
    <Modal title="Admit patient" sub={`${personName(p)} · ${p.mrn} · asked for by ${doctorName(stay.doctor)}, ${fmtWhen(stay.admissionDate)}`} width={760} onClose={onClose} footer={
      <>
        {step > 0 ? <Button icon={ArrowLeft} onClick={() => setStep(step - 1)} style={{ marginRight: 'auto' }}>Back</Button> : <Button onClick={onClose} style={{ marginRight: 'auto' }}>Cancel</Button>}
        {step < 2 ? <Button tone="primary" onClick={next}>Next <ArrowRight size={18} /></Button> : <Button tone="primary" icon={Check} busy={busy} onClick={admit}>Admit patient</Button>}
      </>
    }>
      <div style={{ marginBottom: 22 }}><StepBar steps={STEPS.map((s, i) => ({ ...s, done: i < step }))} /></div>
      {step < 2 && <p style={{ margin: '0 0 16px' }}><strong>{stay.admissionType || 'Admission'}</strong>{stay.admissionReason && `: ${stay.admissionReason}`}{PLACE_WANTED[stay.placeWanted] && <> <Badge tone="orange">{PLACE_WANTED[stay.placeWanted]}</Badge></>}</p>}
      {step < 2 && <Fields key={step} columns={2} fields={fields} values={values} errors={errors} onChange={change} />}
      {step === 2 && (
        <div style={{ display: 'grid', gap: 18 }}>
          <Facts columns={2} items={[['Patient', `${personName(p)}, born ${fmtDate(p.dateOfBirth)}`], ['Doctor', [doctorName(stay.doctor), stay.department?.name].filter(Boolean).join(', ')], ['Type', stay.admissionType], ['Reason', stay.admissionReason]]} />
          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 16 }}><Facts columns={2} items={[['Ward', ward?.wardName], ['Bed', bed && `${bed.bedNumber} (${bedDetail(bed)})`]]} /></div>
          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 16 }}><Facts columns={2} items={[
            ['Who pays', values.payer], cash(values) ? ['Deposit', `${money(values.depositAmount)}${values.depositReceiptNo ? `, receipt ${values.depositReceiptNo}` : ''}`] : [insured(values) ? 'Insurance company' : 'Company or office', insured(values) ? values.insuranceProvider : values.company],
            insured(values) && ['Policy', values.insurancePolicyNumber], insured(values) && ['Approval code', values.insuranceApprovalCode], company(values) && ['Authorization', values.authorizationRef], !cash(values) && ['Limit', (insured(values) ? values.coverageLimit : values.creditLimit) && money(insured(values) ? values.coverageLimit : values.creditLimit)], ['Notes', values.payerNotes],
          ]} /></div>
        </div>
      )}
    </Modal>
  );
}
