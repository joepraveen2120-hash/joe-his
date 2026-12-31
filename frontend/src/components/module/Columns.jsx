import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const GAP = 18, REST = 96, ROOM = 190, CALM = 48;
const only = list => (list || []).filter(Boolean);

/** Which of the extra cards go to the left and which to the right, so that both columns end as evenly as possible. size: the height of a card in each column */
function shares(names, size, l, r) {
  let best = null;
  for (let way = 0; way < 2 ** names.length; way++) {
    let [a, b] = [l, r];
    names.forEach((name, i) => { if (way & (1 << i)) b += size[name].r; else a += size[name].l; });
    if (!best || Math.abs(a - b) < best.rest) best = { rest: Math.abs(a - b), sides: names.map((_, i) => (way & (1 << i) ? 'r' : 'l')).join('') };
  }
  return best;
}

/**
 * Two columns of cards that end at about the same height. left and right: the cards that belong there; extra: cards that may stand below either of them, in their order.
 * Every card needs a key. A small rest is given to the last card, or to one that is marked with className="grows" because its chart can use the room; a large rest stays free.
 */
export default function Columns({ left, right, extra }) {
  const box = useRef(null), seen = useRef({});
  const [plan, setPlan] = useState({ sides: '', fill: '' });
  const [a, b, more] = [only(left), only(right), only(extra)], names = more.map(c => c.key).join('|');

  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;  // the page was just left
    const [one, two] = el.children;
    el.classList.add('natural');
    const cards = [...el.querySelectorAll(':scope > div > div')], high = x => x.offsetHeight + GAP, below = one.offsetLeft === two.offsetLeft;
    const sum = (column, test) => cards.filter(x => x.parentNode === column && test(x)).reduce((all, x) => all + high(x), 0), list = names ? names.split('|') : [];
    for (const x of cards.filter(c => c.dataset.extra)) { const h = high(x); seen.current[x.dataset.extra] = { l: h, r: h, ...seen.current[x.dataset.extra], [x.parentNode === one ? 'l' : 'r']: h }; }
    const [l, r] = [sum(one, () => true), sum(two, () => true)], now = cards.filter(x => x.dataset.extra), short = l < r ? one : two, rest = Math.abs(l - r);
    // Under each other, as in a narrow window, every extra card stands at the end. While the columns end evenly every card stays where it is.
    const placed = list.map(name => (now.find(x => x.dataset.extra === name)?.parentNode === one ? 'l' : 'r')).join('');
    const sides = below ? 'r'.repeat(list.length) : rest <= CALM ? placed : shares(list, seen.current, sum(one, x => !x.dataset.extra), sum(two, x => !x.dataset.extra)).sides;
    const fill = below || rest > (short.querySelector('.grows') ? ROOM : REST) ? '' : l < r ? 'l' : 'r';
    el.classList.remove('natural');
    setPlan(old => (old.sides === sides && old.fill === fill ? old : { sides, fill }));
  }, [names]);
  // After every change: a card that moved to the other column has another width there, and so another height. Both heights are remembered, so this comes to rest.
  useLayoutEffect(measure);
  useEffect(() => {
    let width = 0;
    const watcher = new ResizeObserver(([{ contentRect: r }]) => { if (Math.abs(r.width - width) > 1) { width = r.width; seen.current = {}; measure(); } });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [measure]);

  const at = side => more.filter((_, i) => (plan.sides[i] ?? 'r') === side).map(c => <div key={c.key} data-extra={c.key}>{c}</div>), wrap = c => <div key={c.key}>{c}</div>;
  return (
    <div ref={box} className="two balanced">
      <div className={plan.fill === 'l' ? 'fill' : undefined}>{a.map(wrap)}{at('l')}</div>
      <div className={plan.fill === 'r' ? 'fill' : undefined}>{b.map(wrap)}{at('r')}</div>
    </div>
  );
}
