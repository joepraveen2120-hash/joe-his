import { X } from 'lucide-react';
import { C } from './theme';
import { Combo } from './Form';
import { Note } from './ui';
import { HOW_LONG, HOW_OFTEN, RX_ROUTES, amountOf, clash, directions, directionsOf, medicineOf, medicineOption, routeOf } from './rx';

export const NEW_LINE = { drugName: '', strength: '', quantity: '', directions: '', indication: '', medicineId: '', route: '' };

/**
 * The medicines of a prescription, one line for each. The amount follows from how often and how long, but can be typed over.
 * medicines: our list. allergies: names, or false when nobody knows them. For the pharmacy: a route, and the last field holds the instructions.
 */
export default function RxLines({ rows, setRows, medicines, allergies, mayEdit, pharmacy }) {
  const change = (i, more) => setRows(rows.map((r, n) => (n === i ? { ...r, ...more } : r)));
  const direct = (i, often, long) => { const row = { ...rows[i], directions: directions(often, long) }, amount = amountOf(row); change(i, { directions: row.directions, ...(amount ? { quantity: String(amount) } : {}) }); };
  const options = medicines.map(medicineOption), last = pharmacy ? 'Instructions' : 'For', field = { className: 'field', disabled: !mayEdit };
  const pick = (label, value, list, onChange) => <select {...field} aria-label={label} value={value} onChange={e => onChange(e.target.value)}><option value="">Choose</option>{(value && !list.includes(value) ? [value, ...list] : list).map(x => <option key={x}>{x}</option>)}</select>;

  return (
    <div className={pharmacy ? 'rx full' : 'rx'}>
      {mayEdit && allergies === false && <Note tone="orange">The allergies could not be loaded. Ask the patient before you prescribe a medicine.</Note>}
      <div className="rx-row rx-head" aria-hidden="true"><span>#</span><span>Medicine</span><span>{pharmacy ? 'Dose' : 'Strength'}</span><span>How often</span><span>How long</span><span>Amount</span><span>{last}</span></div>
      {rows.map((r, i) => {
        const { often, long } = directionsOf(r), amount = amountOf(r), known = medicineOf(r, medicines), wrong = amount && r.quantity && /^\d+$/.test(r.quantity) && Number(r.quantity) !== amount;
        const allergy = clash(allergies, r.drugName, known?.genericName), short = known && known.stock < (Number(r.quantity) || 1);
        const hints = [
          r.drugName && !known && medicines.length > 0 && [`“${r.drugName}” is not on the list. Choose a medicine.`, C.red],
          allergy && [`The patient is allergic: ${allergy}`, C.red], short && [known.stock > 0 ? `Only ${known.stock} in stock` : 'Not in stock', C.amber], pharmacy && known && !short && [`${known.stock} in stock`, C.mut],
        ].filter(Boolean);
        return (
          <div key={i} className="rx-row">
            <span>{i + 1}</span>
            <div data-label="Medicine">
              <Combo common={{ ...field, className: r.drugName && !known && medicines.length ? 'field wrong' : 'field', 'aria-label': `Medicine ${i + 1}` }} options={options} value={known?.id ?? ''} placeholder={r.drugName || 'Search medicine…'}
                onChange={value => { const m = medicines.find(x => String(x.id) === value); change(i, m ? { medicineId: m.id, drugName: m.medicineName, strength: m.strength || '', ...(pharmacy && { route: routeOf(m) }) } : { medicineId: '', drugName: '' }); }} />
              {hints.map(([text, color]) => <div key={text} className="rx-hint" style={{ color }}>{text}</div>)}
            </div>
            <div data-label={pharmacy ? 'Dose' : 'Strength'}><input {...field} aria-label={pharmacy ? 'Dose' : 'Strength'} placeholder="e.g. 500mg" maxLength={100} value={r.strength || ''} onChange={e => change(i, { strength: e.target.value })} /></div>
            <div data-label="How often">{pick('How often', often, HOW_OFTEN, x => direct(i, x, long))}</div>
            <div data-label="How long">{pick('How long', long, HOW_LONG, x => direct(i, often, x))}</div>
            <div data-label="Amount">
              <input {...field} aria-label="Amount" placeholder={amount ? String(amount) : ''} value={r.quantity || ''} onChange={e => change(i, { quantity: e.target.value })} />
              {mayEdit && wrong && <button type="button" className="link rx-hint" onClick={() => change(i, { quantity: String(amount) })}>Should be {amount}</button>}
            </div>
            <div data-label={last}><input {...field} aria-label={last} placeholder={pharmacy ? 'e.g. after food' : 'e.g. fever'} maxLength={300} value={r.indication || ''} onChange={e => change(i, { indication: e.target.value })} /></div>
            {mayEdit && (!pharmacy || rows.length > 1) ? <button type="button" className="close" aria-label={`Remove medicine ${i + 1}`} title="Remove" onClick={() => setRows(rows.filter((_, n) => n !== i))}><X size={18} /></button> : <span />}
            {pharmacy && <div data-label="Route">{pick('Route', r.route || '', RX_ROUTES, x => change(i, { route: x }))}</div>}
          </div>
        );
      })}
    </div>
  );
}
