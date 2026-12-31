// Steps, problems and papers of the pharmacy
import { ClipboardCheck, Pill } from 'lucide-react';
import { ageSex, course, daysFromNow, doctorName, fmtDate, fmtDateTime, isoDate, moneyExact, personName } from '../../components/module/format';
import { hospital } from '../../components/module/hospital';
import { html } from '../../components/module/print';
import { clash, directionText, directions } from '../../components/module/rx';

/** The way of a prescription through the pharmacy */
export const STEPS = [{ key: 'PENDING', label: 'To verify', icon: ClipboardCheck }, { key: 'VERIFIED', label: 'To dispense', icon: Pill }];
const STATE = { PENDING: ['To verify', 'gray'], VERIFIED: ['To dispense', 'blue'], DISPENSED: ['Dispensed', 'green'], CANCELLED: ['Cancelled', 'gray'] };
export const stateOf = o => STATE[o.status] ?? STATE.PENDING;
export const isOpen = o => o.status === 'PENDING' || o.status === 'VERIFIED';

// ── Medicines and their stock ──

export const isLow = m => (m.stock ?? 0) <= (m.reorderLevel || 10);
export const isExpired = m => !!m?.expiryDate && m.expiryDate < isoDate();
export const expiresSoon = m => !!m?.expiryDate && !isExpired(m) && m.expiryDate <= daysFromNow(90);
/** "Amoxicillin 500mg, capsule", without what the name says already */
export const makeOf = m => (m ? [m.genericName && !m.medicineName.toLowerCase().includes(m.genericName.toLowerCase()) && m.genericName, [m.strength, m.dosageForm?.toLowerCase()].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '');

// ── The lines of a prescription ──

export const amountOf = item => item.quantityPrescribed || 1;
export const directionsText = item => directionText({ dose: item.dose, often: item.frequency, long: item.duration, route: item.route });
/** What the pharmacist has to see before a medicine goes out: [text, tone] */
export function problemsOf(item, allergies) {
  const m = item.medicine, allergy = clash(allergies, item.medicineName, m?.genericName);
  return [
    allergy && [`Allergic: ${allergy}`, 'red'], !m && ['Not on our list', 'orange'], isExpired(m) && [`Expired ${fmtDate(m.expiryDate)}`, 'red'],
    m && m.stock < amountOf(item) && [m.stock > 0 ? `Only ${m.stock} in stock` : 'Not in stock', 'orange'],
  ].filter(Boolean);
}
/** What it costs: as dispensed, otherwise as it would be today */
export const priceOf = o => (o.totalAmount ?? o.items.reduce((sum, i) => sum + (i.medicine?.sellingPrice ?? i.medicine?.unitPrice ?? 0) * amountOf(i), 0));
/** The visit's prescription says "OPD Prescription — Acute viral fever" */
export const reasonOf = o => String(o.notes || '').replace(/^OPD Prescription(?: — )?/, '');

/** A stored line as the prescription editor needs it */
export const lineOf = i => ({ medicineId: i.medicine?.id ?? '', drugName: i.medicineName, strength: i.dose || '', quantity: String(i.quantityPrescribed ?? ''), directions: directions(i.frequency, i.duration), indication: i.instructions || '', route: i.route || '' });

export const trailOf = o => course([
  [o.consultationId ? 'Prescribed' : 'Ordered', o.doctor && doctorName(o.doctor), o.createdDate], ['Verified', o.verifiedBy, o.verifiedAt], ['Dispensed', o.dispensedBy, o.dispensedAt], ['Cancelled', null, o.status === 'CANCELLED' && o.modifiedDate, 'red'],
]);

// ── Papers ──

const given = o => o.items.filter(i => i.quantityDispensed !== 0);

/** One label for each medicine, to be stuck on its box. */
export const medicineLabels = o => given(o).map(i => ({
  head: i.medicineName, side: `${i.quantityDispensed ?? amountOf(i)} pcs`, long: directionsText(i) || 'As the doctor told you',
  lines: [i.instructions, [i.batchNumber && `Batch ${i.batchNumber}`, i.medicine?.expiryDate && i.batchNumber === i.medicine.batchNumber && `use before ${fmtDate(i.medicine.expiryDate)}`].filter(Boolean).join(', '), personName(o.patient)],
  foot: `${hospital().name} · ${fmtDate(o.dispensedAt ?? new Date())} · ${o.orderNumber}`,
}));

export const receipt = o => ({
  title: 'Medicines dispensed', number: o.orderNumber,
  facts: [['Patient', personName(o.patient)], ['MRN', o.patient?.mrn], ['Age and sex', ageSex(o.patient)], ['Prescribed by', o.doctor && doctorName(o.doctor)], ['Dispensed by', o.dispensedBy], ['Dispensed', fmtDateTime(o.dispensedAt)]],
  body: html`<table><thead><tr><th>Medicine</th><th>How to take it</th><th>Batch</th><th class="n">Quantity</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>${given(o).map(i => html`
    <tr><td><b>${i.medicineName}</b><br>${makeOf(i.medicine)}</td><td>${[directionsText(i), i.instructions].filter(Boolean).join('. ')}</td><td class="t">${i.batchNumber}</td><td class="n">${i.quantityDispensed ?? amountOf(i)}</td><td class="n">${i.unitPrice !== null && moneyExact(i.unitPrice)}</td><td class="n">${i.lineTotal !== null && moneyExact(i.lineTotal)}</td></tr>`)}</tbody></table>
    <table class="totals"><tbody><tr class="big"><td>Total</td><td class="n">${moneyExact(o.totalAmount)}</td></tr></tbody></table>`,
  signatures: [`${o.dispensedBy || 'Pharmacist'}, pharmacy`, 'Received by'], foot: ['Keep medicines out of the reach of children.', hospital().pharmacyLicence && `Drug licence ${hospital().pharmacyLicence}.`].filter(Boolean).join(' '),
});

/** What the AI service is asked about a medicine on the list */
export const drugQuestion = name => `You are a clinical pharmacist. Give the facts about this medicine: "${name}".

Respond ONLY with this JSON, no markdown and no text outside of it:
{
  "drugClass": "Class of the medicine",
  "controlledSchedule": "Schedule in India, like H, H1, X, or OTC",
  "commonInteractions": ["Medicine and what happens"],
  "storageRequirements": "How it is stored",
  "commonSideEffects": ["Side effect"],
  "suggestedReorderLevel": 50,
  "clinicalNotes": "One or two sentences that matter most in daily work"
}`;
