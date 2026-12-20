import { $t, EN } from './lang.js';
// „Neu in diesem Level“: Für jede neue Note eines Levels ein kleines Bild – wo sie im Notensystem steht und wo sie
// auf dem Klavier liegt (Gitarre: welche Saite, welcher Bund). Für Kinder, die mit dem Spiel die Noten erst lernen.
import { N, midiOf, nameHtml, staffPos, describePos, letterIdx, shownParts, noteOfMidi, showName, LETTERS } from './music.js';
import { isGuitar, grip, gripText, OPEN, STRING_SHORT } from './instrument.js';

const WHITE = [0, 2, 4, 5, 7, 9, 11];
/** Lage einer weißen Taste, beschrieben über die Gruppen der schwarzen Tasten (c d e: zwei schwarze, f g a h: drei schwarze). */
const WHITE_WHERE = () => [$t('weiße Taste links neben den zwei schwarzen Tasten'), $t('weiße Taste zwischen den zwei schwarzen Tasten'), $t('weiße Taste rechts neben den zwei schwarzen Tasten'),
  $t('weiße Taste links neben den drei schwarzen Tasten'), $t('weiße Taste zwischen der 1. und 2. der drei schwarzen Tasten'), $t('weiße Taste zwischen der 2. und 3. der drei schwarzen Tasten'), $t('weiße Taste rechts neben den drei schwarzen Tasten')];
const plain = i => showName(LETTERS[((i % 7) + 7) % 7]);
export function keyWhere(n) {
  const li = letterIdx(n);
  if (!n.alt) return WHITE_WHERE()[li] + (midiOf(n) === 60 ? $t(' – das mittlere c') : '');
  const lo = n.alt > 0 ? li : li - 1; return $t`schwarze Taste zwischen ${plain(lo)} und ${plain(lo + 1)}`;
}

/** Notenname als SVG-Text (Oktavzahl hoch- bzw. tiefgestellt). */
function svgName(n, x, y, size) {
  const p = shownParts(n), small = size * 0.62;
  return `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}">${p.base}${p.sup ? `<tspan font-size="${small}" dy="${p.sub ? size * 0.22 : -size * 0.38}">${p.sup}</tspan>` : ''}</text>`;
}

/** Kleine Klaviatur: die Oktave der Note und das mittlere c sind immer zu sehen. Die Taste der Note ist gelb, darüber ein Pfeil. */
export function pianoSvg(n) {
  const m = midiOf(n), o = Math.floor(m / 12) - 5; let lo = Math.min(o, 0), hi = Math.max(o, 0); if (hi - lo < 1) { if (o >= 0) hi++; else lo--; }
  const W = 12, H = 46, BW = 8, BH = 29, top = 12, keys = (hi - lo + 1) * 7, w = keys * W + 2; let white = '', black = '', labels = '', mark = '';
  for (let i = 0; i < keys; i++) { const midi = 60 + 12 * (lo + Math.floor(i / 7)) + WHITE[i % 7], x = 1 + i * W, on = midi === m;
    white += `<rect x="${x}" y="${top}" width="${W}" height="${H}" fill="${on ? '#FFD966' : '#fff'}" stroke="#26364B" stroke-width="1.5"/>`;
    if (i % 7 === 0) labels += svgName(noteOfMidi(midi), x + W / 2, top + H - 5, 8);
    if (on) mark = x + W / 2;
    if ([0, 1, 3, 4, 5].includes(i % 7) && i < keys - 1) { const bm = midi + 1, bx = x + W - BW / 2, bon = bm === m; black += `<rect x="${bx}" y="${top}" width="${BW}" height="${BH}" fill="${bon ? '#FF9D35' : '#26364B'}" stroke="#26364B" stroke-width="1.5"/>`; if (bon) mark = bx + BW / 2; } }
  const arrow = `<path d="M${mark - 5} 1 L${mark + 5} 1 L${mark} 10 Z" fill="#EF5350"/>`;
  return `<svg class="neukb" viewBox="0 0 ${w} ${top + H + 2}" width="${w * 1.5}" font-family="Atkinson Hyperlegible, system-ui, sans-serif" font-weight="700" fill="#26364B" aria-hidden="true">${white}${labels}${black}${arrow}</svg>`;
}

/** Kleines Griffbrett wie im Spiel: Saiten von links (tiefe E-Saite) nach rechts (hohe e-Saite), oben der Sattel. Punkt = Griff. */
export function guitarSvg(n) {
  const g = grip(midiOf(n)); if (!g) return ''; const frets = Math.max(3, g.fret), S = 16, F = 22, x0 = 14, y0 = 16, w = x0 * 2 + S * 5, h = y0 + F * frets + 6;
  let s = ''; for (let i = 0; i < 6; i++) { const x = x0 + i * S; s += `<text x="${x}" y="10" text-anchor="middle" font-size="9">${STRING_SHORT[i]}</text><rect x="${x - (6 - i) / 4}" y="${y0}" width="${(6 - i) / 2 + 0.5}" height="${F * frets}" fill="#26364B"/>`; }
  s += `<rect x="${x0 - 2}" y="${y0 - 3}" width="${S * 5 + 4}" height="4" fill="#26364B"/>`; for (let f = 1; f <= frets; f++) s += `<rect x="${x0 - 2}" y="${y0 + F * f - 1}" width="${S * 5 + 4}" height="1.5" fill="#8A7A5C"/>`;
  const x = x0 + g.string * S; s += g.fret === 0 ? `<circle cx="${x}" cy="${y0 + 6}" r="5.5" fill="#fff" stroke="#EF5350" stroke-width="2.5"/>` : `<circle cx="${x}" cy="${y0 + F * g.fret - F / 2}" r="7" fill="#EF5350" stroke="#26364B" stroke-width="1.5"/><text x="${x}" y="${y0 + F * g.fret - F / 2 + 3.5}" text-anchor="middle" font-size="10" fill="#fff">${g.fret}</text>`;
  return `<svg class="neufb" viewBox="0 0 ${w} ${h}" width="${w * 1.5}" font-family="Atkinson Hyperlegible, system-ui, sans-serif" font-weight="700" fill="#26364B" aria-hidden="true">${s}</svg>`;
}

/** Kasten „Neu in diesem Level“ für die Level-Karte. Die Notensystem-Bilder (Canvas) setzt fillFresh ein. */
export function freshBox(level) {
  const keys = (level.fresh || []).filter(k => { try { N(k); return true; } catch (e) { return false; } }); if (!keys.length || level.master || level.endless) return '';
  const gt = isGuitar(), clef = level.clef === 'grand' ? 'treble' : level.clef;
  const tiles = keys.map(k => { const n = N(k), pos = describePos(staffPos(n, clef), clef), where = gt ? gripText(midiOf(n)) : keyWhere(n);
    return `<div class="neu1"><div class="neupics"><div data-fstaff="${k}" data-clef="${clef}"></div>${gt ? guitarSvg(n) : pianoSvg(n)}</div><p><b class="neuname">${nameHtml(n)}</b><span class="neutxt"><br>${$t('Im Notensystem:')} ${pos}<br>${gt ? $t('Auf der Gitarre:') : $t('Auf dem Klavier:')} ${where}</span></p></div>`; }).join('');
  return `<div class="neubox${keys.length > 2 ? ' viele' : ''}"><h3>${keys.length === 1 ? $t('Neue Note in diesem Level') : $t('Neue Noten in diesem Level')}</h3><div class="neulist">${tiles}</div></div>`;
}
export function fillFresh(root, staffCanvas) { root.querySelectorAll('[data-fstaff]').forEach(e => e.appendChild(staffCanvas(N(e.dataset.fstaff), e.dataset.clef))); }
