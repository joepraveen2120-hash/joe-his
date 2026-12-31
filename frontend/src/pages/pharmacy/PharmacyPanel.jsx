// The chosen prescription beside the list: its medicines with the stock, what speaks against them, and the next step.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, FolderHeart, Pencil, Printer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Modal } from '../../components/module/ui';
import { PatientBox, QueuePanel, Trail } from '../../components/module/queue';
import { AllergyChip, useAllergies } from '../../components/module/care';
import { useSave } from '../../components/module/hooks';
import { fmtDate, moneyExact, personName, plural } from '../../components/module/format';
import { printLabels } from '../../components/module/labels';
import { printDocument } from '../../components/module/print';
import { DispenseForm, PrescriptionForm, VerifyForm } from './PharmacyForms';
import { amountOf, directionsText, expiresSoon, isOpen, makeOf, medicineLabels, priceOf, problemsOf, reasonOf, receipt, stateOf, trailOf } from './pharmacyData';

const FORMS = { verify: ['Verify the prescription', VerifyForm], dispense: ['Dispense the medicines', DispenseForm] };

/** spot: ward and bed of a patient in hospital. form, setForm: which form is open. onSaved(order) takes over the order as it is now; onStale loads it again after a refusal. */
export default function PharmacyPanel({ o, spot, me, medicines, form, setForm, onSaved, onStale, onBack }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate(), { busy, save } = useSave(), allergies = useAllergies(o.patient.id);
  const [ask, setAsk] = useState(null);  // the dialog that is open: change, cancel
  const edit = hasPermission('PHARMACY_EDIT'), open = isOpen(o), [title, FormOf] = (open && FORMS[form]) || [];

  /** Sends one step. Somebody else may have been faster: then the order is shown as it is now. */
  const act = async (what, body, message) => {
    const done = await save('post', `/pharmacy/orders/${o.id}/${what}`, body, message);
    if (done) { setForm(null); setAsk(null); onSaved(done); } else onStale();
    return done;
  };
  const labels = () => printLabels('Medicine labels', medicineLabels(o)), next = (text, run, icon) => ({ text, run, icon, next: true });
  const acts = !open ? (o.status === 'DISPENSED' ? [next('Print labels', labels, Printer), { text: 'Print receipt', run: () => printDocument(receipt(o)) }] : [])
    : edit ? [o.status === 'PENDING' ? next('Verify the prescription', () => setForm('verify')) : next('Dispense the medicines', () => setForm('dispense')), { text: 'Cancel the prescription', run: () => setAsk('cancel') }] : [];

  return (
    <QueuePanel label="Chosen prescription" title={plural(o.items.length, 'medicine')} tags={<Badge tone={stateOf(o)[1]}>{stateOf(o)[0]}</Badge>} step={`${form} ${o.status}`} onBack={onBack} busy={busy} acts={FormOf ? [] : acts}>
      <PatientBox patient={o.patient} spot={spot} lines={[reasonOf(o)]}>
        {hasPermission('EMR_VIEW') && <Button square small icon={FolderHeart} title="Open chart" aria-label="Open chart" onClick={() => navigate(`/emr?id=${o.patient.id}`)} />}
        {open && edit && <Button square small icon={Pencil} title="Change the prescription" aria-label="Change the prescription" onClick={() => setAsk('change')} />}
      </PatientBox>
      {allergies !== null && <div style={{ marginTop: -6 }}><AllergyChip list={allergies} /></div>}
      {FormOf && <section><h3>{title}</h3><FormOf {...{ o, me, busy, act }} onCancel={() => setForm(null)} /></section>}
      {form !== 'dispense' && (
        <section>
          <ul className="rx-list">{o.items.map(i => <Line key={i.id} i={i} open={open} allergies={allergies} />)}</ul>
          {priceOf(o) > 0 && <div className="pair rx-sum"><span>{o.totalAmount ? 'Total' : 'Total at today’s prices'}</span><strong>{moneyExact(priceOf(o))}</strong></div>}
        </section>
      )}
      <Trail title="This prescription" list={trailOf(o)} foot={o.orderNumber} />
      {open && !edit && <p className="queue-note"><Clock size={16} />The pharmacy does the next step.</p>}

      {ask === 'change' && <PrescriptionForm o={o} medicines={medicines} onClose={() => setAsk(null)} onSaved={onSaved} />}
      {ask === 'cancel' && (
        <Modal title="Cancel this prescription?" sub={`${personName(o.patient)}, ${o.orderNumber}`} width={460} onClose={() => setAsk(null)}
          footer={<><Button onClick={() => setAsk(null)}>Keep it</Button><Button tone="danger" busy={busy} onClick={() => act('cancel', {}, 'The prescription is cancelled')}>Cancel the prescription</Button></>}>
          <p style={{ margin: 0 }}>Nothing is dispensed for it, and it cannot be opened again.</p>
        </Modal>
      )}
    </QueuePanel>
  );
}

function Line({ i, open, allergies }) {
  const m = i.medicine, out = i.quantityDispensed, how = [directionsText(i), i.instructions].filter(Boolean).join('. '), problems = open ? problemsOf(i, allergies || []) : [];
  const facts = open ? [m && `${m.stock ?? 0} in stock`, m?.location, m?.batchNumber && `batch ${m.batchNumber}`, expiresSoon(m) && `expires ${fmtDate(m.expiryDate)}`] : [i.batchNumber && `Batch ${i.batchNumber}`, i.lineTotal > 0 && moneyExact(i.lineTotal)];
  return (
    <li>
      <div><strong>{i.medicineName}</strong>{makeOf(m) && <span className="second">{makeOf(m)}</span>}</div>
      <span className="rx-count"><strong>{open ? amountOf(i) : out ?? amountOf(i)}</strong>{!open && out !== null && out !== amountOf(i) && <span className="second">of {amountOf(i)}</span>}</span>
      <p>{how.charAt(0).toUpperCase() + how.slice(1)}</p>
      <span className="second">{facts.filter(Boolean).join(' · ')}</span>
      {problems.length > 0 && <div className="rx-tags">{problems.map(([text, tone]) => <Badge key={text} tone={tone}>{text}</Badge>)}</div>}
    </li>
  );
}
