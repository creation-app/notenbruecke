// Notensystem als SVG-Text: für die Ratgeberseiten (beim Bauen) und den 60-Sekunden-Notentest (im Browser).
// Töne sind Stammtöne als Zahl: Oktave * 7 + Stufe (c = 0 … h = 6), Oktave wissenschaftlich gezählt. c¹ = C4 = 28.
import { GLYPHS } from './glyphs.js';
export const INK = '#26364B';
const DE = ['c', 'd', 'e', 'f', 'g', 'a', 'h'], EN = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const letter = (d, lang) => (lang === 'en' ? EN : DE)[((d % 7) + 7) % 7];
/** Unterste Notenlinie: e¹ im Violinschlüssel, G im Bassschlüssel. */
export const BASE = { treble: 30, bass: 18 };
const rects = (rows, x0, y0, s) => rows.map((r, y) => { let o = ''; for (const m of r.matchAll(/X+/g)) o += `M${x0 + m.index * s} ${y0 + y * s}h${m[0].length * s}v${s}h${-m[0].length * s}z`; return o; }).join('');
/** notes: [{ d, label, color }]. Abstand der Linien ist 10 Einheiten. */
export function staffSvg({ clef, notes = [], width = 220, gap = 0, title = '', labels = true, first = 62, cls = '', blank = false }) {
  const base = BASE[clef], B = 80, y = d => B - (d - base) * 5, step = gap || (notes.length > 1 ? (width - first - 22) / (notes.length - 1) : 0);
  const low = Math.max(B + 34, ...notes.map(n => y(n.d) + 34)), g = GLYPHS[clef], top = Math.min(18, ...notes.map(n => y(n.d) - 14));
  let s = `<svg class="${cls}" viewBox="0 ${top} ${width} ${low - top}" role="img" aria-label="${title}" xmlns="http://www.w3.org/2000/svg">`;
  for (let i = 0; i < 5; i++) s += `<rect x="4" y="${B - i * 10 - 0.6}" width="${width - 8}" height="1.2" fill="${INK}"/>`;
  s += `<path fill="${INK}" d="${rects(g.rows, 10, B + g.dy, 1)}"/>`;
  notes.forEach((n, i) => { const x = first + i * step, ny = y(n.d), c = n.color || INK, up = n.d < base + 4;
    for (let l = base - 2; l >= n.d; l -= 2) s += `<rect x="${x - 11}" y="${y(l) - 0.6}" width="22" height="1.2" fill="${INK}"/>`;
    for (let l = base + 10; l <= n.d; l += 2) s += `<rect x="${x - 11}" y="${y(l) - 0.6}" width="22" height="1.2" fill="${INK}"/>`;
    s += `<g fill="${c}"><rect x="${up ? x + 5.2 : x - 6.7}" y="${up ? ny - 32 : ny}" width="1.6" height="32"/><ellipse cx="${x}" cy="${ny}" rx="7" ry="4.8" transform="rotate(-18 ${x} ${ny})"/></g>`;
    if (blank) s += `<rect x="${x - 14}" y="${low - 5}" width="28" height="1.2" fill="${INK}"/>`;
    if (labels && n.label) s += `<text x="${x}" y="${low - 6}" text-anchor="middle" font-size="13" font-weight="700" fill="${INK}">${n.label}</text>`; });
  return s + '</svg>';
}
