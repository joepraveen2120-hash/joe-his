// What a bill's numbers mean, and the printed invoice and receipt.
import { html, printDocument } from '../../components/module/print';
import { ageSex, doctorName, fmtDate, fmtDateTime, moneyExact, moneyInWords, personName, words } from '../../components/module/format';

export const MODES = [{ value: 'CASH', label: 'Cash' }, { value: 'CARD', label: 'Card' }, { value: 'UPI', label: 'UPI' }, { value: 'NEFT', label: 'NEFT / bank transfer' }, { value: 'CHEQUE', label: 'Cheque' }];
export const KIND = {
  ADVANCE: { label: 'Advance', tone: 'blue' }, RECEIPT: { label: 'Payment', tone: 'green' }, REFUND: { label: 'Refund', tone: 'orange' },
  INSURANCE: { label: 'From insurer', tone: 'purple' }, TDS: { label: 'TDS by insurer', tone: 'gray' }, WRITE_OFF: { label: 'Written off', tone: 'gray' },
};
export const SOURCE = { BED: 'Bed', VISIT: 'Doctor visit', REFERRAL: 'Referral', LAB: 'Laboratory', RADIOLOGY: 'Radiology', PHARMACY: 'Pharmacy', OT: 'Operation', ICU: 'ICU', NURSING: 'Nursing', EMERGENCY: 'Emergency', BLOOD: 'Blood bank', MANUAL: 'Added by hand' };
export const CATEGORIES = ['Room Charges', 'Consultation', 'Surgery', 'Procedure', 'Investigation', 'Radiology', 'Pharmacy', 'Blood', 'Nursing', 'Other'];

export const billType = b => (b.billType === 'IPD' ? 'Inpatient' : b.appointment ? 'Outpatient' : b.emergencyNumber ? 'Emergency' : 'Walk-in');

/** Stage and status in one word for the lists. */
export function billState(bill) {
  if (!bill.billId && !bill.id) return { label: 'No bill yet', tone: 'gray' };
  if (bill.status === 'CANCELLED') return { label: 'Cancelled', tone: 'gray' };
  if (bill.stage === 'OPEN') return { label: 'Running', tone: 'blue' };
  return bill.status === 'PAID' ? { label: 'Paid', tone: 'green' } : { label: 'Finalized', tone: 'orange' };
}

/** What the patient still owes. Below zero it is an advance while the bill runs, and a refund once it is finalized. */
export function balanceOf(bill) {
  const v = Number(bill.patientBalance || 0);
  if (bill.status === 'CANCELLED') return { label: 'Cancelled', tone: 'gray', amount: 0 };
  if (v > 0) return { label: 'Patient owes', tone: 'red', amount: v };
  if (v < 0) return bill.stage === 'OPEN' ? { label: 'Advance left', tone: 'blue', amount: -v } : { label: 'Refund due', tone: 'orange', amount: -v };
  return { label: bill.stage === 'OPEN' ? 'Nothing due' : 'Settled', tone: 'green', amount: 0 };
}

const billFacts = bill => {
  const stay = bill.admission, visit = bill.appointment;
  return [
    ['Patient', `${bill.patient.title ? `${bill.patient.title} ` : ''}${personName(bill.patient)}`], ['MRN', bill.patient.mrn], ['Age and sex', ageSex(bill.patient)],
    ['Phone', bill.patient.phone], [stay ? 'Admission' : 'Visit', stay?.admissionNumber ?? visit?.appointmentNumber ?? bill.emergencyNumber], ['Doctor', doctorName(stay?.doctor ?? visit?.doctor)],
    ['Department', (stay ?? visit)?.department?.name ?? (bill.emergencyNumber && 'Emergency')], stay && ['Admitted', fmtDateTime(stay.admissionDate)], stay && ['Discharged', stay.dischargeDate ? fmtDateTime(stay.dischargeDate) : 'Still admitted'],
    ['Bill date', fmtDateTime(bill.finalizedAt ?? bill.billDate)], ['Payer', bill.payer],
  ];
};

export function printInvoice({ bill, items, payments, insuranceCase }) {
  const lines = items.filter(i => i.active !== false);
  const groups = [...new Set(lines.map(i => i.serviceCategory))].sort((a, b) => (CATEGORIES.indexOf(a) + 99) % 99 - (CATEGORIES.indexOf(b) + 99) % 99);
  const sum = list => list.reduce((all, i) => all + Number(i.netAmount || 0), 0);
  const insurer = payments.filter(p => ['INSURANCE', 'TDS'].includes(p.kind)).reduce((all, p) => all + Number(p.amount), 0);
  const balance = balanceOf(bill);
  const draft = bill.stage !== 'FINALIZED';
  const extra = [['Discount', 'discount'], ['Tax', 'tax']].filter(([, key]) => lines.some(i => Number(i[key])));  // empty columns are not printed
  printDocument({
    title: bill.status === 'CANCELLED' ? 'Cancelled bill' : draft ? 'Interim bill' : bill.billType === 'IPD' ? 'Final bill' : 'Bill', number: bill.billNumber, facts: [...billFacts(bill), insuranceCase && ['Insurance', [insuranceCase.payer?.payerName, insuranceCase.caseNumber].filter(Boolean).join(' · ')]],
    body: html`<table><thead><tr><th>Date</th><th>Description</th><th class="n">Qty</th><th class="n">Rate</th>${extra.map(([label]) => html`<th class="n">${label}</th>`)}<th class="n">Amount</th></tr></thead><tbody>
      ${groups.map(g => { const own = lines.filter(i => i.serviceCategory === g); return html`<tr class="group"><td colspan="${4 + extra.length}">${g}</td><td class="n">${moneyExact(sum(own))}</td></tr>
        ${own.map(i => html`<tr><td>${fmtDate(i.serviceDate)}</td><td>${i.serviceName}</td><td class="n">${i.quantity}</td><td class="n">${moneyExact(i.unitCost)}</td>${extra.map(([, key]) => html`<td class="n">${Number(i[key]) ? moneyExact(i[key]) : ''}</td>`)}<td class="n">${moneyExact(i.netAmount)}</td></tr>`)}`; })}
      </tbody></table>
      <table class="totals"><tbody>
        <tr><td>Total of charges</td><td class="n">${moneyExact(bill.subtotal)}</td></tr>
        ${Number(bill.discount) > 0 && html`<tr><td>Discount and concession</td><td class="n">−${moneyExact(bill.discount)}</td></tr>`}
        ${Number(bill.tax) > 0 && html`<tr><td>Tax</td><td class="n">${moneyExact(bill.tax)}</td></tr>`}
        <tr class="big"><td>Net amount</td><td class="n">${moneyExact(bill.netAmount)}</td></tr>
        ${Number(bill.insuranceAmount) > 0 && html`<tr><td>${draft ? 'Approved by insurer' : 'Insurer’s share'}</td><td class="n">${moneyExact(bill.insuranceAmount)}</td></tr>`}
        ${insurer > 0 && html`<tr><td>Received from insurer (with TDS)</td><td class="n">${moneyExact(insurer)}</td></tr>`}
        <tr><td>Patient’s share</td><td class="n">${moneyExact(bill.patientPayable)}</td></tr>
        <tr><td>Paid by patient</td><td class="n">${moneyExact(bill.patientPaid)}</td></tr>
        <tr class="big"><td>${balance.label}</td><td class="n">${moneyExact(balance.amount)}</td></tr>
      </tbody></table>
      <p style="margin-top:8px"><strong>Net amount in words:</strong> ${moneyInWords(bill.netAmount)}</p>
      ${payments.length > 0 && html`<h2>Payments</h2><table><thead><tr><th>Receipt</th><th>Date</th><th>Type</th><th>Mode</th><th>Reference</th><th class="n">Amount</th></tr></thead><tbody>${payments.map(p => html`<tr><td>${p.receiptNumber}</td><td>${fmtDateTime(p.paidAt)}</td><td>${KIND[p.kind]?.label ?? words(p.kind)}</td><td>${p.mode ? words(p.mode) : ''}</td><td>${p.reference}</td><td class="n">${p.kind === 'REFUND' ? '−' : ''}${moneyExact(p.amount)}</td></tr>`)}</tbody></table>`}`,
    signatures: ['Patient or attendant', 'Cashier', 'Authorised signatory'],
    foot: draft ? 'Interim bill: more charges may be added until the bill is finalized.' : undefined,
  });
}

export function printReceipt(p, { patientName, mrn, billNumber }) {
  const refund = p.kind === 'REFUND';
  printDocument({
    title: refund ? 'Refund voucher' : p.kind === 'ADVANCE' ? 'Advance receipt' : 'Payment receipt', number: p.receiptNumber,
    facts: [['Patient', patientName], ['MRN', mrn], ['Bill', billNumber], ['Date', fmtDateTime(p.paidAt)], ['Mode', p.mode && words(p.mode)], ['Reference', p.reference]],
    body: html`<table class="totals" style="margin-left:0;width:100%"><tbody><tr class="big"><td>${refund ? 'Amount refunded' : 'Amount received'}</td><td class="n" style="font-size:18px">${moneyExact(p.amount)}</td></tr></tbody></table>
      <p style="margin-top:8px">${moneyInWords(p.amount)}</p>${p.remarks && html`<p style="margin-top:8px"><strong>Remarks:</strong> ${p.remarks}</p>`}`,
    signatures: [refund ? 'Received by' : 'Paid by', `Cashier: ${p.receivedBy ?? ''}`],
  });
}
