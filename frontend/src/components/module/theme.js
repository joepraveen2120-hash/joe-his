// Names for the colours of index.css, for pages that are styled in code.
// Do not write a fixed colour in a page: it would stay bright in the night colours.

export const C = {
  ink: 'var(--ink)', mut: 'var(--mut)', brand: 'var(--brand)', soft: 'var(--soft)', btn: 'var(--btn)',
  card: 'var(--card)', quiet: 'var(--quiet)', fill: 'var(--fill)', line: 'var(--line)', edge: 'var(--edge)', axis: 'var(--axis)',
  red: 'var(--red)', amber: 'var(--amb)', green: 'var(--grn)', purple: 'var(--vio)',
  bad: 'var(--bad)', warn: 'var(--warn)', good: 'var(--good)',
};

export const TONES = {
  green:  { bg: 'var(--grnsoft)', text: 'var(--grn)',   border: 'var(--grnline)',  mark: 'var(--good)' },
  red:    { bg: 'var(--redsoft)', text: 'var(--red)',   border: 'var(--redline)',  mark: 'var(--bad)' },
  orange: { bg: 'var(--ambsoft)', text: 'var(--amb)',   border: 'var(--ambline)',  mark: 'var(--warn)' },
  blue:   { bg: 'var(--soft)',    text: 'var(--brand)', border: 'var(--softline)', mark: 'var(--c1)' },
  gray:   { bg: 'var(--fill)',    text: 'var(--mut)',   border: 'var(--line)',     mark: 'var(--axis)' },
  purple: { bg: 'var(--viosoft)', text: 'var(--vio)',   border: 'var(--violine)',  mark: 'var(--vio)' },
};
/** The class of a small label (index.css) for a tone. */
export const CHIP = { green: 'grn', red: 'red', orange: 'amb', blue: 'brand', gray: '', purple: 'vio', alert: 'alert' };

/** The light ground that belongs to a text colour, also when the colour comes from a list. */
export const tint = (color, share = 12) => `color-mix(in srgb, ${color} ${share}%, transparent)`;

export const S = {
  sub:      { color: C.mut, fontSize: 14, margin: 0 },
  card:     { background: C.card, border: `1px solid ${C.line}`, borderRadius: 18, boxShadow: 'var(--shade)', padding: '18px 22px 20px', minWidth: 0 },
  cardTitle:{ color: C.ink, fontSize: 17, fontWeight: 600, letterSpacing: '-.01em', lineHeight: 1.35, margin: 0 },
  // The arrow of a select is a background image from index.css, so only the colour is set here
  input:    { width: '100%', minHeight: 40, backgroundColor: C.card, border: `1px solid ${C.edge}`, borderRadius: 10, padding: '7px 12px', color: C.ink, fontSize: 15 },
  // Not in capitals: that would turn µL into ML and mmHg into MMHG
  label:    { display: 'block', color: C.ink, fontSize: 14, fontWeight: 500, marginBottom: 6 },
};

/** As many columns as asked for, but fewer where one would get narrower than `least` pixels. */
export const fit = (columns, least, gap = 16) => (columns > 1 ? `repeat(auto-fill, minmax(max(${least}px, calc((100% - ${(columns - 1) * gap}px) / ${columns} - .1px)), 1fr))` : columns);

export const grid = (columns, gap = 12) => ({ display: 'grid', gridTemplateColumns: typeof columns === 'number' ? `repeat(${columns}, minmax(0, 1fr))` : columns, gap });
