// The lists of the administration: what the hospital has. What is out of use stays in old records, but nobody can choose it any more.
import { useState } from 'react';
import { Layers, Pencil, Plus, Power, PowerOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, DataTable, ListHeader, Pick, StatStrip, Two } from './ui';
import { FormDialog } from './Form';
import { usePlace, useSave } from './hooks';
import { matches, options, words } from './format';

const isOn = x => x.status === 'ACTIVE';

/** The first cell of a line: the name, its state when it is out of use, and the code below. */
export const NameCell = ({ row, name, children }) => <Two top={<><strong>{name}</strong>{!isOn(row) && <> <Badge>{words(row.status)}</Badge></>}</>} bottom={children} />;

export const onlyWhole = v => (/^\d+$/.test(v) ? null : 'Enter a whole number');
export const isEmail = v => (/^\S+@\S+\.\S+$/.test(v) ? null : 'This is not an email address');
export const isPhone = v => (/^[+\d][\d\s()/-]{5,19}$/.test(v) ? null : 'This is not a phone number');

/**
 * One list with search, tiles, filters and a dialog to add or change an entry.
 * list, again: from useLoad and useRound. one: what an entry is called, "Department". code, name: the fields that hold its code, which never changes, and its name.
 * views: tiles that filter, { key: { label, icon, tone, fits(row) } }. tiles: other tiles instead of these. filters: [{ key, label, all, options, fits(row, value), width }], kept in the address.
 * form: { fields(item), start, read(item), write(body, item), change, width, codeLabel, codeHint, nameHint, after(saved, item) }. switches: entries can be taken out of use.
 */
export function SetupList({ title, sub, tabs, placeholder = 'Search name or code…', list, again, one, many, url, code, name, find = () => [], views = {}, tiles, filters = [], columns, acts, onOpen, openLabel, form, switches = true, empty, minWidth }) {
  const { hasPermission } = useAuth(), { save } = useSave(), place = usePlace(), may = { add: hasPermission('MASTERS_CREATE'), edit: hasPermission('MASTERS_EDIT') };
  const [search, setSearch] = useState(''), [open, setOpen] = useState(() => (place.param('new') && may.add ? {} : null));
  const all = list.data || [], kinds = { ...views, ...(switches && { off: { label: 'Inactive', icon: PowerOff, fits: x => !isOn(x) } }) }, view = kinds[place.param('view')] ? place.param('view') : '';
  const rows = all.filter(x => (tiles || !view || kinds[view].fits(x)) && filters.every(f => !place.param(f.key) || f.fits(x, place.param(f.key))) && matches(search, x[code], name && x[name], ...find(x)));
  const flip = async x => { if (await save('put', `${url}/${x.id}`, { ...x, status: isOn(x) ? 'INACTIVE' : 'ACTIVE' }, `${x[name]} is ${isOn(x) ? 'out of use' : 'in use again'}`)) again(); };
  const close = () => { setOpen(null); if (place.param('new')) place.go({ new: null }, true); };

  const picks = filters.map(f => <Pick key={f.key} label={f.label} all={f.all} value={place.param(f.key) ?? ''} onChange={value => place.go({ [f.key]: value }, true)} options={f.options} width={f.width} />);
  const called = x => x[name] ?? x[code], count = (fits = () => true) => (list.data ? all.filter(fits).length : '—');
  return (
    <>
      <ListHeader title={title} sub={sub} search={search} onSearch={setSearch} placeholder={placeholder} onRefresh={again} loading={list.loading} tabs={tabs?.(picks)}>
        {!tabs && picks}
        {may.add && <Button tone="primary" icon={Plus} onClick={() => setOpen({})}>{`New ${one.toLowerCase()}`}</Button>}
      </ListHeader>
      <div className="page-body gaps">
        <StatStrip items={tiles ?? [
          { label: `All ${many}`, value: count(), icon: Layers, onClick: () => place.go({ view: null }, true), active: !view },
          ...Object.entries(kinds).map(([key, { fits, tone, ...v }]) => ({ ...v, value: count(fits), tone: count(fits) > 0 ? tone : undefined, onClick: () => place.go({ view: view === key ? null : key }, true), active: view === key })),
        ]} />
        <DataTable rows={list.data && rows} loading={list.loading} error={list.error} onRetry={again} empty={all.length ? 'Nothing fits this search and these filters.' : empty ?? `No ${one.toLowerCase()} yet.`} columns={columns} onOpen={onOpen} openLabel={openLabel} minWidth={minWidth}
          acts={acts || may.edit ? x => (
            <>
              {acts?.(x)}
              {may.edit && <Button square small icon={Pencil} title="Change" aria-label={`Change ${called(x)}`} onClick={() => setOpen(x)} />}
              {may.edit && switches && <Button square small icon={Power} title={isOn(x) ? 'Take out of use' : 'Use again'} aria-label={`${isOn(x) ? 'Take out of use' : 'Use again'}: ${called(x)}`} onClick={() => flip(x)} />}
            </>
          ) : undefined} />
      </div>
      {open && <Entry key={open.id ?? 'new'} item={open.id ? open : null} {...{ one, url, code, name, switches }} form={form} onClose={close} onSaved={again} />}
    </>
  );
}

function Entry({ item, one, url, code, name, switches, form, onClose, onSaved }) {
  const { busy, save } = useSave(), { fields, start, read = x => x, write = body => body, change, width = 760, codeLabel = 'Code', codeHint, nameHint, after } = form;
  const send = async body => {
    const saved = await save(item ? 'put' : 'post', item ? `${url}/${item.id}` : url, write({ ...body, [code]: item?.[code] ?? body[code] }, item), `${one} ${item ? 'changed' : 'added'}`);
    if (saved) { onSaved(); after?.(saved, item); }
    return saved;
  };
  return (
    <FormDialog title={item ? item[name] ?? `${one} ${item[code]}` : `New ${one.toLowerCase()}`} sub={item && name ? item[code] : undefined} width={width} busy={busy} onClose={onClose} onSubmit={send} submitTone="primary" submitLabel={item ? 'Save changes' : `Add ${one.toLowerCase()}`}
      initial={item ? read(item) : { status: 'ACTIVE', ...start }} change={(v, field) => (field === code ? { [code]: v[code].toUpperCase() } : change?.(v, field))}
      fields={[
        ...(item ? [] : [{ name: code, label: codeLabel, required: true, maxLength: 20, placeholder: codeHint }]),
        ...(name ? [{ name, label: 'Name', required: true, maxLength: 100, span: item ? 3 : 2, hint: v => nameHint?.(v[name].trim(), item) }] : []),
        ...fields(item),
        ...(switches ? [{ name: 'status', label: 'State', type: 'select', required: true, options: options(['ACTIVE', 'INACTIVE']), hint: v => (v.status === 'ACTIVE' ? undefined : 'Nobody can choose it any more') }] : []),
      ]} />
  );
}
