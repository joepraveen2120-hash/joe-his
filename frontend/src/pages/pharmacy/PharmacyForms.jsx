// The forms of the pharmacy: a prescription, the check, and dispensing.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { S } from '../../components/module/theme';
import { Button } from '../../components/module/ui';
import Form, { FormDialog } from '../../components/module/Form';
import RxLines, { NEW_LINE } from '../../components/module/RxLines';
import { useAllergies } from '../../components/module/care';
import { useNotify, useSave } from '../../components/module/hooks';
import { doctorName, fmtDate, personName } from '../../components/module/format';
import { amountOf as fromDirections, directionsOf, medicineOf } from '../../components/module/rx';
import { amountOf, isExpired, lineOf } from './pharmacyData';

/** A new prescription, or a change of o. patient: the one it starts with; me: the doctor who is signed in. */
export function PrescriptionForm({ o, patient, doctors, me, medicines, onClose, onSaved }) {
  const { busy, save } = useSave(), notify = useNotify(), [rows, setRows] = useState(() => (o?.items.length ? o.items.map(lineOf) : [NEW_LINE]));
  const [who, setWho] = useState(o?.patient ?? patient ?? null), allergies = useAllergies(who?.id);
  const send = async body => {
    const lines = rows.filter(r => r.drugName).map(r => ({ ...r, medicine: medicineOf(r, medicines), count: r.quantity === '' ? fromDirections(r) ?? 1 : Number(r.quantity) }));
    const strange = lines.filter(r => !r.medicine), odd = lines.filter(r => !Number.isInteger(r.count) || r.count < 1);
    const problem = !lines.length ? 'Choose at least one medicine.' : strange.length ? `Choose these medicines from the list: ${strange.map(r => r.drugName).join(', ')}.` : odd.length ? `The amount has to be a whole number: ${odd.map(r => r.drugName).join(', ')}.` : null;
    if (problem) { notify(problem, 'error'); return false; }
    const items = lines.map(r => { const { often, long } = directionsOf(r); return { medicineId: r.medicine.id, medicineName: r.medicine.medicineName, dose: r.strength, frequency: often, duration: long, route: r.route, instructions: r.indication, quantityPrescribed: r.count }; });
    const done = await (o ? save('put', `/pharmacy/orders/${o.id}`, { notes: body.notes ?? '', items }, 'Prescription changed') : save('post', '/pharmacy/orders', { ...body, items }, 'Prescription saved'));
    if (done) onSaved(done);
    return done;
  };
  return (
    <FormDialog title={o ? 'Change the prescription' : 'New prescription'} sub={o && [personName(o.patient), o.orderNumber, o.status === 'VERIFIED' && 'it has to be verified again'].filter(Boolean).join(', ')} width={960} columns={2} busy={busy} onClose={onClose} onSubmit={send}
      submitTone="primary" submitLabel={o ? 'Save changes' : 'Save prescription'} initial={o ? { notes: o.notes } : { patientId: patient?.id, doctorId: me }}
      fields={[
        ...(o ? [] : [
          { name: 'patientId', label: 'Patient', type: 'patient', required: true, patient, onPick: setWho },
          { name: 'doctorId', label: 'Prescribed by', type: 'combo', numeric: true, options: (doctors || []).map(d => ({ value: d.id, label: doctorName(d), detail: d.specialization })), placeholder: 'Name of the doctor' },
        ]),
        { name: 'notes', label: 'Notes', span: 'all', maxLength: 500, placeholder: 'What it is for, special instructions' },
      ]}
      extra={(
        <div style={{ marginTop: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><span style={{ ...S.label, margin: 0 }}>Medicines</span><Button small icon={Plus} onClick={() => setRows([...rows, NEW_LINE])}>Add medicine</Button></div>
          <RxLines pharmacy mayEdit rows={rows} setRows={setRows} medicines={medicines} allergies={allergies} />
        </div>
      )} />
  );
}

export const VerifyForm = ({ o, me, busy, act, onCancel }) => (
  <Form columns={1} draftKey={`verify-${o.id}`} busy={busy} submitTone="primary" submitLabel="Verify" onCancel={onCancel} initial={{ verifiedBy: me }} onSubmit={body => act('verify', body, 'The prescription is verified')} fields={[{ name: 'verifiedBy', label: 'Verified by', required: true, maxLength: 100 }]} />
);

/** How much of each medicine goes out, and from which batch. What is not in stock cannot be dispensed. */
export function DispenseForm({ o, me, busy, act, onCancel }) {
  const notify = useNotify(), count = i => `q${i.id}`, batch = i => `b${i.id}`;
  const send = async body => {
    if (o.items.every(i => !body[count(i)])) { notify('Enter how much is dispensed.', 'error'); return false; }
    return act('dispense', { dispensedBy: body.dispensedBy, items: o.items.map(i => ({ itemId: i.id, quantityDispensed: body[count(i)], batchNumber: body[batch(i)] ?? '' })) }, 'The medicines are dispensed');
  };
  /** The same medicine may stand in two lines */
  const together = (i, v) => o.items.filter(x => x.medicine && x.medicine.id === i.medicine?.id).reduce((sum, x) => sum + Number(v[count(x)] || 0), 0);
  return (
    <Form columns={2} draftKey={`dispense-${o.id}`} busy={busy} submitTone="primary" submitLabel="Dispense" onCancel={onCancel} onSubmit={send}
      initial={{ dispensedBy: me, ...Object.fromEntries(o.items.flatMap(i => [[count(i), i.medicine ? Math.min(amountOf(i), Math.max(0, i.medicine.stock ?? 0)) : amountOf(i)], [batch(i), isExpired(i.medicine) ? '' : i.medicine?.batchNumber]])) }}
      fields={[
        ...o.items.flatMap(i => [
          { type: 'heading', label: i.medicineName },
          { name: count(i), label: 'Quantity', type: 'number', step: 1, min: 0, required: true, hint: `Prescribed ${amountOf(i)}${i.medicine ? `, in stock ${i.medicine.stock ?? 0}` : ''}`, check: (n, v) => (!/^\d+$/.test(n) ? 'Enter a whole number' : i.medicine && Number(n) > 0 && together(i, v) > (i.medicine.stock ?? 0) ? `Only ${i.medicine.stock ?? 0} in stock` : null) },
          { name: batch(i), label: 'Batch', maxLength: 50, hint: i.medicine?.expiryDate && `Expires ${fmtDate(i.medicine.expiryDate)}`, required: v => isExpired(i.medicine) && Number(v[count(i)]) > 0, check: b => (isExpired(i.medicine) && b === i.medicine.batchNumber ? 'This batch has expired' : null) },
        ]),
        { type: 'heading', label: 'Dispensed by' }, { name: 'dispensedBy', label: 'Name', required: true, span: 'all', maxLength: 100 },
      ]} />
  );
}
