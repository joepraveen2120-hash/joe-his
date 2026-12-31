// The forms of the inventory: items, purchase, batches, movements, audits, vendors and categories.
import { useState } from 'react';
import { Button, Note } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { useSave } from '../../components/module/hooks';
import { fmtDate, isoDate, moneyExact, options, unique } from '../../components/module/format';
import { CATEGORIES, KINDS, PRIORITIES, STORES, UNITS, USES, cameOf, daysLeft, inUse, itemOption, left, signed, purposeOf, wanted } from './stockData';

const whole = { type: 'number', step: 1, check: v => (/^\d+$/.test(v) ? null : 'Enter a whole number') };
const percent = { type: 'number', min: 0, max: 100, unit: '%' };
const amount = { ...whole, min: 1, required: true };
const itemField = (items, more) => ({ name: 'itemId', label: 'Item', type: 'combo', numeric: true, required: true, placeholder: 'Name or code', options: items.filter(inUse).map(itemOption), ...more });
const byId = (list, id) => list.find(x => String(x.id) === String(id));
const text = value => (value === null || value === undefined ? '' : String(value));

/** Saves a form and closes it. url: where a new one goes; id: the one that is changed. */
function useSend(url, id, name, onSaved) {
  const { busy, save } = useSave();
  const send = async (body, refused) => {
    const done = await save(id ? 'put' : 'post', id ? `${url}/${id}` : url, body, `${name} ${id ? 'changed' : 'added'}`, refused);
    if (done) onSaved(done);
    return done;
  };
  return { busy, send };
}

/** What the server has to know before it can save this form. The question stands until something in the form is changed. */
function useQuestion() {
  const [asked, setAsked] = useState(null);
  const hear = (values, body) => data => { if (data?.question) setAsked({ about: data.question, text: data.message, body, values: JSON.stringify(values) }); return !!data?.question; };
  return [values => (asked?.values === JSON.stringify(values) ? asked : null), hear];
}
const Question = ({ children }) => <div role="alert" style={{ marginTop: 18 }}><Note tone="orange">{children}</Note></div>;

// ── Items, categories, vendors ──

export function ItemForm({ item, categories, onClose, onSaved }) {
  const { busy, send } = useSend('/inventory/items', item?.id, 'Item', onSaved), [asked, hear] = useQuestion();
  const order = (v, low, high, text) => (v[low] !== '' && v[high] !== '' && Number(v[high]) < Number(v[low]) ? text : null);
  return (
    <FormDialog title={item ? item.itemName : 'New item'} sub={item && `${item.itemCode}, ${left(item)} in stock. The stock changes through GRNs, movements and audits.`} width={860} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel={item ? 'Save changes' : 'Add item'}
      initial={item ?? { status: 'ACTIVE' }} change={(v, name) => (name === 'itemCode' ? { itemCode: v.itemCode.toUpperCase() } : null)} onSubmit={(body, values) => send({ ...body, itemCode: body.itemCode ?? item?.itemCode }, hear(values))}
      fields={[
        ...(item ? [] : [{ name: 'itemCode', label: 'Code', required: true, maxLength: 30, placeholder: 'GLOVE-M', hint: 'A medicine keeps its pharmacy code' }]), { name: 'itemName', label: 'Name', required: true, maxLength: 150, span: item ? 3 : 2 },
        { name: 'genericName', label: 'Generic name', maxLength: 150 }, { name: 'manufacturer', label: 'Manufacturer', maxLength: 150 }, { name: 'brand', label: 'Brand', maxLength: 150 },
        { name: 'category', label: 'Category', type: 'select', options: unique([...CATEGORIES, ...categories]) }, { name: 'subCategory', label: 'Subcategory', maxLength: 100 }, { name: 'unitOfMeasure', label: 'Unit', maxLength: 50, suggestions: UNITS, placeholder: 'Box, piece, ml' },
        { type: 'heading', label: 'Limits' },
        { name: 'minimumStock', label: 'Lowest stock', ...whole, min: 0 }, { name: 'reorderLevel', label: 'Reorder at', ...whole, min: 0, hint: 'From here on the item runs low' }, { name: 'maximumStock', label: 'Highest stock', ...whole, min: 0, check: (v, all) => whole.check(v) ?? order(all, 'reorderLevel', 'maximumStock', 'Has to be above “Reorder at”') },
        { type: 'heading', label: 'More' },
        { name: 'storageLocation', label: 'Place', maxLength: 150, placeholder: 'Main Store, shelf 4' }, { name: 'hsnCode', label: 'HSN code', maxLength: 30 }, { name: 'gstPercentage', label: 'GST', ...percent },
        { name: 'status', label: 'State', type: 'select', required: true, options: options(['ACTIVE', 'INACTIVE', 'DISCONTINUED']) },
      ]} extra={v => asked(v) && <Question>{asked(v).text}</Question>} />
  );
}

export function CategoryForm({ category, onClose, onSaved }) {
  const { busy, send } = useSend('/inventory/categories', category?.id, 'Category', onSaved);
  return (
    <FormDialog title={category ? category.categoryName : 'New category'} sub={category?.categoryCode} width={620} columns={2} busy={busy} onClose={onClose} onSubmit={body => send({ ...body, categoryCode: body.categoryCode ?? category?.categoryCode })} submitTone="primary" submitLabel={category ? 'Save changes' : 'Add category'} initial={category ?? { status: 'ACTIVE' }}
      fields={[
        ...(category ? [] : [{ name: 'categoryCode', label: 'Code', required: true, maxLength: 20 }]), { name: 'categoryName', label: 'Name', required: true, maxLength: 100, hint: category ? 'Items that have the old name keep it' : undefined }, { name: 'status', label: 'State', type: 'select', required: true, options: options(['ACTIVE', 'INACTIVE']) },
        { name: 'description', label: 'Description', maxLength: 255, span: 'all' },
      ]} />
  );
}

export function VendorForm({ vendor, onClose, onSaved }) {
  const { busy, send } = useSend('/inventory/vendors', vendor?.id, 'Vendor', onSaved);
  return (
    <FormDialog title={vendor ? vendor.vendorName : 'New vendor'} sub={vendor?.vendorCode} width={860} columns={3} busy={busy} onClose={onClose} onSubmit={body => send({ ...body, vendorCode: body.vendorCode ?? vendor?.vendorCode })} submitTone="primary" submitLabel={vendor ? 'Save changes' : 'Add vendor'} initial={vendor ?? { status: 'ACTIVE' }}
      fields={[
        ...(vendor ? [] : [{ name: 'vendorCode', label: 'Code', required: true, maxLength: 20 }]), { name: 'vendorName', label: 'Name', required: true, maxLength: 150, span: vendor ? 3 : 2 },
        { name: 'contactPerson', label: 'Contact person', maxLength: 100 }, { name: 'phoneNumber', label: 'Phone', maxLength: 20 }, { name: 'email', label: 'Email', maxLength: 100, check: v => (/^\S+@\S+\.\S+$/.test(v) ? null : 'This is not an email address') },
        { name: 'address', label: 'Address', maxLength: 500, span: 'all' },
        { name: 'gstNumber', label: 'GST number', maxLength: 30 }, { name: 'panNumber', label: 'PAN number', maxLength: 20 }, { name: 'paymentTerms', label: 'Payment terms', maxLength: 100, placeholder: '30 days' },
        { name: 'status', label: 'State', type: 'select', required: true, options: options(['ACTIVE', 'INACTIVE']) },
      ]} />
  );
}

// ── Purchase ──

/** item: the one that runs low */
export function RequestForm({ item, items, places, me, onClose, onSaved }) {
  const { busy, send } = useSend('/inventory/purchase-requisitions', null, 'Requisition', onSaved);
  return (
    <FormDialog title="New requisition" sub={item && `${item.itemName}: ${left(item)} in stock, reorder at ${item.reorderLevel ?? 0}`} width={760} columns={3} busy={busy} onClose={onClose} onSubmit={body => send(body)} submitTone="primary" submitLabel="Save requisition"
      initial={{ itemId: item?.id, quantity: item ? wanted(item) : '', department: item ? 'Main Store' : '', requestedBy: me, priority: item ? 'HIGH' : 'NORMAL' }}
      fields={[
        itemField(items, { span: 2 }), { name: 'quantity', label: 'Quantity', ...amount, hint: item?.maximumStock ? `Highest stock ${item.maximumStock}` : undefined },
        { name: 'department', label: 'For', type: 'combo', free: true, required: true, options: places, placeholder: 'Department' }, { name: 'requestedBy', label: 'Requested by', required: true, maxLength: 100 },
        { name: 'priority', label: 'Priority', type: 'choice', required: true, options: options(PRIORITIES) }, { name: 'remarks', label: 'Remarks', maxLength: 500, span: 'all' },
      ]} />
  );
}

/** request: the approved requisition it is made from; requests: the others that wait for an order */
export function OrderForm({ request, requests, vendors, items, onClose, onSaved }) {
  const { busy, send } = useSend('/inventory/purchase-orders', null, 'Order', onSaved), from = r => ({ itemId: text(r.item?.id), quantity: text(r.quantity) });
  const total = v => (Number(v.quantity) > 0 && Number(v.rate) > 0 ? v.quantity * v.rate * (1 + (v.taxPercent || 0) / 100) * (1 - (v.discountPercent || 0) / 100) : null);
  return (
    <FormDialog title="New order" sub={request && `From requisition ${request.prNumber}, ${request.department || request.requestedBy || ''}`} width={860} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save order"
      initial={{ ...(request && from(request)), taxPercent: 0, discountPercent: 0 }} change={(v, name) => (name === 'prId' && v.prId ? from(byId(requests, v.prId)) : null)} onSubmit={body => send({ ...body, prId: request?.id ?? body.prId, taxPercent: body.taxPercent ?? 0, discountPercent: body.discountPercent ?? 0 })}
      fields={[
        ...(!request && requests.length ? [{ name: 'prId', label: 'From requisition', type: 'select', numeric: true, placeholder: 'None', span: 'all', options: requests.map(r => ({ value: r.id, label: `${r.prNumber}: ${r.quantity ?? ''} ${r.item?.itemName ?? ''}` })) }] : []),
        { name: 'vendorId', label: 'Vendor', type: 'combo', numeric: true, required: true, span: 2, options: vendors.filter(s => s.status === 'ACTIVE').map(s => ({ value: s.id, label: s.vendorName, detail: [s.vendorCode, s.paymentTerms].filter(Boolean).join(' · ') })) }, { name: 'expectedDeliveryDate', label: 'Expected', type: 'date', min: isoDate() },
        itemField(items, { span: 2 }), { name: 'quantity', label: 'Quantity', ...amount },
        { name: 'rate', label: 'Price for one', type: 'number', min: 0, unit: '₹' }, { name: 'taxPercent', label: 'Tax', ...percent }, { name: 'discountPercent', label: 'Discount', ...percent },
      ]} extra={v => total(v) !== null && <div className="pair" style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line)' }}><span>Total</span><strong style={{ fontSize: 18 }}>{moneyExact(total(v))}</strong></div>} />
  );
}

/** order: the one that has come; orders: all that are on the way */
export function DeliveryForm({ order, orders, deliveries, vendors, items, onClose, onSaved }) {
  const { busy, send } = useSend('/inventory/grn', null, 'GRN', onSaved), [asked, hear] = useQuestion();
  const from = o => ({ vendorId: text(o.vendor?.id), itemId: text(o.item?.id), receivedQuantity: text(Math.max(1, (o.quantity ?? 0) - cameOf(o, deliveries))) });
  const take = (body, values) => send({ ...body, rejectedQuantity: body.rejectedQuantity ?? 0, acceptedQuantity: body.receivedQuantity - (body.rejectedQuantity ?? 0) }, hear(values, body));
  // Answers add up: after "the same goods" the server may still ask about the expiry date
  const answer = async (question, values, more) => { if (await take({ ...question.body, ...more }, values)) onClose(); };
  const good = v => (/^\d+$/.test(v.receivedQuantity) && /^\d*$/.test(v.rejectedQuantity) ? v.receivedQuantity - (v.rejectedQuantity || 0) : null), chosen = v => !!v.poId;
  return (
    <FormDialog title="New GRN" sub={order && `For order ${order.poNumber}, ${order.quantity ?? 0} ordered${cameOf(order, deliveries) ? `, ${cameOf(order, deliveries)} came before` : ''}`} width={860} columns={3} busy={busy} onClose={onClose} submitTone="primary" submitLabel="Save GRN"
      initial={{ poId: order?.id, ...(order && from(order)), rejectedQuantity: 0 }} change={(v, name) => (name === 'poId' && v.poId ? from(byId(orders, v.poId)) : null)} onSubmit={(body, values) => take(body, values)}
      fields={[
        { name: 'poId', label: 'Order', type: 'select', numeric: true, placeholder: 'Without an order', span: 'all', options: orders.map(o => ({ value: o.id, label: `${o.poNumber}: ${o.quantity ?? ''} ${o.item?.itemName ?? ''}${o.vendor ? `, ${o.vendor.vendorName}` : ''}` })) },
        itemField(items, { span: 2, disabled: chosen }), { name: 'vendorId', label: 'Vendor', type: 'combo', numeric: true, disabled: v => chosen(v) && !!v.vendorId, options: vendors.map(s => ({ value: s.id, label: s.vendorName, detail: s.vendorCode })) },
        { name: 'receivedQuantity', label: 'Received', ...amount }, { name: 'rejectedQuantity', label: 'Of these rejected', ...whole, min: 0, max: v => v.receivedQuantity, hint: v => (good(v) >= 0 && good(v) !== null ? `${good(v)} go into the stock` : undefined) }, { name: 'batchNumber', label: 'Batch', maxLength: 50 },
        { name: 'manufacturingDate', label: 'Made on', type: 'date', max: isoDate() }, { name: 'expiryDate', label: 'Expires', type: 'date', min: v => v.manufacturingDate, check: (day, v) => (day < isoDate() && good(v) > 0 ? 'These goods have expired. Reject them.' : null) },
        { name: 'remarks', label: 'Remarks', maxLength: 500, span: 'all' },
      ]} extra={v => asked(v) && (
        <Question>
          <strong style={{ display: 'block' }}>{asked(v).text}</strong>
          {asked(v).about === 'expiry' ? 'Correct the date above, or save it when it is printed like this.' : 'If yes, they are counted once, with what was accepted. If no, what was accepted is added to the stock.'}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            {asked(v).about === 'expiry' ? <Button small busy={busy} onClick={() => answer(asked(v), v, { expiryChecked: true })}>{fmtDate(v.expiryDate)} is right</Button> : (
              <><Button small busy={busy} onClick={() => answer(asked(v), v, { sameGoods: true })}>Yes, the same goods</Button><Button small disabled={busy} onClick={() => answer(asked(v), v, { sameGoods: false })}>No, another delivery</Button></>
            )}
          </div>
        </Question>
      )} />
  );
}

// ── Batches ──

export function BatchForm({ items, onClose, onSaved }) {
  const { busy, send } = useSend('/inventory/batches', null, 'Batch', onSaved);
  return (
    <FormDialog title="New batch" sub="For goods that came without a GRN. A GRN puts its batch on this list itself." width={860} columns={3} busy={busy} onClose={onClose} onSubmit={body => send(body)} submitTone="primary" submitLabel="Add batch"
      fields={[
        itemField(items, { span: 2 }), { name: 'batchNumber', label: 'Batch', required: true, maxLength: 50 },
        { name: 'quantityAvailable', label: 'Quantity', ...amount }, { name: 'manufacturingDate', label: 'Made on', type: 'date', max: isoDate() }, { name: 'expiryDate', label: 'Expires', type: 'date', min: v => v.manufacturingDate },
        { name: 'purchaseCost', label: 'Bought at', type: 'number', min: 0, unit: '₹' }, { name: 'sellingCost', label: 'Sold at', type: 'number', min: 0, unit: '₹' },
      ]} />
  );
}

/** What is left of a batch leaves the stock */
export function TakeOutForm({ batch, onClose, onSaved }) {
  const { busy, save } = useSave(), there = left(batch.item), days = daysLeft(batch);
  const send = async body => { const done = await save('post', `/inventory/batches/${batch.id}/take-out`, body, 'The batch is taken out of the stock'); if (done) onSaved(done); return done; };
  return (
    <FormDialog title="Take out this batch" sub={`${batch.item?.itemName}, batch ${batch.batchNumber}${batch.expiryDate ? `, ${days < 0 ? 'expired' : 'expires'} ${fmtDate(batch.expiryDate)}` : ''}`} width={520} columns={1} busy={busy} onClose={onClose} onSubmit={send} submitTone="danger" submitLabel="Take out"
      initial={{ quantity: Math.min(there, batch.quantityAvailable ?? 0), remarks: days !== null && days < 0 ? 'Expired' : '' }}
      fields={[
        { name: 'quantity', label: 'How many are left of it', ...whole, min: 0, max: there, required: true, hint: `${batch.quantityAvailable ?? 0} came in, and the item has ${there} in stock. Count what is on the shelf.` },
        { name: 'remarks', label: 'Reason', maxLength: 200 },
      ]} />
  );
}

// ── Movements and audits ──

/** kind: when it is given, the form is for this one only */
export function MovementForm({ kind, items, batches, places, me, onClose, onSaved }) {
  const { busy, save } = useSave(), is = (...kinds) => v => kinds.includes(v.kind), there = v => left(byId(items, v.itemId));
  const send = async ({ itemId, quantity, department, batchNumber, by, remarks, reason, consumptionType, patientReference, sourceLocation, destinationLocation }, { kind: k }) => {
    const body = {
      issue: { itemId, quantity, department, batchNumber, issuedBy: by, remarks }, use: { itemId, quantityUsed: quantity, department, consumptionType, patientReference, remarks },
      back: { itemId, quantity, batchNumber, reason, returnedBy: by }, move: { itemId, quantity, batchNumber, sourceLocation, destinationLocation, transferredBy: by, remarks },
    }[k];
    const done = await save('post', KINDS[k].url, body, { issue: 'The issue is saved', use: 'The consumption is saved', back: 'The return is saved', move: 'The transfer is saved' }[k]);
    if (done) onSaved(done);
    return done;
  };
  return (
    <FormDialog title={KINDS[kind]?.act ?? 'New movement'} sub={KINDS[kind]?.detail.replace(/^./, c => c.toUpperCase())} width={860} columns={3} busy={busy} onClose={onClose} onSubmit={send} submitTone="primary" submitLabel={kind ? 'Save' : 'Save movement'} initial={{ kind: kind ?? 'issue', by: me }}
      fields={[
        { name: 'kind', label: 'What happens', type: 'choice', tiles: true, required: true, show: () => !kind, options: Object.entries(KINDS).map(([value, k]) => ({ value, label: k.ask, detail: k.detail })) },
        itemField(items, { span: 2 }),
        { name: 'quantity', label: 'Quantity', ...amount, check: (n, v) => whole.check(n) ?? (v.kind !== 'back' && v.itemId && Number(n) > there(v) ? `Only ${there(v)} in stock` : null), hint: v => v.itemId && (v.kind === 'move' ? `${there(v)} in stock. A transfer does not change that number.` : `${there(v)} in stock`) },
        { name: 'department', label: 'Department', type: 'combo', free: true, options: places, required: is('issue'), show: is('issue', 'use') },
        { name: 'consumptionType', label: 'Used for', type: 'select', options: USES.map(value => ({ value, label: purposeOf(value) })), show: is('use') }, { name: 'patientReference', label: 'Patient', maxLength: 100, placeholder: 'Name or MRN', show: is('use') },
        { name: 'sourceLocation', label: 'From', type: 'select', options: STORES, required: true, show: is('move') }, { name: 'destinationLocation', label: 'To', type: 'select', options: STORES, required: true, show: is('move'), check: (to, v) => (to === v.sourceLocation ? 'Choose another store' : null) },
        { name: 'batchNumber', label: 'Batch', maxLength: 50, suggestions: v => unique(batches.filter(b => b.status === 'ACTIVE' && String(b.item?.id) === v.itemId).map(b => b.batchNumber)), show: is('issue', 'back', 'move') },
        { name: 'reason', label: 'Why it comes back', maxLength: 500, show: is('back') }, { name: 'by', label: v => KINDS[v.kind].by, maxLength: 100, show: is('issue', 'back', 'move') },
        { name: 'remarks', label: 'Remarks', maxLength: 500, span: 'all', show: is('issue', 'use', 'move') },
      ]} />
  );
}

export function CountForm({ items, me, onClose, onSaved }) {
  const { busy, save } = useSave();
  const send = async body => {
    const done = await save('post', '/inventory/audits', { ...body, systemQuantity: left(byId(items, body.itemId)) }, c => (c.difference ? `Audit saved. The difference is ${signed(c.difference)}.` : 'Audit saved. The list is right.'));
    if (done) onSaved(done);
    return done;
  };
  return (
    <FormDialog title="New audit" width={620} columns={2} busy={busy} onClose={onClose} onSubmit={send} submitTone="primary" submitLabel="Save audit" initial={{ auditedBy: me }}
      fields={[
        itemField(items, { span: 'all' }), { name: 'physicalQuantity', label: 'Counted', ...whole, min: 0, required: true, hint: v => v.itemId && `The list says ${left(byId(items, v.itemId))}` }, { name: 'auditedBy', label: 'Counted by', required: true, maxLength: 100 },
        { name: 'remarks', label: 'Remarks', maxLength: 500, span: 'all' },
      ]} />
  );
}
