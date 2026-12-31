// The medicines of the pharmacy with their stock and prices
import { useMemo, useState } from 'react';
import { CalendarClock, Layers, PackageMinus, PackageX, Pencil, Pill, Plus, Power, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { STOCK_CREATE, STOCK_EDIT } from '../../utils/permissions';
import { Badge, Button, DataTable, ListHeader, Pick, StatStrip, Two } from '../../components/module/ui';
import { FormDialog } from '../../components/module/Form';
import { AiCard, useAi } from '../../components/module/Ai';
import { useLoad, useSave } from '../../components/module/hooks';
import { fmtDate, matches, moneyExact, unique, words } from '../../components/module/format';
import { drugQuestion, expiresSoon, isExpired, isLow, makeOf } from './pharmacyData';

const DOSAGE_FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Ointment', 'Drops', 'Inhaler', 'Patch', 'Suppository', 'Powder', 'Gel', 'Lotion', 'Suspension', 'Spray'];
const CATEGORIES = ['Antibiotic', 'Analgesic', 'Antifungal', 'Antiviral', 'Antidiabetic', 'Antihypertensive', 'Antihistamine', 'Vitamin', 'Supplement', 'Vaccine', 'Contraceptive', 'Psychotropic', 'Cardiovascular', 'Gastrointestinal', 'Respiratory', 'Other'];
const STATES = ['ACTIVE', 'INACTIVE', 'DISCONTINUED'].map(value => ({ value, label: words(value) }));
const inUse = m => m.status === 'ACTIVE';
/** What a tile shows. Only medicines in use can run low or expire. */
const VIEWS = {
  low: { label: 'Running low', icon: PackageMinus, tone: 'orange', fits: m => inUse(m) && isLow(m) }, none: { label: 'Not in stock', icon: PackageX, tone: 'red', fits: m => inUse(m) && !(m.stock > 0) },
  soon: { label: 'Expire within 90 days', icon: CalendarClock, tone: 'orange', fits: m => inUse(m) && expiresSoon(m) }, expired: { label: 'Expired', icon: CalendarClock, tone: 'red', fits: m => inUse(m) && isExpired(m) },
};

/** tabs(filters): the tabs of the page above it, when it is one of them. first: the tile that is chosen at the start. */
export default function MedicineList({ title, sub, tabs, first }) {
  const { hasPermission } = useAuth();
  const { save } = useSave();
  const [round, setRound] = useState(0), again = () => setRound(n => n + 1), list = useLoad('/medicines', null, round);
  const [search, setSearch] = useState(''), [category, setCategory] = useState(''), [state, setState] = useState(''), [view, setView] = useState(VIEWS[first] ? first : ''), [open, setOpen] = useState(null);
  const all = useMemo(() => [...(list.data || [])].sort((a, b) => a.medicineName.localeCompare(b.medicineName)), [list.data]);
  const rows = all.filter(m => (!view || VIEWS[view].fits(m)) && (!category || m.category === category) && (!state || m.status === state) && matches(search, m.medicineName, m.genericName, m.medicineCode, m.category, m.strength, m.dosageForm, m.manufacturer, m.batchNumber, m.location));
  const may = hasPermission(...STOCK_EDIT);
  const flip = async m => { const on = !inUse(m); if (await save('put', `/medicines/${m.id}?stockSeen=${m.stock ?? ''}`, { ...m, status: on ? 'ACTIVE' : 'INACTIVE' }, `${m.medicineName} is ${on ? 'in use again' : 'out of use'}`)) again(); };

  const filters = (
    <>
      <Pick label="Kind of medicine" all="All kinds" value={category} onChange={setCategory} options={unique(all.map(m => m.category))} width={180} />
      <Pick label="State" all="Any state" value={state} onChange={setState} options={STATES} width={140} />
    </>
  );
  return (
    <>
      <ListHeader title={title} sub={sub} search={search} onSearch={setSearch} placeholder="Search name, code, shelf…" onRefresh={again} loading={list.loading} tabs={tabs?.(filters)}>
        {!tabs && filters}
        {hasPermission(...STOCK_CREATE) && <Button tone="primary" icon={Plus} onClick={() => setOpen({})}>New medicine</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip ready={!!list.data} items={[
          { label: 'Medicines in use', value: all.filter(inUse).length, icon: Layers, onClick: () => setView(''), active: !view },
          ...Object.entries(VIEWS).map(([key, { fits, tone, ...v }]) => { const value = all.filter(fits).length; return { ...v, value, tone: value ? tone : undefined, onClick: () => setView(view === key ? '' : key), active: view === key }; }),
        ]} />
        <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={list.reload} empty={all.length ? 'Nothing fits this search and these filters.' : 'No medicine yet.'}
          acts={may ? m => (
            <>
              <Button square small icon={Pencil} title="Change" aria-label={`Change ${m.medicineName}`} onClick={() => setOpen(m)} />
              <Button square small icon={Power} title={inUse(m) ? 'Take out of use' : 'Use again'} aria-label={`${inUse(m) ? 'Take out of use' : 'Use again'}: ${m.medicineName}`} onClick={() => flip(m)} />
            </>
          ) : undefined}
          columns={[
            { label: 'Medicine', minWidth: 200, render: m => <Two top={<><strong>{m.medicineName}</strong>{!inUse(m) && <> <Badge>{words(m.status)}</Badge></>}</>} bottom={[makeOf(m), m.manufacturer].filter(Boolean).join(' · ')} /> },
            { label: 'Kind', render: m => <Two top={m.category || '—'} bottom={m.medicineCode} /> },
            { label: 'In stock', align: 'right', nowrap: true, render: m => <Two top={<strong style={{ color: !inUse(m) ? undefined : !(m.stock > 0) ? 'var(--red)' : isLow(m) ? 'var(--amb)' : undefined }}>{m.stock ?? 0}</strong>} bottom={`reorder at ${m.reorderLevel || 10}`} /> },
            { label: 'Batch', nowrap: true, render: m => (m.batchNumber || m.expiryDate ? <Two top={m.batchNumber || '—'} bottom={m.expiryDate && <span style={{ color: inUse(m) && isExpired(m) ? 'var(--red)' : inUse(m) && expiresSoon(m) ? 'var(--amb)' : undefined }}>{isExpired(m) ? 'expired' : 'expires'} {fmtDate(m.expiryDate)}</span>} /> : '—') },
            { label: 'Shelf', render: m => m.location || '—' },
            { label: 'Price', align: 'right', nowrap: true, render: m => <Two top={m.sellingPrice ? moneyExact(m.sellingPrice) : '—'} bottom={m.unitPrice ? `bought at ${moneyExact(m.unitPrice)}` : ''} /> },
          ]} />
      </div>
      {open && <MedicineForm m={open.id ? open : null} categories={unique([...CATEGORIES, ...all.map(m => m.category)])} onClose={() => setOpen(null)} onSaved={again} />}
    </>
  );
}

function MedicineForm({ m, categories, onClose, onSaved }) {
  const { busy, save } = useSave(), ai = useAi();
  const send = async body => {
    const all = { ...body, medicineCode: body.medicineCode ?? m?.medicineCode, reorderLevel: body.reorderLevel ?? 0, unitPrice: body.unitPrice ?? 0, sellingPrice: body.sellingPrice ?? 0 };
    // stockSeen: what was dispensed since this form was opened stays taken off
    const done = await (m ? save('put', `/medicines/${m.id}?stockSeen=${m.stock ?? ''}`, all, 'Medicine changed') : save('post', '/medicines', all, 'Medicine added'));
    if (done) onSaved();
    return done;
  };
  return (
    <FormDialog title={m ? m.medicineName : 'New medicine'} sub={m?.medicineCode} width={860} columns={3} busy={busy} onClose={onClose} onSubmit={send} submitTone="primary" submitLabel={m ? 'Save changes' : 'Add medicine'} initial={m ?? { status: 'ACTIVE' }}
      fields={[
        { name: 'medicineName', label: 'Name', required: true, maxLength: 100, span: m ? 3 : 2 }, ...(m ? [] : [{ name: 'medicineCode', label: 'Code', required: true, maxLength: 20, placeholder: 'PARA500', check: v => (/\s/.test(v) ? 'Without spaces' : null) }]),
        { name: 'genericName', label: 'Substance', maxLength: 100, span: 2 }, { name: 'strength', label: 'Strength', maxLength: 50, placeholder: '500mg' },
        { name: 'dosageForm', label: 'Form', type: 'select', options: DOSAGE_FORMS }, { name: 'category', label: 'Kind', type: 'select', options: categories }, { name: 'status', label: 'State', type: 'select', required: true, options: STATES },
        { name: 'manufacturer', label: 'Manufacturer', maxLength: 100, span: 'all' },
        { type: 'heading', label: 'Stock' },
        { name: 'stock', label: 'In stock', type: 'number', step: 1, min: 0, required: !!m, hint: m ? undefined : 'Empty means as in the stock list', check: v => (/^\d+$/.test(v) ? null : 'Enter a whole number') }, { name: 'reorderLevel', label: 'Reorder at', type: 'number', step: 1, min: 0, check: v => (/^\d+$/.test(v) ? null : 'Enter a whole number') }, { name: 'location', label: 'Shelf', maxLength: 100, placeholder: 'Shelf A3' },
        { name: 'batchNumber', label: 'Batch', maxLength: 50 }, { name: 'expiryDate', label: 'Expires', type: 'date' },
        { type: 'heading', label: 'Price for one' },
        { name: 'unitPrice', label: 'Bought at', type: 'number', min: 0, unit: '₹' }, { name: 'sellingPrice', label: 'Sold at', type: 'number', min: 0, unit: '₹' },
      ]}
      extra={(v, fill) => {
        const name = [v.medicineName, v.genericName && `(${v.genericName})`, v.strength].filter(Boolean).join(' ').trim(), ask = () => ai.ask(drugQuestion(name));
        return (
          <div style={{ marginTop: 18 }}>
            {!ai.data && !ai.busy && !ai.error && <Button small icon={Sparkles} disabled={!name} title={name ? undefined : 'Enter the name first'} onClick={ask}>Facts about this medicine from AI</Button>}
            <AiCard ai={ai} title={name} busyText="Reading about this medicine…" sub="Written by AI. Check it before you use it." width={220} onClose={ai.clear} onRetry={ask} parts={d => [
              ['Class', d.drugClass], ['Schedule', d.controlledSchedule], ['Storage', d.storageRequirements], ['Side effects', d.commonSideEffects], ['Together with other medicines', d.commonInteractions], ['Good to know', d.clinicalNotes],
              ['Reorder at', d.suggestedReorderLevel > 0 && <>{d.suggestedReorderLevel} <Button small icon={Pill} onClick={() => fill({ reorderLevel: String(Math.round(d.suggestedReorderLevel)) })}>Use this</Button></>],
            ]} />
          </div>
        );
      }} />
  );
}
