// Purchase: a requisition is approved, ordered, sent to the vendor, and comes with a goods receipt note (GRN).
import { useState } from 'react';
import { CheckCheck, PackageCheck, Plus, Printer, X } from 'lucide-react';
import { Badge, Button, DataTable, ListHeader, Modal, Parts, StatStrip, Two } from '../../components/module/ui';
import { useLoad, useSave } from '../../components/module/hooks';
import { daysFromNow, fmtDate, matches, moneyExact, words } from '../../components/module/format';
import { printDocument } from '../../components/module/print';
import { DeliveryForm, OrderForm, RequestForm } from './StockForms';
import { STEPS, cameOf, isLate, left, orderPaper, orderState, requestState } from './stockData';

const NEW = { '': ['request', 'New requisition'], requests: ['request', 'New requisition'], orders: ['order', 'New order'], deliveries: ['delivery', 'New GRN'] };
const PARTS = [['', 'To Do'], ['requests', 'Purchase Requisition'], ['orders', 'Purchase Orders'], ['deliveries', 'GRN']];
const Item = ({ item }) => <Two top={<strong>{item?.itemName ?? '—'}</strong>} bottom={item?.itemCode} />;
const itemColumn = { label: 'Item', minWidth: 170, render: x => <Item item={x.item} /> };

export default function Buying({ items, requests, orders, deliveries, work, lists, place, round, again, tabs, may, me, places }) {
  const { busy, save } = useSave(), vendors = useLoad('/inventory/vendors', null, round).data ?? [];
  const view = NEW[place.param('view')] ? place.param('view') : '', step = place.param('step') || '';
  const [search, setSearch] = useState(''), [form, setForm] = useState(null), [ask, setAsk] = useState(null);
  const [what, name] = NEW[view], list = { '': lists.orders, requests: lists.requests, orders: lists.orders, deliveries: lists.deliveries }[view];
  const month = daysFromNow(-30), came = o => cameOf(o, deliveries), waiting = work.filter(w => w.step === 'order').map(w => w.x), onTheWay = work.filter(w => w.step === 'way').map(w => w.x);
  const fits = x => matches(search, x.item?.itemName, x.item?.itemCode, x.prNumber, x.poNumber, x.grnNumber, x.purchaseOrder?.poNumber, x.vendor?.vendorName, x.department, x.requestedBy, x.batchNumber, x.remarks);
  const turn = async (path, x, state, message) => { const done = await save('patch', `/inventory/${path}/${x.id}/status?status=${state}`, {}, message); if (done) { setAsk(null); again(); } };
  const print = o => <Button square small icon={Printer} title="Print the order" aria-label={`Print order ${o.poNumber}`} onClick={() => printDocument(orderPaper(o))} />;
  const stop = o => <Button square small icon={X} title={came(o) ? 'Close the order' : 'Cancel the order'} aria-label={`${came(o) ? 'Close' : 'Cancel'} order ${o.poNumber}`} onClick={() => setAsk({ o })} />;

  const table = {
    '': {
      rows: work.filter(w => (!step || w.step === step) && fits(w.x)), rowKey: w => w.key, empty: work.length ? 'Nothing fits this search and this step.' : 'Nothing is waiting. New requisitions appear here.',
      columns: [
        { label: 'Item', minWidth: 170, render: w => <Two top={<><strong>{w.item?.itemName ?? '—'}</strong>{['HIGH', 'URGENT'].includes(w.x.priority) && <> <Badge tone={w.x.priority === 'URGENT' ? 'red' : 'orange'}>{words(w.x.priority)}</Badge></>}</>} bottom={w.item?.itemCode} /> },
        { label: 'Quantity', align: 'right', nowrap: true, render: w => <Two top={<strong>{w.x.quantity ?? '—'}</strong>} bottom={w.step === 'way' && came(w.x) ? `${came(w.x)} came` : `${left(w.item)} in stock`} /> },
        { label: 'For or from', render: w => (w.x.prNumber ? <Two top={w.x.department} bottom={w.x.requestedBy} /> : <Two top={w.x.vendor?.vendorName} bottom={w.x.expectedDeliveryDate && <span style={{ color: isLate(w.x) ? 'var(--amb)' : undefined }}>{isLate(w.x) ? 'was expected' : 'expected'} {fmtDate(w.x.expectedDeliveryDate)}</span>} />) },
        { label: 'Since', nowrap: true, render: w => <Two top={fmtDate(w.date)} bottom={w.number} /> },
        { label: 'Step', nowrap: true, render: w => { const [text, tone] = w.x.prNumber ? requestState(w.x, orders) : orderState(w.x, deliveries); return <Badge tone={tone}>{text}</Badge>; } },
      ],
      acts: !may.add && !may.edit ? undefined : ({ step: s, x }) => (
        <>
          {s === 'approve' && may.edit && <><Button small disabled={busy} onClick={() => turn('purchase-requisitions', x, 'APPROVED', 'The requisition is approved')}>Approve</Button><Button small onClick={() => setAsk({ r: x })}>Reject</Button></>}
          {s === 'order' && may.add && <Button small onClick={() => setForm({ what: 'order', from: x })}>Order</Button>}
          {s === 'send' && may.edit && <Button small disabled={busy} onClick={() => turn('purchase-orders', x, 'SENT', 'The order is marked as sent')}>Mark as sent</Button>}
          {s === 'way' && may.add && <Button small onClick={() => setForm({ what: 'delivery', from: x })}>Receive</Button>}
          {x.poNumber && print(x)}{x.poNumber && may.edit && stop(x)}
        </>
      ),
    },
    requests: {
      rows: requests.filter(fits), empty: 'No requisition yet.',
      columns: [
        { label: 'Requisition', nowrap: true, render: r => <Two top={r.prNumber} bottom={fmtDate(r.requestDate)} /> }, itemColumn, { label: 'Quantity', align: 'right', render: r => r.quantity ?? '—' },
        { label: 'For', render: r => <Two top={r.department} bottom={r.requestedBy} /> }, { label: 'Priority', render: r => words(r.priority) }, { label: 'State', nowrap: true, render: r => { const [text, tone] = requestState(r, orders); return <Badge tone={tone}>{text}</Badge>; } }, { label: 'Remarks', render: r => r.remarks || '—' },
      ],
    },
    orders: {
      rows: orders.filter(fits), empty: 'No order yet.', acts: print,
      columns: [
        { label: 'Order', nowrap: true, render: o => <Two top={o.poNumber} bottom={fmtDate(o.poDate)} /> }, { label: 'Vendor', render: o => <Two top={o.vendor?.vendorName} bottom={o.expectedDeliveryDate && `expected ${fmtDate(o.expectedDeliveryDate)}`} /> }, itemColumn,
        { label: 'Quantity', align: 'right', nowrap: true, render: o => <Two top={o.quantity ?? '—'} bottom={came(o) ? `${came(o)} came` : ''} /> },
        { label: 'Price for one', align: 'right', nowrap: true, render: o => <Two top={moneyExact(o.rate)} bottom={[o.taxPercent > 0 && `${o.taxPercent} % tax`, o.discountPercent > 0 && `${o.discountPercent} % off`].filter(Boolean).join(', ')} /> },
        { label: 'Total', align: 'right', nowrap: true, render: o => <strong>{moneyExact(o.totalAmount)}</strong> }, { label: 'State', nowrap: true, render: o => { const [text, tone] = orderState(o, deliveries); return <Badge tone={tone}>{text}</Badge>; } },
      ],
    },
    deliveries: {
      rows: deliveries.filter(fits), empty: 'No GRN yet.',
      columns: [
        { label: 'GRN', nowrap: true, render: d => <Two top={d.grnNumber} bottom={fmtDate(d.receivedDate)} /> }, { label: 'Vendor', render: d => <Two top={d.vendor?.vendorName} bottom={d.purchaseOrder?.poNumber ?? 'without an order'} /> }, itemColumn,
        { label: 'Batch', nowrap: true, render: d => <Two top={d.batchNumber} bottom={d.expiryDate && `expires ${fmtDate(d.expiryDate)}`} /> },
        { label: 'Accepted', align: 'right', nowrap: true, render: d => <Two top={<strong>{d.acceptedQuantity ?? 0}</strong>} bottom={`of ${d.receivedQuantity ?? 0}`} /> },
        { label: 'Rejected', align: 'right', render: d => <span style={{ color: d.rejectedQuantity > 0 ? 'var(--red)' : undefined }}>{d.rejectedQuantity ?? 0}</span> }, { label: 'Remarks', render: d => d.remarks || '—' },
      ],
    },
  }[view];

  return (
    <>
      <ListHeader title="Inventory" sub="From the requisition to the goods receipt" search={search} onSearch={setSearch} placeholder="Search item, number…" onRefresh={again} loading={list.loading}
        tabs={tabs()}>
        {may.add && <Button tone="primary" icon={Plus} onClick={() => setForm({ what })}>{name}</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <Parts label="Purchase" value={view} onChange={v => place.go({ view: v || null, step: null }, true)} items={PARTS.map(([key, label]) => ({ key, label, count: key ? 0 : work.length }))} />
        {!view && (
          <StatStrip chain ready={!!(lists.requests.data && lists.orders.data && lists.deliveries.data)} items={[
            { label: 'All open', value: work.length, icon: CheckCheck, onClick: () => place.go({ step: null }, true), active: !step },
            ...STEPS.map((s, i) => ({ label: s.label, value: work.filter(w => w.step === s.key).length, icon: s.icon, next: i < STEPS.length - 1, onClick: () => place.go({ step: step === s.key ? null : s.key }, true), active: step === s.key })),
            { label: 'Recent GRNs', hint: 'In the last 30 days', value: deliveries.filter(d => d.receivedDate >= month).length, icon: PackageCheck, onClick: () => place.go({ view: 'deliveries', step: null }, true) },
          ]} />
        )}
        <DataTable key={view} {...table} rows={list.data && table.rows} loading={list.loading} error={list.error} onRetry={again} />
      </div>

      {form?.what === 'request' && <RequestForm items={items} places={places} me={me} onClose={() => setForm(null)} onSaved={again} />}
      {form?.what === 'order' && <OrderForm request={form.from} requests={waiting} vendors={vendors} items={items} onClose={() => setForm(null)} onSaved={again} />}
      {form?.what === 'delivery' && <DeliveryForm order={form.from} orders={onTheWay} deliveries={deliveries} vendors={vendors} items={items} onClose={() => setForm(null)} onSaved={again} />}
      {ask?.r && (
        <Modal title="Reject this requisition?" sub={`${ask.r.quantity ?? ''} ${ask.r.item?.itemName ?? ''}, ${ask.r.prNumber}`} width={460} onClose={() => setAsk(null)}
          footer={<><Button onClick={() => setAsk(null)}>Keep it</Button><Button tone="danger" busy={busy} onClick={() => turn('purchase-requisitions', ask.r, 'REJECTED', 'The requisition is rejected')}>Reject the requisition</Button></>}>
          <p style={{ margin: 0 }}>Nothing is ordered for it. {ask.r.requestedBy ? `Please tell ${ask.r.requestedBy}.` : ''}</p>
        </Modal>
      )}
      {ask?.o && (came(ask.o)
        ? (
          <Modal title="Close this order?" sub={`${ask.o.item?.itemName ?? ''}, ${ask.o.poNumber}`} width={460} onClose={() => setAsk(null)}
            footer={<><Button onClick={() => setAsk(null)}>Keep it open</Button><Button tone="danger" busy={busy} onClick={() => turn('purchase-orders', ask.o, 'RECEIVED', 'The order is closed')}>Close the order</Button></>}>
            <p style={{ margin: 0 }}>{came(ask.o)} of {ask.o.quantity} came. Close the order when nothing more is to come.</p>
          </Modal>
        ) : (
          <Modal title="Cancel this order?" sub={`${ask.o.item?.itemName ?? ''}, ${ask.o.poNumber}`} width={460} onClose={() => setAsk(null)}
            footer={<><Button onClick={() => setAsk(null)}>Keep it</Button><Button tone="danger" busy={busy} onClick={() => turn('purchase-orders', ask.o, 'CANCELLED', 'The order is cancelled')}>Cancel the order</Button></>}>
            <p style={{ margin: 0 }}>{ask.o.status === 'SENT' ? `Please tell ${ask.o.vendor?.vendorName ?? 'the vendor'} as well.` : 'The vendor has not got it yet.'}</p>
          </Modal>
        ))}
    </>
  );
}
