import { useLayoutEffect, useRef, useState } from 'react';
import { BedDouble } from 'lucide-react';
import { Badge, Empty } from './ui';
import { daysBetween, money, personName, words } from './format';

const BED = { AVAILABLE: ['Free', 'green'], OCCUPIED: ['In use', 'blue'], RESERVED: ['Reserved', 'orange'], CLEANING: ['In cleaning', 'orange'], MAINTENANCE: ['In repair', 'orange'], BLOCKED: ['Blocked', 'gray'] };
export const bedWord = status => (BED[status] ?? [words(status)])[0];
export const BED_STATES = Object.entries(BED).map(([value, [label]]) => ({ value, label }));
export const BedStatus = ({ status }) => <Badge tone={(BED[status] ?? [])[1]}>{bedWord(status)}</Badge>;

/** "Room 3, private, ₹4,500 a day" */
export const bedDetail = b => [b.roomNumber && `Room ${b.roomNumber}`, b.bedType && words(b.bedType).toLowerCase().replace(/^icu$/, 'ICU'), b.chargePerDay > 0 && `${money(b.chargePerDay)} a day`].filter(Boolean).join(', ');
export const bedOf = stay => (stay.bed ? `Bed ${stay.bed.bedNumber}` : 'No bed yet');
/** How many midnights the patient has been here: 0 on the day of the admission, as the medical records count it. */
export const daysIn = stay => Math.max(0, daysBetween(stay.admissionDate, stay.dischargeDate || undefined));

/** Beds in the order of the wards and of their numbers. */
export const byBed = (a, b) => (a.ward?.id ?? 0) - (b.ward?.id ?? 0) || a.bedNumber.localeCompare(b.bedNumber, undefined, { numeric: true });

/** The fields that choose a ward and one of its free beds. Set bedId to '' when wardId changes. */
export const bedFields = (wards, beds, { required, except } = {}) => {
  const free = ward => beds.filter(b => String(b.ward?.id) === String(ward) && b.status === 'AVAILABLE' && b.id !== except).sort(byBed);
  return [
    { name: 'wardId', label: 'Ward', type: 'select', required, options: wards.map(w => ({ value: w.id, label: `${w.wardName} (${free(w.id).length ? `${free(w.id).length} free` : 'full'})` })) },
    { name: 'bedId', label: 'Bed', type: 'choice', tiles: true, required, show: v => !!v.wardId && free(v.wardId).length > 0, options: v => free(v.wardId).map(b => ({ value: b.id, label: b.bedNumber, detail: bedDetail(b) })) },
    { type: 'note', show: v => !!v.wardId && !free(v.wardId).length, label: 'No bed is free in this ward. Choose another one.' },
  ];
};

// The sizes in .deck: the gap, the least width of a card, the usual height of a patient's card
const GAP = 14, CARD = 286, HIGH = 262;

/** A bed or a place that nobody lies in. */
function FreeBed({ name, word = 'Free', detail, off, dim, onClick, shape, style }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag {...(onClick ? { type: 'button', onClick } : {})} className={['card free-bed', shape, off && 'off'].filter(Boolean).join(' ')} style={{ ...style, opacity: dim ? 0.35 : undefined }}>
      <span className="free-icon"><BedDouble size={22} /></span>
      <strong>{name}</strong>
      <span className="free-word"><strong>{word}</strong>{detail && <span>{detail}</span>}</span>
    </Tag>
  );
}

/** How n free beds share the room beside a patient's card: in full rows if that is possible, and in the shape that is best to read. */
function share(n, width) {
  const ways = [1, 2, 3].map(rows => {
    const cols = Math.ceil(n / rows), wide = (width + GAP) / cols - GAP, high = (HIGH + GAP) / rows - GAP;
    return { rows, cols, cost: cols * rows - n + Math.abs(Math.log(wide / high / 2)) + (wide < 132 ? 9 : 0) };
  });
  return ways.reduce((best, way) => (way.cost < best.cost ? way : best));
}

/**
 * The patients of a unit as cards side by side, and behind them its free beds. These fill the rest of the last row, and rows of their own if there are more: no part of a row stays blank.
 * free: a list of { id, name, word, detail, off, dim, onClick }
 */
export function Deck({ cards, free = [] }) {
  const box = useRef(null), [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(box.current.clientWidth), watcher = new ResizeObserver(measure);
    measure();
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);

  const cols = Math.max(1, Math.floor((width + GAP) / (CARD + GAP))), room = (cols - (cards.length % cols)) % cols;
  const beside = free.length > 6 * room ? 4 * room : free.length, below = free.length - beside, rows = Math.ceil(below / (2 * cols));
  const area = (list, across, way, high) => {
    const wide = (across * (width + GAP)) / cols - GAP, tile = (wide + GAP) / way.cols - GAP, shape = high && way.rows === 1 ? 'tall' : tile < 176 ? 'slim' : tile < 215 ? 'narrow' : '';
    return (
      <div className="deck-free" style={{ gridColumn: `span ${across}`, gridTemplateColumns: `repeat(${way.cols}, minmax(0, 1fr))` }}>
        {/* The last one takes the places that are left over */}
        {list.map((bed, i) => <FreeBed key={bed.id} {...bed} shape={shape} style={i === list.length - 1 ? { gridColumn: `span ${way.cols * way.rows - i}` } : undefined} />)}
      </div>
    );
  };
  return (
    <div ref={box} className="deck" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {cards}
      {beside > 0 && area(free.slice(0, beside), room, share(beside, (room * (width + GAP)) / cols - GAP), true)}
      {below > 0 && area(free.slice(beside), cols, { rows, cols: Math.ceil(below / rows) })}
    </div>
  );
}

/** All beds of the hospital by ward. stayIn(bed) gives the patient in it, onBed(bed, stay) may return what a click does. */
export function BedBoard({ beds, stayIn, onBed }) {
  const wards = [...new Map(beds.filter(b => b.ward).map(b => [b.ward.id, b.ward])).values()].sort((a, b) => a.id - b.id);
  if (!wards.length) return <Empty>No bed matches.</Empty>;
  return (
    <div className="bed-wards">
      {wards.map(w => {
        const own = beds.filter(b => b.ward?.id === w.id).sort(byBed), free = own.filter(b => b.status === 'AVAILABLE').length;
        return (
          <section key={w.id} className="card card-pad">
            <div className="card-head" style={{ marginBottom: 12 }}><h3>{w.wardName}</h3><span className="second">{[w.floor, `${free} of ${own.length} free`].filter(Boolean).join(' · ')}</span></div>
            <div className="bed-cells">
              {own.map(b => {
                const stay = stayIn?.(b), go = onBed?.(b, stay), Tag = go ? 'button' : 'div', word = stay ? personName(stay.patient) : bedWord(b.status);
                return (
                  <Tag key={b.id} {...(go ? { type: 'button', onClick: go } : {})} className={`bed-cell ${b.status === 'AVAILABLE' ? 'free' : b.status === 'OCCUPIED' ? 'used' : 'closed'}`} title={bedDetail(b)} aria-label={`Bed ${b.bedNumber}: ${word}`}>
                    <span><strong>{b.bedNumber}</strong>{stay && <span>{daysIn(stay) ? `${daysIn(stay)} d` : 'today'}</span>}</span>
                    <span>{word}</span>
                  </Tag>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
