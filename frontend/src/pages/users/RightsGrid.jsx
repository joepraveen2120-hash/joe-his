// What somebody may do in each part of the app: one box for every right that the app asks for
import { useEffect, useRef } from 'react';
import { Button, Card, MiniTable } from '../../components/module/ui';
import { words } from '../../components/module/format';
import { ACTIONS, AREAS, EVERYTHING, toggle, usualIn, usualOf } from './rights';

/** rights: a set. locked(right): it cannot be changed. onChange(set) */
export default function RightsGrid({ role, rights, onChange, disabled, locked = () => false }) {
  const usual = usualOf(role), set = (right, on) => onChange(toggle(rights, right, on));
  // What cannot be changed here stays as it is, also rights that this list does not know
  const only = wanted => onChange(new Set([...[...rights].filter(r => locked(r) || !EVERYTHING.includes(r)), ...wanted]));
  const whole = (area, on) => { const next = new Set(rights); area.rights.forEach(r => { if (on) next.add(r); else if (!locked(r)) next.delete(r); }); onChange(next); };
  return (
    <>
      {!disabled && (
        <div className="key" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          <Button small onClick={() => only(usual)}>{`Usual rights of a ${words(role).toLowerCase()}`}</Button><Button small onClick={() => only(EVERYTHING)}>Everything</Button><Button small onClick={() => only([])}>Nothing</Button>
        </div>
      )}
      <div className="rights-grid">
        {[AREAS.slice(0, 3), AREAS.slice(3)].map((half, i) => (
          <div key={i}>
            {half.map(({ group, areas }) => (
              <Card key={group} title={group} className="rights">
                <MiniTable rows={areas} rowKey={a => a.key} columns={[
                  { label: 'Part of the app', render: a => <><strong style={{ fontWeight: 500 }}>{a.label}</strong>{a.rights.some(r => rights.has(r) !== usual.has(r)) && <span className="second">usually {usualIn(a, role)}</span>}</> },
                  ...ACTIONS.map(([action, label]) => ({ label, align: 'center', width: 62, render: a => {
                    const right = `${a.key}_${action}`;
                    return a.rights.includes(right) ? <input type="checkbox" aria-label={`${a.label}: ${label.toLowerCase()}`} checked={rights.has(right)} disabled={disabled || locked(right)} onChange={e => set(right, e.target.checked)} /> : null;
                  } })),
                  ...(disabled ? [] : [{ label: 'All', align: 'center', width: 52, render: a => <All area={a} rights={rights} onChange={on => whole(a, on)} /> }]),
                ]} />
              </Card>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function All({ area, rights, onChange }) {
  const box = useRef(null), have = area.rights.filter(r => rights.has(r)).length, every = have === area.rights.length;
  useEffect(() => { box.current.indeterminate = have > 0 && !every; });
  return <input ref={box} type="checkbox" aria-label={`${area.label}: all`} checked={every} onChange={() => onChange(!every)} />;
}
