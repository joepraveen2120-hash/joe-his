// The other tabs of the inventory: stock (batches, movements, audits), vendors, categories and reports.
import { useMemo, useState } from 'react';
import { CalendarClock, CalendarX, CheckCheck, ClipboardCheck, ClipboardX, Download, Layers, Pencil, Plus, Truck } from 'lucide-react';
import { Badge, Button, DataTable, DateRange, ListHeader, Modal, Note, Pick, StatStrip, Two } from '../../components/module/ui';
import { useLoad, useSave } from '../../components/module/hooks';
import { saveTable } from '../../components/module/csv';
import { daysFromNow, fmtDate, inDates, isoDate, matches, money, plural, words } from '../../components/module/format';
import { BatchForm, CategoryForm, CountForm, MovementForm, TakeOutForm, VendorForm } from './StockForms';
import { EXPIRY, KINDS, countState, daysLeft, isClosed, isOpenCount, left, movementsOf, reportsOf, signed } from './stockData';

const itemColumn = { label: 'Item', minWidth: 170, render: x => <Two top={<strong>{x.item?.itemName ?? '—'}</strong>} bottom={x.item?.itemCode} /> };

// ─── Batches ─────────────────────────────────────────────────────────────────

const LEFT = days => (days < 0 ? `${plural(-days, 'day')} ago` : days === 0 ? 'today' : `in ${plural(days, 'day')}`);

/** All batches, or with expiry in the address the ones that need somebody's eye */
export function Batches({ batches, items, lists, place, round, again, tabs, parts, may }) {
  const missing = useLoad('/inventory/batches/missing', null, round), { busy, save } = useSave(), old = missing.data?.length ?? 0;
  const [search, setSearch] = useState(''), [gone, setGone] = useState(false), [form, setForm] = useState(null);
  const chosen = EXPIRY[place.param('expiry')] ? place.param('expiry') : '', here = batches.filter(b => !isClosed(b));
  // What expires first stands first; batches without a date come last
  const rows = (gone ? batches : here).filter(b => (!chosen || (EXPIRY[chosen].fits(b) && !isClosed(b))) && matches(search, b.item?.itemName, b.item?.itemCode, b.batchNumber)).sort((a, b) => String(a.expiryDate ?? '9').localeCompare(String(b.expiryDate ?? '9')) || a.id - b.id);
  const addOld = async () => { if (await save('post', '/inventory/batches/missing', null, d => `${plural(d.added, 'GRN is', 'GRNs are')} on the list now`)) again(); };
  const colour = b => (isClosed(b) || daysLeft(b) > 90 ? undefined : daysLeft(b) <= 30 ? 'var(--red)' : 'var(--amb)');
  return (
    <>
      <ListHeader title="Inventory" sub={chosen ? 'Batches that have expired or expire within 90 days' : 'Batches and when they expire'} search={search} onSearch={setSearch} placeholder="Search item, batch…" onRefresh={again} loading={lists.batches.loading}
        tabs={tabs(!chosen && <label className="key" style={{ fontSize: 14 }}><input type="checkbox" checked={gone} onChange={e => setGone(e.target.checked)} style={{ width: 17, height: 17, margin: 0 }} />Show batches that were taken out</label>)}>
        {may.add && <Button tone="primary" icon={Plus} onClick={() => setForm({ what: 'batch' })}>New batch</Button>}
      </ListHeader>
      <div className="page-body gaps">
        {parts}
        <StatStrip ready={!!lists.batches.data} items={[
          chosen ? { label: EXPIRY.all.label, value: here.filter(EXPIRY.all.fits).length, icon: Layers, onClick: () => place.go({ expiry: 'all' }, true), active: chosen === 'all' } : { label: 'Batches in the stock', value: here.length, icon: Layers, active: true },
          ...['expired', '30', '90'].map(key => ({ label: EXPIRY[key].label, tone: EXPIRY[key].tone, icon: key === 'expired' ? CalendarX : CalendarClock, value: here.filter(EXPIRY[key].fits).length, onClick: () => place.go({ expiry: chosen === key ? 'all' : key }, true), active: chosen === key })),
        ]} />
        {old > 0 && (
          <Note icon={Truck} style={{ margin: 0 }}>
            {plural(old, 'earlier GRN is', 'earlier GRNs are')} not on this list, so nobody is warned before the goods expire. {may.add && <><button type="button" className="link" disabled={busy} onClick={addOld}>Add {old === 1 ? 'it' : 'them'}</button> The stock does not change.</>}
          </Note>
        )}
        <DataTable rows={lists.batches.data && rows} loading={lists.batches.loading} error={lists.batches.error} onRetry={again} empty={chosen && !here.some(EXPIRY.all.fits) ? 'No batch has expired or expires within 90 days.' : here.length ? 'No batch fits.' : 'No batch is entered yet.'}
          acts={may.edit ? b => (isClosed(b) ? null : <Button small onClick={() => setForm({ what: 'out', batch: b })} aria-label={`Take out batch ${b.batchNumber}`}>Take out</Button>) : undefined}
          columns={[
            itemColumn, { label: 'Batch', nowrap: true, render: b => <Two top={<>{b.batchNumber}{isClosed(b) && <> <Badge>Taken out</Badge></>}</>} bottom={b.manufacturingDate && `made ${fmtDate(b.manufacturingDate)}`} /> },
            { label: 'Expires', nowrap: true, render: b => (b.expiryDate ? <Two top={<span style={{ color: colour(b), fontWeight: colour(b) ? 600 : undefined }}>{fmtDate(b.expiryDate)}</span>} bottom={!isClosed(b) && LEFT(daysLeft(b))} /> : '—') },
            { label: 'Came in', align: 'right', nowrap: true, render: b => (isClosed(b) ? '—' : b.quantityAvailable ?? 0) }, { label: 'Item in stock', align: 'right', nowrap: true, render: b => <Two top={left(b.item)} bottom={b.item?.unitOfMeasure} /> },
            { label: 'Price', align: 'right', nowrap: true, render: b => <Two top={b.sellingCost !== null ? money(b.sellingCost) : '—'} bottom={b.purchaseCost !== null && `bought at ${money(b.purchaseCost)}`} /> },
          ]} />
      </div>
      {form?.what === 'batch' && <BatchForm items={items} onClose={() => setForm(null)} onSaved={again} />}
      {form?.what === 'out' && <TakeOutForm batch={form.batch} onClose={() => setForm(null)} onSaved={again} />}
    </>
  );
}

// ─── Movements ───────────────────────────────────────────────────────────────

/** What went out, came back and moved. With a kind in the address only that one. */
export function Movements({ items, batches, place, round, again, tabs, parts, may, me, places }) {
  const [search, setSearch] = useState(''), [dates, setDates] = useState([daysFromNow(-30), isoDate()]), [adding, setAdding] = useState(false);
  const issue = useLoad(KINDS.issue.url, null, round), use = useLoad(KINDS.use.url, null, round), back = useLoad(KINDS.back.url, null, round), move = useLoad(KINDS.move.url, null, round);
  const lists = [issue, use, back, move], ready = lists.every(l => l.data), kind = KINDS[place.param('kind')] ? place.param('kind') : '', is = KINDS[kind];
  const all = useMemo(() => movementsOf({ issue: issue.data, use: use.data, back: back.data, move: move.data }), [issue.data, use.data, back.data, move.data]).filter(m => !kind || m.kind === kind);
  const rows = all.filter(m => inDates(m.date, ...dates) && matches(search, m.item?.itemName, m.item?.itemCode, m.number, m.batch, m.where, m.what, m.by, m.note));
  return (
    <>
      <ListHeader title="Inventory" sub={is?.about ?? 'What went out, came back and moved'} search={search} onSearch={setSearch} placeholder="Search item, place, name…" onRefresh={again} loading={lists.some(l => l.loading)}
        tabs={tabs(<DateRange from={dates[0]} to={dates[1]} onChange={(from, to) => setDates([from, to])} />)}>
        {may.add && <Button tone="primary" icon={Plus} onClick={() => setAdding(true)}>{is?.act ?? 'New movement'}</Button>}
      </ListHeader>
      <div className="page-body gaps">
        {parts}
        <DataTable rows={ready && rows} rowKey={m => m.key} loading={!ready} error={lists.find(l => l.error)?.error} onRetry={again} empty={all.length ? 'Nothing fits this search and these days.' : is ? `${is.label}: nothing yet.` : 'Nothing was moved yet.'}
          columns={[
            { label: 'Date', nowrap: true, render: m => <Two top={fmtDate(m.date)} bottom={m.number} /> }, ...(is ? [] : [{ label: 'Kind', nowrap: true, render: m => KINDS[m.kind].label }]), itemColumn,
            { label: 'Quantity', align: 'right', nowrap: true, render: m => <Two top={<strong>{KINDS[m.kind].sign}{m.amount ?? 0}</strong>} bottom={m.batch && `batch ${m.batch}`} /> },
            { label: is?.place ?? 'Where', render: m => <Two top={m.where} bottom={m.what} /> }, { label: is ? is.by ?? 'Patient' : 'Who', render: m => <Two top={m.by} bottom={m.note} /> },
          ]} />
      </div>
      {adding && <MovementForm kind={kind || undefined} items={items} batches={batches} places={places} me={me} onClose={() => setAdding(false)} onSaved={again} />}
    </>
  );
}

// ─── Audits ──────────────────────────────────────────────────────────────────

const RESULT = { open: { label: 'To correct', icon: ClipboardX, tone: 'orange', fits: isOpenCount }, same: { label: 'Matched', icon: ClipboardCheck, fits: c => !c.difference }, done: { label: 'Corrected', icon: CheckCheck, fits: c => c.status === 'ADJUSTED' && !!c.difference } };

export function Counts({ counts, items, lists, again, tabs, parts, may, me }) {
  const { busy, save } = useSave(), [search, setSearch] = useState(''), [show, setShow] = useState(''), [adding, setAdding] = useState(false), [ask, setAsk] = useState(null);
  const rows = counts.filter(c => (!show || RESULT[show].fits(c)) && matches(search, c.item?.itemName, c.item?.itemCode, c.auditedBy, c.remarks));
  const correct = async () => { if (await save('patch', `/inventory/audits/${ask.id}/adjust`, {}, 'The stock is corrected')) { setAsk(null); again(); } };
  const now = ask && left(items.find(i => i.id === ask.item?.id) ?? ask.item);
  return (
    <>
      <ListHeader title="Inventory" sub="What was counted, against the list" search={search} onSearch={setSearch} placeholder="Search item, name…" onRefresh={again} loading={lists.counts.loading} tabs={tabs()}>
        {may.add && <Button tone="primary" icon={Plus} onClick={() => { lists.items.reload(); setAdding(true); }}>New audit</Button>}
      </ListHeader>
      <div className="page-body gaps">
        {parts}
        <StatStrip ready={!!lists.counts.data} items={[
          { label: 'All audits', value: counts.length, icon: Layers, onClick: () => setShow(''), active: !show },
          ...Object.entries(RESULT).map(([key, { fits, ...r }]) => ({ ...r, value: counts.filter(fits).length, onClick: () => setShow(show === key ? '' : key), active: show === key })),
        ]} />
        <DataTable rows={lists.counts.data && rows} loading={lists.counts.loading} error={lists.counts.error} onRetry={again} empty={counts.length ? 'No audit fits.' : 'Nothing was counted yet.'}
          acts={may.edit ? c => isOpenCount(c) && <Button small onClick={() => setAsk(c)} aria-label={`Correct the stock of ${c.item?.itemName}`}>Correct the stock</Button> : undefined}
          columns={[
            { label: 'Date', nowrap: true, render: c => fmtDate(c.auditDate) }, itemColumn, { label: 'In the list', align: 'right', render: c => c.systemQuantity ?? 0 }, { label: 'Counted', align: 'right', render: c => <strong>{c.physicalQuantity ?? 0}</strong> },
            { label: 'Difference', align: 'right', nowrap: true, render: c => <span style={{ fontWeight: 600, color: c.difference < 0 ? 'var(--red)' : undefined }}>{signed(c.difference ?? 0)}</span> },
            { label: 'State', nowrap: true, render: c => { const [text, tone] = countState(c); return <Badge tone={tone}>{text}</Badge>; } }, { label: 'Counted by', render: c => <Two top={c.auditedBy} bottom={c.remarks} /> },
          ]} />
      </div>
      {adding && <CountForm items={items} me={me} onClose={() => setAdding(false)} onSaved={again} />}
      {ask && (
        <Modal title="Correct the stock?" sub={`${ask.item?.itemName}, counted on ${fmtDate(ask.auditDate)}`} width={480} onClose={() => setAsk(null)}
          footer={<><Button onClick={() => setAsk(null)}>Not yet</Button><Button tone="primary" busy={busy} onClick={correct}>Set it to {ask.physicalQuantity}</Button></>}>
          <p style={{ margin: 0 }}>The list says {now} now. It will say {ask.physicalQuantity}, as counted.</p>
          {now !== ask.systemQuantity && <p style={{ margin: '10px 0 0', color: 'var(--amb)' }}>Since this count the stock has changed from {ask.systemQuantity} to {now}. Count again if you are not sure.</p>}
        </Modal>
      )}
    </>
  );
}

// ─── Vendors and categories ──────────────────────────────────────────────────

const off = x => x.status !== 'ACTIVE' && <> <Badge>{words(x.status)}</Badge></>;
const StatePick = ({ value, onChange }) => <Pick label="State" all="Any state" value={value} onChange={onChange} options={['ACTIVE', 'INACTIVE'].map(v => ({ value: v, label: words(v) }))} width={130} />;

export function Vendors({ orders, round, again, tabs, may }) {
  const list = useLoad('/inventory/vendors', null, round), [search, setSearch] = useState(''), [state, setState] = useState(''), [form, setForm] = useState(null);
  const rows = (list.data || []).filter(v => (!state || v.status === state) && matches(search, v.vendorName, v.vendorCode, v.contactPerson, v.phoneNumber, v.email, v.gstNumber)).sort((a, b) => a.vendorName.localeCompare(b.vendorName));
  const open = v => orders.filter(o => o.vendor?.id === v.id && ['PENDING', 'SENT'].includes(o.status)).length;
  return (
    <>
      <ListHeader title="Inventory" sub="Who the hospital buys from" search={search} onSearch={setSearch} placeholder="Search name, phone…" onRefresh={again} loading={list.loading} tabs={tabs(<StatePick value={state} onChange={setState} />)}>
        {may.add && <Button tone="primary" icon={Plus} onClick={() => setForm({})}>New vendor</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={again} empty={list.data?.length ? 'No vendor fits.' : 'No vendor yet.'}
          acts={may.edit ? v => <Button square small icon={Pencil} title="Change" aria-label={`Change ${v.vendorName}`} onClick={() => setForm(v)} /> : undefined}
          columns={[
            { label: 'Vendor', minWidth: 200, render: v => <Two top={<><strong>{v.vendorName}</strong>{off(v)}</>} bottom={v.vendorCode} /> }, { label: 'Contact', render: v => <Two top={v.contactPerson} bottom={v.phoneNumber} /> }, { label: 'Email', render: v => v.email || '—' },
            { label: 'Tax numbers', render: v => <Two top={v.gstNumber && `GST ${v.gstNumber}`} bottom={v.panNumber && `PAN ${v.panNumber}`} /> }, { label: 'Payment', render: v => v.paymentTerms || '—' }, { label: 'Open orders', align: 'right', render: v => open(v) || '—' },
          ]} />
      </div>
      {form && <VendorForm vendor={form.id ? form : null} onClose={() => setForm(null)} onSaved={again} />}
    </>
  );
}

export function Categories({ items, round, again, tabs, may }) {
  const list = useLoad('/inventory/categories', null, round), [search, setSearch] = useState(''), [state, setState] = useState(''), [form, setForm] = useState(null);
  const rows = (list.data || []).filter(c => (!state || c.status === state) && matches(search, c.categoryName, c.categoryCode, c.description)).sort((a, b) => a.categoryName.localeCompare(b.categoryName));
  return (
    <>
      <ListHeader title="Inventory" sub="The kinds of items" search={search} onSearch={setSearch} placeholder="Search name, code…" onRefresh={again} loading={list.loading} tabs={tabs(<StatePick value={state} onChange={setState} />)}>
        {may.add && <Button tone="primary" icon={Plus} onClick={() => setForm({})}>New category</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={again} empty={list.data?.length ? 'No category fits.' : 'No category yet.'}
          acts={may.edit ? c => <Button square small icon={Pencil} title="Change" aria-label={`Change ${c.categoryName}`} onClick={() => setForm(c)} /> : undefined}
          columns={[
            { label: 'Category', minWidth: 180, render: c => <Two top={<><strong>{c.categoryName}</strong>{off(c)}</>} bottom={c.categoryCode} /> }, { label: 'Description', render: c => c.description || '—' },
            { label: 'Items', align: 'right', render: c => items.filter(i => i.category === c.categoryName).length },
          ]} />
      </div>
      {form && <CategoryForm category={form.id ? form : null} onClose={() => setForm(null)} onSaved={again} />}
    </>
  );
}

// ─── Reports ─────────────────────────────────────────────────────────────────

export function Reports({ items, batches, deliveries, orders, counts, lists, round, again, tabs }) {
  const issues = useLoad(KINDS.issue.url, null, round), used = useLoad(KINDS.use.url, null, round), returns = useLoad(KINDS.back.url, null, round);
  const all = [...Object.values(lists), issues, used, returns], ready = all.every(l => l.data);
  return (
    <>
      <ListHeader title="Inventory" sub="Lists for Excel and other spreadsheets" onRefresh={again} loading={all.some(l => l.loading)} tabs={tabs()} />
      <div className="page-body gaps">
        <DataTable rows={ready && reportsOf({ items, batches, deliveries, orders, counts, issues: issues.data, used: used.data, returns: returns.data })} rowKey={r => r.key} loading={!ready} error={all.find(l => l.error)?.error} onRetry={again}
          acts={r => <Button small icon={Download} disabled={!r.rows.length} aria-label={`Save as a file: ${r.name}`} onClick={() => saveTable(r.name.toLowerCase().replace(/ /g, '-'), r.heads, r.rows)}>Save as a file</Button>}
          columns={[{ label: 'Report', render: r => <strong>{r.name}</strong> }, { label: 'What is in it', render: r => r.what }, { label: 'Lines', align: 'right', render: r => r.rows.length }]} />
      </div>
    </>
  );
}
