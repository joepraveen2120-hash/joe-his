// Steps, kinds and reports of the inventory
import { ArrowLeftRight, ClipboardCheck, PackageMinus, PackageOpen, Send, ShoppingCart, Truck, Undo2 } from 'lucide-react';
import { daysBetween, fmtDate, moneyExact, unique, words } from '../../components/module/format';
import { useLoad } from '../../components/module/hooks';
import { html } from '../../components/module/print';

export const CATEGORIES = ['Medicine', 'Consumables', 'Laboratory Reagents', 'Radiology Supplies', 'Surgical Items', 'Equipment', 'Stationery', 'Housekeeping'];
export const UNITS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Vial', 'Ampoule', 'Bottle', 'Strip', 'Box', 'Bag', 'Roll', 'Pair', 'Piece', 'Unit', 'Kit', 'ml', 'Litre', 'Kg', 'Gram', 'Each', 'Cream', 'Ointment', 'Gel', 'Drops', 'Inhaler', 'Patch', 'Powder', 'Suspension', 'Solution', 'Lotion', 'Spray', 'Suppository'];
const PLACES = ['Pharmacy', 'Laboratory', 'Radiology', 'OT', 'ICU', 'IPD', 'OPD', 'Nursing', 'Emergency', 'Administration'];
/** Where goods can go: the usual places and the departments of the hospital */
export const usePlaces = () => unique(['Main Store', ...PLACES, ...(useLoad('/departments/active').data || []).map(d => d.name)]).map(value => ({ value, label: value }));
export const STORES = ['Main Store', 'Pharmacy', 'Laboratory', 'OT Store', 'ICU Store', 'Radiology Store', 'Ward Store', 'Emergency'];
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
export const USES = ['MEDICINE_DISPENSED', 'LAB_REAGENT', 'OT_CONSUMABLE', 'ICU_SUPPLIES', 'RADIOLOGY', 'GENERAL'];
const USE = { LAB_REAGENT: 'Laboratory reagent', OT_CONSUMABLE: 'OT consumable', ICU_SUPPLIES: 'ICU supplies', EXPIRED: 'Taken out, expired' };
export const purposeOf = code => USE[code] ?? words(code);

// ── Items ──

export const inUse = i => i.status === 'ACTIVE';
export const left = i => i?.currentStock ?? 0;
export const isOut = i => inUse(i) && left(i) <= 0;
/** At or below the number at which it has to be ordered again */
export const isLow = i => inUse(i) && i.reorderLevel !== null && left(i) <= i.reorderLevel;
/** How much to order: up to the highest stock, otherwise three times the reorder level */
export const wanted = i => Math.max(1, (i.maximumStock ?? (i.reorderLevel ?? 0) * 3) - left(i));
export const itemOption = i => ({ value: i.id, label: i.itemName, detail: [i.itemCode, `${left(i)} in stock`, !inUse(i) && words(i.status)].filter(Boolean).join(' · ') });

// ── Purchase: requisition, order, GRN ──

export const STEPS = [
  { key: 'approve', label: 'To approve', icon: ClipboardCheck }, { key: 'order', label: 'To order', icon: ShoppingCart }, { key: 'send', label: 'To send', icon: Send }, { key: 'way', label: 'On the way', icon: Truck },
];
/** How much of an order has come so far */
export const cameOf = (o, deliveries) => deliveries.filter(d => d.purchaseOrder?.id === o.id).reduce((sum, d) => sum + (d.acceptedQuantity ?? 0), 0);
const isOrdered = (r, orders) => r.status === 'ORDERED' || orders.some(o => o.purchaseRequisition?.id === r.id);
const hasCome = (o, deliveries) => o.status === 'RECEIVED' || (o.quantity > 0 && cameOf(o, deliveries) >= o.quantity);

/** [what it is called, tone] */
export const requestState = (r, orders) => (r.status === 'REJECTED' ? ['Rejected', 'red'] : isOrdered(r, orders) ? ['Ordered', 'green'] : r.status === 'APPROVED' ? ['To order', 'blue'] : ['To approve', 'gray']);
export const orderState = (o, deliveries) => (o.status === 'CANCELLED' ? ['Cancelled', 'gray'] : hasCome(o, deliveries) ? ['Received', 'green'] : o.status === 'SENT' ? [cameOf(o, deliveries) ? 'Partly here' : 'On the way', 'blue'] : ['To send', 'gray']);
export const isLate = o => !!o.expectedDeliveryDate && daysBetween(o.expectedDeliveryDate) > 0;

/** What is still to be done: requisitions without an answer or an order, and orders that were not sent or have not come yet. */
export function openWork(requests, orders, deliveries) {
  const of = (step, list) => list.map(x => ({ step, x, key: `${step}${x.id}`, item: x.item, date: x.requestDate ?? x.poDate, number: x.prNumber ?? x.poNumber })).sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.x.id - b.x.id);
  return [
    ...of('approve', requests.filter(r => r.status === 'PENDING')), ...of('order', requests.filter(r => r.status === 'APPROVED' && !isOrdered(r, orders))),
    ...of('send', orders.filter(o => o.status === 'PENDING')), ...of('way', orders.filter(o => o.status === 'SENT' && !hasCome(o, deliveries))),
  ];
}

// ── Batches ──

export const daysLeft = b => (b.expiryDate ? -daysBetween(b.expiryDate) : null);
export const isClosed = b => b.status !== 'ACTIVE';
/** Batches that are still in the stock, by the days they have left */
export const EXPIRY = {
  expired: { label: 'Expired', tone: 'red', fits: b => daysLeft(b) !== null && daysLeft(b) < 0 }, 30: { label: 'Expire within 30 days', tone: 'orange', fits: b => daysLeft(b) !== null && daysLeft(b) >= 0 && daysLeft(b) <= 30 },
  90: { label: 'Expire within 90 days', tone: 'orange', fits: b => daysLeft(b) !== null && daysLeft(b) >= 0 && daysLeft(b) <= 90 }, all: { label: 'All expiry alerts', fits: b => daysLeft(b) !== null && daysLeft(b) <= 90 },
};

// ── What goes out, comes back and moves ──

/** act: the button for a new one; about, place and by: what stands in its list */
export const KINDS = {
  issue: { label: 'Stock Issue', act: 'Issue stock', ask: 'Issue', detail: 'to a department', about: 'What the departments got from the store', place: 'Department', icon: PackageOpen, sign: '−', url: '/inventory/issues', by: 'Issued by', read: x => ({ date: x.issueDate, number: x.issueNumber, amount: x.quantity, where: x.department, by: x.issuedBy, note: x.remarks }) },
  use: { label: 'Consumption', act: 'Record consumption', ask: 'Consumption', detail: 'for a patient or a test', about: 'What was used, where and for whom', place: 'Department', icon: PackageMinus, sign: '−', url: '/inventory/consumption', read: x => ({ date: x.consumptionDate, amount: x.quantityUsed, where: x.department, what: x.consumptionType && purposeOf(x.consumptionType), by: x.patientReference, note: x.remarks }) },
  back: { label: 'Stock Return', act: 'Return stock', ask: 'Return', detail: 'back into the store', about: 'What came back into the store, and why', place: 'Reason', icon: Undo2, sign: '+', url: '/inventory/returns', by: 'Returned by', read: x => ({ date: x.returnDate, number: x.returnNumber, amount: x.quantity, where: x.reason, by: x.returnedBy }) },
  move: { label: 'Stock Transfer', act: 'Transfer stock', ask: 'Transfer', detail: 'from store to store', about: 'What went from one store to another', place: 'From and to', icon: ArrowLeftRight, sign: '', url: '/inventory/transfers', by: 'Transferred by', read: x => ({ date: x.transferDate, number: x.transferNumber, amount: x.quantity, where: [x.sourceLocation, x.destinationLocation].filter(Boolean).join(' → '), by: x.transferredBy, note: x.remarks }) },
};
/** The four lists as one, the newest first */
export const movementsOf = lists => Object.entries(lists).flatMap(([kind, list]) => (list || []).map(x => ({ kind, key: `${kind}${x.id}`, id: x.id, item: x.item, batch: x.batchNumber, ...KINDS[kind].read(x) }))).sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id);

// ── Audits ──

export const countState = c => (c.status === 'ADJUSTED' ? ['Corrected', 'green'] : c.difference ? ['To correct', 'orange'] : ['Matches', 'green']);
export const isOpenCount = c => c.status === 'PENDING' && !!c.difference;
export const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

// ── Papers and files ──

export const orderPaper = o => ({
  title: 'Purchase order', number: o.poNumber,
  facts: [['Vendor', o.vendor?.vendorName], ['Contact', [o.vendor?.contactPerson, o.vendor?.phoneNumber].filter(Boolean).join(', ')], ['GST number', o.vendor?.gstNumber], ['Date', fmtDate(o.poDate)], ['Delivery wanted by', fmtDate(o.expectedDeliveryDate)], ['Payment', o.vendor?.paymentTerms]],
  body: html`<table><thead><tr><th>Item</th><th>Code</th><th class="n">Quantity</th><th class="n">Rate</th><th class="n">Tax</th><th class="n">Discount</th></tr></thead><tbody>
    <tr><td><b>${o.item?.itemName}</b><br>${[o.item?.genericName, o.item?.manufacturer].filter(Boolean).join(', ')}</td><td>${o.item?.itemCode}</td><td class="n">${[o.quantity, o.item?.unitOfMeasure].filter(Boolean).join(' ')}</td><td class="n">${o.rate !== null && moneyExact(o.rate)}</td><td class="n">${o.taxPercent ?? 0}%</td><td class="n">${o.discountPercent ?? 0}%</td></tr></tbody></table>
    ${o.totalAmount !== null && html`<table class="totals"><tbody><tr class="big"><td>Total</td><td class="n">${moneyExact(o.totalAmount)}</td></tr></tbody></table>`}`,
  signatures: ['Ordered by', 'Approved by'],
});

const named = i => [i?.itemCode, i?.itemName];
/** The tables that can be saved as files: { key, name, what, heads, rows } */
export const reportsOf = ({ items, batches, deliveries, orders, issues, used, returns, counts }) => [
  { key: 'stock', name: 'Stock Availability', what: 'Every item with its stock and limits', heads: ['Item code', 'Item name', 'Category', 'Unit', 'In stock', 'Lowest', 'Highest', 'Reorder at', 'Place', 'State'], rows: items.map(i => [...named(i), i.category, i.unitOfMeasure, left(i), i.minimumStock, i.maximumStock, i.reorderLevel, i.storageLocation, words(i.status)]) },
  { key: 'reorder', name: 'Reorder Report', what: 'Items at or below their reorder level', heads: ['Item code', 'Item name', 'In stock', 'Reorder at', 'Suggested order'], rows: items.filter(isLow).map(i => [...named(i), left(i), i.reorderLevel, wanted(i)]) },
  { key: 'expiry', name: 'Expiry Report', what: 'Batches that have expired or expire within 90 days', heads: ['Item code', 'Item name', 'Batch', 'Expires', 'Days left', 'Quantity'], rows: batches.filter(b => !isClosed(b) && daysLeft(b) !== null && daysLeft(b) <= 90).map(b => [...named(b.item), b.batchNumber, b.expiryDate, daysLeft(b), b.quantityAvailable ?? 0]) },
  { key: 'orders', name: 'Purchase Order Report', what: 'Purchase orders with price and state', heads: ['Number', 'Date', 'Vendor', 'Item code', 'Item name', 'Quantity', 'Rate', 'Tax %', 'Discount %', 'Total', 'Expected', 'State'], rows: orders.map(o => [o.poNumber, o.poDate, o.vendor?.vendorName, ...named(o.item), o.quantity, o.rate, o.taxPercent, o.discountPercent, o.totalAmount, o.expectedDeliveryDate, orderState(o, deliveries)[0]]) },
  { key: 'deliveries', name: 'GRN Report', what: 'What came, what was accepted and what was rejected', heads: ['Number', 'Date', 'Vendor', 'Order', 'Item code', 'Item name', 'Batch', 'Expires', 'Received', 'Accepted', 'Rejected'], rows: deliveries.map(d => [d.grnNumber, d.receivedDate, d.vendor?.vendorName, d.purchaseOrder?.poNumber, ...named(d.item), d.batchNumber, d.expiryDate, d.receivedQuantity ?? 0, d.acceptedQuantity ?? 0, d.rejectedQuantity ?? 0]) },
  { key: 'issues', name: 'Issue Report', what: 'What the departments got from the store', heads: ['Number', 'Date', 'Department', 'Item code', 'Item name', 'Batch', 'Quantity', 'Issued by'], rows: issues.map(x => [x.issueNumber, x.issueDate, x.department, ...named(x.item), x.batchNumber, x.quantity ?? 0, x.issuedBy]) },
  { key: 'use', name: 'Consumption Report', what: 'What was used, where and for whom', heads: ['Date', 'Department', 'Item code', 'Item name', 'Quantity', 'Used for', 'Patient', 'Remarks'], rows: used.map(x => [x.consumptionDate, x.department, ...named(x.item), x.quantityUsed ?? 0, x.consumptionType && purposeOf(x.consumptionType), x.patientReference, x.remarks]) },
  { key: 'returns', name: 'Return Report', what: 'What came back into the store, and why', heads: ['Number', 'Date', 'Item code', 'Item name', 'Batch', 'Quantity', 'Reason', 'Returned by'], rows: returns.map(x => [x.returnNumber, x.returnDate, ...named(x.item), x.batchNumber, x.quantity ?? 0, x.reason, x.returnedBy]) },
  { key: 'counts', name: 'Audit Report', what: 'Counted stock against the list', heads: ['Date', 'Item code', 'Item name', 'In the list', 'Counted', 'Difference', 'Counted by', 'State'], rows: counts.map(c => [c.auditDate, ...named(c.item), c.systemQuantity ?? 0, c.physicalQuantity ?? 0, c.difference ?? 0, c.auditedBy, countState(c)[0]]) },
];
