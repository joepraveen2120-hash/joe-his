// Labels for tubes and medicines, on sheets that every printer can print: three in a row on A4.
import { html, printPage } from './print';

// Code 128: the widths of the bars and gaps for the values 0 to 105, and the end mark
const BARS = ('212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121'
  + '111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124'
  + '121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232')
  .match(/.{6}/g), END = '2331112';

/**
 * Every bar as [from, width], counted in the narrowest one, and the width of all together. Letters, digits and signs without accents.
 * Longer runs of digits are written in pairs, which needs half the space and so gives wider bars.
 */
export function code128(text) {
  const values = [];
  let pairs = null;
  const turn = to => { if (pairs !== to) values.push(pairs === null ? (to ? 105 : 104) : to ? 99 : 100); pairs = to; };
  for (let i = 0; i < text.length;) {
    const run = text.slice(i).match(/^\d*/)[0].length;
    if (run >= 4 && run % 2 === 0) { turn(true); for (const end = i + run; i < end; i += 2) values.push(Number(text.slice(i, i + 2))); }
    else { turn(false); values.push(text.charCodeAt(i) - 32); i += 1; }
  }
  values.push(values.reduce((sum, v, i) => sum + v * Math.max(1, i), 0) % 103);
  const bars = [];
  let x = 0;
  [...values.map(v => BARS[v]), END].forEach(widths => [...widths].forEach((w, i) => { if (i % 2 === 0) bars.push([x, Number(w)]); x += Number(w); }));
  return { bars, width: x };
}

// The narrowest bar is 0.25 mm, two dots of a label printer
const STYLE = `
  @page { size: A4; margin: 10mm }
  * { box-sizing: border-box } body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000 }
  .sheet { display: grid; grid-template-columns: repeat(3, 62mm); gap: 2mm }
  .label { height: 34mm; padding: 2mm 2.5mm; border: .2mm dashed #999; border-radius: 1.5mm; font-size: 8.5pt; line-height: 1.25; break-inside: avoid; overflow: hidden }
  .label b { display: block; font-size: 10.5pt; white-space: nowrap; overflow: hidden; text-overflow: ellipsis } .label b span { float: right; margin-left: 2mm }
  .label p { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis } .label .long { white-space: normal; max-height: 2.5em; margin: .8mm 0; font-size: 9.5pt; font-weight: 700 }
  .label svg { display: block; max-width: 57mm; height: 11mm; margin: 1.4mm auto 0 } .label small { display: block; font-size: 7.5pt; letter-spacing: .4pt; text-align: center } .label p + small { margin-top: 1mm; letter-spacing: 0; text-align: left }
  .tall .label { height: 53mm; display: flex; flex-direction: column } .tall .label > b { white-space: normal; max-height: 2.5em; min-height: 1.25em } .tall .label > * { flex: none; width: 100% } .tall .label svg { margin-top: auto } .label strong { font-size: 11pt; line-height: 1.3; letter-spacing: .5pt; text-align: center } .label strong + small { letter-spacing: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }`;

const barcode = text => { const { bars, width } = code128(text); return html`<svg viewBox="0 0 ${width} 20" preserveAspectRatio="none" style="width:${width / 4}mm" shape-rendering="crispEdges">${bars.map(([x, w]) => html`<rect x="${x}" y="0" width="${w}" height="20" />`)}</svg>`; };

/**
 * Each label: { head, side, lines, long, code, foot }. side stands beside the head, long may need two lines, code becomes a barcode.
 * tall: higher labels for bags, where the code can also be read, because somebody may have to type it.
 */
export const labelSheet = (title, labels, tall) => html`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><style>${{ isHtml: true, text: STYLE }}</style></head><body><div class="sheet${tall && ' tall'}">${labels.map(({ head, side, long, lines = [], code, foot }) => html`
  <div class="label"><b><span>${side}</span>${head}</b>${long && html`<p class="long">${long}</p>`}${lines.filter(Boolean).map(x => html`<p>${x}</p>`)}${code && barcode(code)}${tall && html`<strong>${code}</strong>`}<small>${foot}</small></div>`)}</div></body></html>`.text;
export const printLabels = (title, labels, tall) => printPage(title, labelSheet(title, labels, tall));
