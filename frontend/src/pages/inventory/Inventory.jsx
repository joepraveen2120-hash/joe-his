// The inventory: what the stores hold, what has to be bought, what expires, where it went, and who sells it.
import { useCallback, useMemo, useState } from 'react';
import { CalendarClock, Layers, PackageMinus, PackageX, Pencil, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { STOCK_CREATE, STOCK_EDIT } from '../../utils/permissions';
import { Badge, Button, DataTable, ListHeader, ModulePage, Parts, Pick, StatStrip, Tabs, Two } from '../../components/module/ui';
import { nameOf } from '../../components/module/care';
import { useLoad, usePlace, useSave } from '../../components/module/hooks';
import { matches, plural, unique, words } from '../../components/module/format';
import { ItemForm, RequestForm } from './StockForms';
import Buying from './Buying';
import { Batches, Categories, Counts, Movements, Reports, Vendors } from './StockLists';
import { EXPIRY, KINDS, inUse, isClosed, isLow, isOpenCount, isOut, left, openWork, usePlaces } from './stockData';

export default function Inventory() { return <ModulePage><Stock /></ModulePage>; }

const VIEWS = { items: Items, buying: Buying, batches: Batches, movements: Movements, counts: Counts, vendors: Vendors, categories: Categories, reports: Reports };
const NONE = [], CLEAN = { view: null, step: null, stock: null, expiry: null, kind: null };
/** Batches, movements and audits share the tab Stock. These are its parts, each with its place in the address. */
const STOCK = {
  batches: { label: 'Batch / Stock', at: { tab: 'batches' } }, ...Object.fromEntries(['issue', 'move', 'back', 'use'].map(kind => [kind, { label: KINDS[kind].label, at: { tab: 'movements', kind } }])),
  movements: { label: 'All Movements', at: { tab: 'movements' } }, expiry: { label: 'Expiry Alerts', at: { tab: 'batches', expiry: 'all' } }, counts: { label: 'Stock Audit', at: { tab: 'counts' } },
};
const newest = (list, day) => [...(list ?? NONE)].sort((a, b) => String(b[day]).localeCompare(String(a[day])) || b.id - a.id);

/** What every tab gets: the lists, the way to load them again, the tabs with their numbers, and what the user may do. */
function Stock() {
  const { user, hasPermission } = useAuth(), [round, setRound] = useState(0), again = useCallback(() => setRound(n => n + 1), []), place = usePlace('items', again);
  const items = useLoad('/inventory/items', null, round), requests = useLoad('/inventory/purchase-requisitions', null, round), orders = useLoad('/inventory/purchase-orders', null, round);
  const deliveries = useLoad('/inventory/grn', null, round), batches = useLoad('/inventory/batches', null, round), counts = useLoad('/inventory/audits', null, round);
  const r = useMemo(() => newest(requests.data, 'requestDate'), [requests.data]), o = useMemo(() => newest(orders.data, 'poDate'), [orders.data]), d = useMemo(() => newest(deliveries.data, 'receivedDate'), [deliveries.data]), c = useMemo(() => newest(counts.data, 'auditDate'), [counts.data]);
  const all = { items: items.data ?? NONE, requests: r, orders: o, deliveries: d, batches: batches.data ?? NONE, counts: c }, work = useMemo(() => openWork(r, o, d), [r, o, d]);

  const tab = VIEWS[place.tab] ? place.tab : 'items', View = VIEWS[tab], part = tab === 'movements' && KINDS[place.param('kind')] ? place.param('kind') : tab === 'batches' && EXPIRY[place.param('expiry')] ? 'expiry' : tab;
  const here = all.batches.filter(b => !isClosed(b)), numbers = { expiry: here.filter(EXPIRY.all.fits).length, counts: all.counts.filter(isOpenCount).length }, expired = here.some(EXPIRY.expired.fits);
  const tabs = tools => (
    <Tabs value={STOCK[tab] ? 'batches' : tab} onChange={key => place.go({ ...CLEAN, tab: key }, true)} tabs={[
      { key: 'items', label: 'Item Master' }, { key: 'buying', label: 'Purchase', count: work.length }, { key: 'batches', label: 'Stock', count: numbers.expiry + numbers.counts, alert: expired },
      { key: 'vendors', label: 'Vendors' }, { key: 'categories', label: 'Categories' }, { key: 'reports', label: 'Reports' },
    ]}>{tools}</Tabs>
  );
  const parts = STOCK[tab] && <Parts label="Stock" value={part} onChange={key => place.go({ ...CLEAN, ...STOCK[key].at }, true)} items={Object.entries(STOCK).map(([key, { label }]) => ({ key, label, count: numbers[key], alert: key === 'expiry' && expired }))} />;
  return <View key={tab} {...{ ...all, work, place, round, again, tabs, parts }} lists={{ items, requests, orders, deliveries, batches, counts }} me={nameOf(user)} may={{ add: hasPermission(...STOCK_CREATE), edit: hasPermission(...STOCK_EDIT) }} places={usePlaces()} />;
}

const LEVELS = { low: { label: 'Reorder needed', icon: PackageMinus, tone: 'orange', fits: isLow }, none: { label: 'Not in stock', icon: PackageX, tone: 'red', fits: isOut } };

function Items({ items, batches, work, lists, place, round, again, tabs, may, me, places }) {
  const { busy, save } = useSave(), categories = useLoad('/inventory/categories/active', null, round);
  const [search, setSearch] = useState(''), [category, setCategory] = useState(''), [state, setState] = useState(''), [form, setForm] = useState(null);
  const level = LEVELS[place.param('stock')] ? place.param('stock') : '', show = key => place.go({ stock: key === level ? null : key }, true);
  const sorted = useMemo(() => [...items].sort((a, b) => a.itemName.localeCompare(b.itemName)), [items]);
  const rows = sorted.filter(i => (!level || LEVELS[level].fits(i)) && (!category || i.category === category) && (!state || i.status === state) && matches(search, i.itemName, i.itemCode, i.genericName, i.category, i.subCategory, i.manufacturer, i.brand, i.storageLocation));
  const asked = useMemo(() => new Map(work.map(w => [w.item?.id, w.step])), [work]), soon = batches.filter(b => !isClosed(b) && EXPIRY.all.fits(b)).length;
  const sync = async () => { if (await save('post', '/medicines/sync-to-inventory', {}, r => `${plural(r.total, 'medicine')} compared with the pharmacy, ${r.created} new in the stock`)) again(); };

  return (
    <>
      <ListHeader title="Inventory" sub="What the stores hold" search={search} onSearch={setSearch} placeholder="Search item, code, place…" onRefresh={again} loading={lists.items.loading}
        tabs={tabs(<><Pick label="Category" all="All categories" value={category} onChange={setCategory} options={unique(items.map(i => i.category))} width={170} /><Pick label="State" all="Any state" value={state} onChange={setState} options={['ACTIVE', 'INACTIVE', 'DISCONTINUED'].map(value => ({ value, label: words(value) }))} width={130} /></>)}>
        {may.edit && <Button icon={RefreshCw} busy={busy} onClick={sync} title="Takes over new medicines and their stock from the pharmacy">Sync with pharmacy</Button>}
        {may.add && <Button tone="primary" icon={Plus} onClick={() => setForm({ what: 'item' })}>New item</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!lists.items.data} items={[
          { label: 'Items in use', value: items.filter(inUse).length, icon: Layers, onClick: () => place.go({ stock: null }, true), active: !level },
          ...Object.entries(LEVELS).map(([key, { fits, ...l }]) => ({ ...l, value: items.filter(fits).length, onClick: () => show(key), active: level === key })),
          { label: 'Expiry alerts', hint: 'Batches that have expired or expire within 90 days', value: soon, ready: !!lists.batches.data, icon: CalendarClock, tone: 'orange', onClick: () => place.go({ ...CLEAN, ...STOCK.expiry.at }) },
        ]} />
        <DataTable rows={lists.items.data && rows} loading={lists.items.loading} error={lists.items.error} onRetry={again} empty={items.length ? 'Nothing fits this search and these filters.' : 'No item yet.'}
          acts={may.add || may.edit ? i => {
            const step = asked.get(i.id);
            return (
              <>
                {(isLow(i) || isOut(i)) && (step ? <Badge tone={step === 'way' ? 'blue' : 'gray'}>{step === 'way' ? 'On the way' : 'Requested'}</Badge> : may.add && <Button small onClick={() => setForm({ what: 'request', item: i })} aria-label={`Request ${i.itemName}`}>Request</Button>)}
                {may.edit && <Button square small icon={Pencil} title="Change" aria-label={`Change ${i.itemName}`} onClick={() => setForm({ what: 'item', item: i })} />}
              </>
            );
          } : undefined}
          columns={[
            { label: 'Item', minWidth: 200, render: i => <Two top={<><strong>{i.itemName}</strong>{!inUse(i) && <> <Badge>{words(i.status)}</Badge></>}</>} bottom={[!i.itemName.toLowerCase().includes((i.genericName ?? '').toLowerCase()) && i.genericName, i.manufacturer, i.brand].filter(Boolean).join(' · ')} /> },
            { label: 'Code', nowrap: true, render: i => i.itemCode },
            { label: 'Category', render: i => <Two top={i.category || '—'} bottom={i.subCategory} /> },
            { label: 'In stock', align: 'right', nowrap: true, render: i => <Two top={<strong style={{ color: isOut(i) ? 'var(--red)' : isLow(i) ? 'var(--amb)' : undefined }}>{left(i)}</strong>} bottom={i.unitOfMeasure} /> },
            { label: 'Reorder at', align: 'right', nowrap: true, render: i => <Two top={i.reorderLevel ?? '—'} bottom={i.maximumStock ? `up to ${i.maximumStock}` : ''} /> },
            { label: 'Place', render: i => i.storageLocation || '—' },
          ]} />
      </div>
      {form?.what === 'item' && <ItemForm item={form.item} categories={(categories.data || []).map(c => c.categoryName)} onClose={() => setForm(null)} onSaved={again} />}
      {form?.what === 'request' && <RequestForm item={form.item} items={items} places={places} me={me} onClose={() => setForm(null)} onSaved={again} />}
    </>
  );
}
