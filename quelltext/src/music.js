// Zentrale Musikdefinition: Notennamen, Oktaven, Frequenzen, Notensystem-Positionen.
// Eine Note ist {step, alt, key}: step = diatonische Schritte ab c¹ (0), alt = -1/0/+1.
import { EN, $t } from './lang.js';
export const LETTERS = ['c', 'd', 'e', 'f', 'g', 'a', 'h'];
const SEMI = [0, 2, 4, 5, 7, 9, 11];
const SUP = ['', '¹', '²', '³', '⁴'];

export function letterIdx(n) { return ((n.step % 7) + 7) % 7; }
export function octaveOf(n) { return Math.floor(n.step / 7); } // 0 = eingestrichen

/** Deutscher Stammname ohne Oktave: fis, b, es, as, des ... */
export function letterName(n) {
  const l = LETTERS[letterIdx(n)];
  if (!n.alt) return l;
  if (n.alt > 0) return l + 'is';
  if (l === 'h') return 'b';
  if (l === 'e' || l === 'a') return l + 's';
  return l + 'es';
}

export function nameParts(n) {
  const o = octaveOf(n); let base = letterName(n);
  if (o <= -2) base = base[0].toUpperCase() + base.slice(1);
  return { base, sup: o >= 0 ? String(o + 1) : '' };
}
/** Anzeige-Namen. Klavier: c¹, g², F. Gitarre (wie im Gitarrenheft): „hohes g“, „mittleres c“, „tiefes a“ – die Kennungen (key) bleiben immer gleich. */
let namer = null;
export function setNamer(fn) { namer = fn || null; }
/** Für die Schrift in der Spielwelt: Stammname plus kleiner Zusatz (Oktavzahl oder hoch/mittel/tief). */
export function shownParts(n) { if (namer) { const r = namer(n); return { base: r.base, sup: r.tag, word: true }; } if (EN) return { base: shownLetter(n), sup: String(octaveOf(n) + 4), sub: true }; return nameParts(n); }
export function nameStr(n) { if (namer) return namer(n).full; if (EN) return shownLetter(n) + (octaveOf(n) + 4); const p = nameParts(n); return p.base + (p.sup ? SUP[+p.sup] : ''); }
export function nameHtml(n) { if (namer) return namer(n).full; if (EN) return `${shownLetter(n)}<sub>${octaveOf(n) + 4}</sub>`; const p = nameParts(n); return p.base + (p.sup ? `<sup>${p.sup}</sup>` : ''); }
// Englische Notennamen: C D E F G A B (deutsches h = B, deutsches b = B♭), Vorzeichen als ♯/♭, Oktave wissenschaftlich (c¹ = C4, kleines c = C3, großes C = C2).
// Intern (Kennungen, Antworten, Statistik) bleiben die deutschen Namen; nur die Anzeige wechselt.
const ACC_SIGN = { 1: '♯', '-1': '♭' };
/** Angezeigter Stammname ohne Oktave: deutsch fis, b, es … – englisch F♯, B♭, E♭ … */
export function shownLetter(n) { if (!EN) return letterName(n); const l = LETTERS[letterIdx(n)]; return (l === 'h' ? 'B' : l.toUpperCase()) + (n.alt ? ACC_SIGN[n.alt] : ''); }
/** Deutscher Stammname (wie in den Antwortknöpfen: c, fis, b, h …) → angezeigter Name. */
export function showName(g) { if (!EN) return g; try { return shownLetter(N(g)); } catch (e) { return g; } }

function make(step, alt) {
  const n = { step, alt: alt || 0 }; const p = nameParts(n); n.key = p.base + p.sup; return n;
}
export function note(step, alt = 0) { return make(step, alt); }

/** Parser für Schlüssel wie 'c1', 'fis1', 'b1', 'es2', 'c' (klein), 'G' (groß). */
export function N(id) {
  const m = /^(es|as|b|[acdefgh](?:is|es)?)(\d)?$/i.exec(id);
  if (!m) throw new Error('Unbekannte Note: ' + id);
  const upper = m[1][0] !== m[1][0].toLowerCase(); const s = m[1].toLowerCase();
  let letter, alt = 0;
  if (s === 'b') { letter = 'h'; alt = -1; } else if (s === 'es') { letter = 'e'; alt = -1; }
  else if (s === 'as') { letter = 'a'; alt = -1; }
  else { letter = s[0]; if (s.endsWith('is')) alt = 1; else if (s.length > 1) alt = -1; }
  const o = upper ? -2 : (m[2] ? +m[2] - 1 : -1);
  if (upper && m[2]) throw new Error('Unbekannte Note: ' + id);
  return make(LETTERS.indexOf(letter) + 7 * o, alt);
}

export function midiOf(n) { return 60 + octaveOf(n) * 12 + SEMI[letterIdx(n)] + n.alt; }
export function freqOfMidi(midi, a4 = 440) { return a4 * Math.pow(2, (midi - 69) / 12); }
export function midiOfFreq(f, a4 = 440) { return 69 + 12 * Math.log2(f / a4); }

const SHARP = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]];
const FLAT = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
export function noteOfMidi(midi, preferFlat = false) {
  const pc = ((midi % 12) + 12) % 12; const [l, alt] = (preferFlat ? FLAT : SHARP)[pc];
  return make(l + 7 * (Math.floor(midi / 12) - 5), alt);
}

export const CLEFS = { treble: { bottom: 2 }, bass: { bottom: -10 }, grand: { bottom: -4 } };
/** Linien des Systems als Positionen. Im großen System liegen Bass (unten) und Violine (oben) so, dass c¹ genau dazwischen sitzt. */
export function staffLines(clef) { return clef === 'grand' ? [-6, -4, -2, 0, 2, 6, 8, 10, 12, 14] : [0, 2, 4, 6, 8]; }
export function stemUp(pos, clef) { return clef === 'grand' ? (pos >= 4 ? pos < 10 : pos < -2) : pos < 4; }
/** Position im System: 0 = unterste Linie, 1 = erster Zwischenraum ... */
export function staffPos(n, clef) { return n.step - CLEFS[clef].bottom; }
export function ledgerPositions(pos, clef) {
  const out = [];
  if (clef === 'grand') { if (pos === 4) out.push(4); for (let p = -8; p >= pos; p -= 2) out.push(p); for (let p = 16; p <= pos; p += 2) out.push(p); return out; }
  for (let p = -2; p >= pos; p -= 2) out.push(p);
  for (let p = 10; p <= pos; p += 2) out.push(p);
  return out;
}
export function describePos(pos, clef) {
  if (EN) return describePosEn(pos, clef);
  if (clef === 'grand') return pos >= 4 ? describePos(pos - 6) + ' im Violinschlüssel' : describePos(pos + 6) + ' im Bassschlüssel';
  if (pos < 0 || pos > 8) { const below = pos < 0, d = below ? -pos : pos - 8, side = below ? 'unter' : 'über';
    return d === 1 ? `direkt ${side} dem System` : d % 2 === 0 ? `${d / 2}. Hilfslinie ${side} dem System` : `${side} der ${(d - 1) / 2}. Hilfslinie`; }
  return pos % 2 === 0 ? `${pos / 2 + 1}. Linie` : `${(pos + 1) / 2}. Zwischenraum`;
}
const ord = k => k + (k === 1 ? 'st' : k === 2 ? 'nd' : k === 3 ? 'rd' : 'th');
function describePosEn(pos, clef) {
  if (clef === 'grand') return pos >= 4 ? describePosEn(pos - 6) + ' in the treble clef' : describePosEn(pos + 6) + ' in the bass clef';
  if (pos < 0 || pos > 8) { const below = pos < 0, d = below ? -pos : pos - 8, side = below ? 'below' : 'above';
    return d === 1 ? `just ${side} the staff` : d % 2 === 0 ? `${ord(d / 2)} ledger line ${side} the staff` : `${side} the ${ord((d - 1) / 2)} ledger line`; }
  return pos % 2 === 0 ? `${ord(pos / 2 + 1)} line` : `${ord((pos + 1) / 2)} space`;
}

/** Vergleich gespielter Ton / gesuchter Ton. */
export function classify(targetMidi, heardMidi) {
  if (heardMidi === targetMidi) return 'correct';
  if ((((heardMidi - targetMidi) % 12) + 12) % 12 === 0) return heardMidi > targetMidi ? 'octave-high' : 'octave-low';
  return 'wrong';
}
/** Hinweis bei Oktav-Verwechslung mit der richtigen Anzahl: „eine Oktave zu tief“, „zwei Oktaven zu hoch“ … */
export function octaveMiss(targetMidi, heardMidi) {
  const n = Math.round(Math.abs(heardMidi - targetMidi) / 12), dir = heardMidi < targetMidi ? $t('tief') : $t('hoch');
  if (n === 1) return $t`eine Oktave zu ${dir}`;
  return $t`${n === 2 ? $t('zwei') : n === 3 ? $t('drei') : String(n)} Oktaven zu ${dir}`;
}

// ---------- Tonart (Generalvorzeichen) ----------
const KS_SHARPS = [3, 0, 4, 1, 5, 2, 6], KS_FLATS = [6, 2, 5, 1, 4, 0, 3]; // f c g d a e h  /  h e a d g c f
/** Vorzeichen der Tonart je Stammton (0 = c … 6 = h): +1, -1 oder 0. fifths: +n Kreuze, -n Bes. */
export function keyAlts(fifths) { const a = [0, 0, 0, 0, 0, 0, 0], f = Math.max(-7, Math.min(7, Math.round(+fifths || 0))); for (let i = 0; i < Math.abs(f); i++) a[(f > 0 ? KS_SHARPS : KS_FLATS)[i]] = f > 0 ? 1 : -1; return a; }
/** Wo die Vorzeichen der Tonart im System stehen (Position wie staffPos), in der üblichen Reihenfolge. */
export function keySigPositions(fifths, clef) {
  const f = Math.max(-7, Math.min(7, Math.round(+fifths || 0))), treble = f > 0 ? [8, 5, 9, 6, 3, 7, 4] : [4, 7, 3, 6, 2, 5, 1], d = clef === 'bass' ? -2 : 0;
  return treble.slice(0, Math.abs(f)).map(p => p + d);
}
/** Welches Zeichen vor die Note gehört, wenn die Tonart gilt: null = keins, 0 = Auflösungszeichen, ±1 = Kreuz/Be. mem: im Takt schon gesetzte Zeichen (step → alt). */
export function shownAcc(n, fifths, mem) { const want = mem && n.step in mem ? mem[n.step] : keyAlts(fifths)[letterIdx(n)]; if (mem) mem[n.step] = n.alt; return n.alt === want ? null : n.alt; }
/** Kurzer Name einer Tonart für die Auswahl: „ohne ♯/♭“, „2 ♯“, „3 ♭“. */
export function keyName(fifths) { const f = Math.max(-7, Math.min(7, Math.round(+fifths || 0))); return f ? `${Math.abs(f)} ${f > 0 ? '♯' : '♭'}` : EN ? 'no ♯/♭' : 'ohne ♯/♭'; }
/** Bereich, in dem eine Note im Spiel ganz zu sehen ist: höchstens drei Hilfslinien unter oder über dem System. */
export const VIS_LO = -6, VIS_HI = 14;
/** Wie eine Note im System gezeigt wird: im gewünschten Schlüssel, sonst im anderen Schlüssel, sonst mit 8va/8vb (oct: +1 = eine Oktave höher klingend als gezeigt). */
export function fitPos(n, clef, allowOther = false) {
  const p = staffPos(n, clef); if (p >= VIS_LO && p <= VIS_HI) return { clef, pos: p, oct: 0 };
  if (allowOther && clef !== 'grand') { const o = clef === 'bass' ? 'treble' : 'bass', q = staffPos(n, o); if (q >= VIS_LO && q <= VIS_HI) return { clef: o, pos: q, oct: 0 }; }
  let oct = 0, q = p; while (q > VIS_HI && oct < 3) { q -= 7; oct++; } while (q < VIS_LO && oct > -3) { q += 7; oct--; } return { clef, pos: q, oct };
}
