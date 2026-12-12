// Eigenes Stück: Noten aus einer Datei (MusicXML, MIDI) oder selbst eingetippt. Immer einstimmig, mit Notenwerten und Pausen.
// Hier steht nur die Logik (läuft auch ohne Browser, damit sie sich testen lässt). Die Bildschirme sind in pieceui.js.
import { N, midiOf, noteOfMidi, note, letterIdx } from './music.js';

export const MAX_NOTES = 600, MAX_PIECES = 20, MIN_MIDI = 36, MAX_MIDI = 96, DEFAULT_BPM = 80;
const EPS = 1e-4, GRID = 48; // Zeiten auf 1/48 Viertel runden (reicht für Sechzehntel, Triolen, Zweiunddreißigstel)
const q = x => Math.round(x * GRID) / GRID;
const clampBpm = b => Math.max(30, Math.min(240, Math.round(+b || DEFAULT_BPM)));
/** Länge eines Takts in Vierteln. */
export function barLen(p) { return (p.num || 4) * 4 / (p.den || 4); }
/** Zählzeit in Vierteln: im 6/8-, 9/8-, 12/8-Takt die punktierte Viertel, sonst der Nenner. */
export function pulseOf(p) { const num = p.num || 4, den = p.den || 4; return den === 8 && num % 3 === 0 && num > 3 ? 1.5 : 4 / den; }

// ---------- Noten als Text: 'c1 d1:2 -:1 fis1:0.5' (Viertel = 1, '-' = Pause) ----------
const fmt = b => String(Math.round(b * 1000) / 1000);
export function notesToText(notes) { return notes.map(n => (n.key || '-') + (Math.abs(n.beats - 1) < EPS ? '' : ':' + fmt(n.beats))).join(' '); }
export function textToNotes(text) {
  const out = []; for (const tok of String(text || '').split(/\s+/)) { if (!tok || tok === '|') continue; const [k, d] = tok.split(':'), beats = d ? +d : 1; if (!(beats > 0) || beats > 64) continue;
    if (k === '-') { out.push({ key: null, beats }); continue; } let n; try { n = N(k); } catch (e) { continue; } const m = midiOf(n); if (m < MIN_MIDI || m > MAX_MIDI) continue; out.push({ key: n.key, beats }); if (out.length >= MAX_NOTES) break; }
  return out;
}
/** Aufräumen: nur gültige Felder, Pausen am Anfang und Ende weg, Pausen hintereinander zusammenfassen. */
export function cleanPiece(p) {
  let notes = (Array.isArray(p.notes) ? p.notes : textToNotes(p.n)).map(n => ({ key: n.key || null, beats: q(n.beats) })).filter(n => n.beats > 0);
  while (notes.length && !notes[0].key) notes.shift(); while (notes.length && !notes[notes.length - 1].key) notes.pop();
  const merged = []; for (const n of notes) { const l = merged[merged.length - 1]; if (!n.key && l && !l.key) l.beats = q(l.beats + n.beats); else merged.push(n); }
  const set = cleanSet(p.set != null ? p.set : p.s);
  const num = [2, 3, 4, 5, 6, 7, 9, 12].includes(+p.num) ? +p.num : 4, den = [2, 4, 8].includes(+p.den) ? +p.den : 4, bl = num * 4 / den; let pickup = q(+p.pickup || 0); if (!(pickup > 0 && pickup < bl)) pickup = 0;
  return { id: String(p.id || Math.random().toString(36).slice(2, 10)).slice(0, 16), title: String(p.title || 'Mein Stück').trim().slice(0, 40) || 'Mein Stück', clef: p.clef === 'bass' ? 'bass' : 'treble', fifths: Math.max(-7, Math.min(7, Math.round(+p.fifths || 0))), num, den, bpm: clampBpm(p.bpm), pickup, notes: set ? [] : merged.slice(0, MAX_NOTES), ...(set ? { set } : {}), at: +p.at || 0 };
}
// ---------- Notenvorrat: mehrstimmige Stücke (z. B. Klavier mit beiden Händen und Akkorden) werden nur kreuz und quer abgefragt ----------
export const MAX_SET = 160;
/** Jede Note mit ihrem Schlüssel aus dem Notenblatt, ohne Doppelte, von tief nach hoch. Text: 'cis1 e1 Cis@b'. */
export function cleanSet(v) {
  if (v == null || v === '') return null; const list = typeof v === 'string' ? v.split(/\s+/).filter(Boolean).map(t => { const [k, c] = t.split('@'); return { key: k, clef: c === 'b' ? 'bass' : 'treble' }; }) : Array.isArray(v) ? v : [];
  const out = [], seen = new Set(); for (const e of list) { if (!e || !e.key) continue; let n; try { n = N(e.key); } catch (x) { continue; } const m = midiOf(n); if (m < MIN_MIDI || m > MAX_MIDI) continue; const clef = e.clef === 'bass' ? 'bass' : 'treble', id = n.key + '@' + clef; if (seen.has(id)) continue; seen.add(id); out.push({ key: n.key, clef }); if (out.length >= MAX_SET) break; }
  out.sort((a, b) => (a.clef === b.clef ? 0 : a.clef === 'treble' ? -1 : 1) || midiOf(N(a.key)) - midiOf(N(b.key)) || a.key.localeCompare(b.key)); return out.length ? out : null;
}
export function setToText(set) { return (set || []).map(e => e.key + (e.clef === 'bass' ? '@b' : '')).join(' '); }
/** Alle Noten einer Stimmen-Sammlung (Foto, Datei) als Notenvorrat – jede Note in dem Schlüssel, in dem sie auf dem Blatt steht. */
export function setOf(score, clefFor) {
  const list = []; for (const v of score.voices) for (const e of v.events) { if (e.midi < MIN_MIDI || e.midi > MAX_MIDI) continue; const n = e.step != null ? note(e.step, e.alt) : noteOfMidi(e.midi, v.flat); list.push({ key: n.key, clef: clefFor ? clefFor(e, v) : e.clef || v.clef }); }
  const all = score.voices.flatMap(v => v.events), fifths = score.voices.length ? score.voices[0].fifths || 0 : 0, bass = list.filter(e => e.clef === 'bass').length;
  const v0 = score.voices[0] || {}; return cleanPiece({ clef: bass > list.length / 2 ? 'bass' : 'treble', fifths, num: v0.num, den: v0.den, bpm: v0.bpm, set: list, notes: [], count: all.length });
}
/** So liegt ein Stück im Spielstand (kompakt). */
export function packPiece(p) { const c = cleanPiece(p); return { id: c.id, title: c.title, clef: c.clef, ...(c.fifths ? { fifths: c.fifths } : {}), num: c.num, den: c.den, bpm: c.bpm, pickup: c.pickup, n: notesToText(c.notes), ...(c.set ? { s: setToText(c.set) } : {}), at: c.at }; }
export function unpackPiece(s) { return cleanPiece({ ...s, notes: undefined, set: undefined }); }
/** Die verschiedenen Noten eines Stücks, von tief nach hoch. */
export function pieceKeys(p) { return [...new Set(p.set ? p.set.map(e => e.key) : p.notes.filter(n => n.key).map(n => n.key))].sort((a, b) => midiOf(N(a)) - midiOf(N(b)) || a.localeCompare(b)); }
export function noteCount(p) { return p.set ? p.set.length : p.notes.filter(n => n.key).length; }
/** Für die Lied-Szene: Noten mit Einsatzzeit, Pausen als eigene Einträge. */
export function toSong(p) {
  let t = 0; const notes = p.notes.map(n => { const o = { key: n.key, rest: !n.key, beats: n.beats, t0: t }; t = q(t + n.beats); return o; });
  return { id: 'p-' + p.id, piece: p.id, title: p.title, from: 'Eigenes Stück', clef: p.clef, fifths: p.fifths || 0, meter: barLen(p), num: p.num, den: p.den, pulse: pulseOf(p), pickup: p.pickup || 0, bpm: p.bpm, notes, beats: t, keys: pieceKeys(p) };
}

// ---------- Stücke im Profil (mit Löschmarke, damit ein gelöschtes Stück beim Abgleich nicht wiederkommt) ----------
export function pieces(profile) { return (profile.pieces || []).filter(s => s && !s.del).map(unpackPiece); }
export function pieceById(profile, id) { const s = (profile.pieces || []).find(x => x && x.id === id && !x.del); return s ? unpackPiece(s) : null; }
export function savePiece(profile, p, now = Date.now()) { const list = profile.pieces = profile.pieces || [], s = packPiece({ ...p, at: now }), i = list.findIndex(x => x && x.id === s.id); if (i >= 0) list[i] = s; else list.push(s); return unpackPiece(s); }
export function deletePiece(profile, id, now = Date.now()) { const list = profile.pieces || [], i = list.findIndex(x => x && x.id === id); if (i >= 0) list[i] = { id, del: true, at: now }; if (profile.songs) { delete profile.songs['p-' + id]; delete profile.songs['g-p-' + id]; } }
export function mergePieces(a, b) {
  const m = new Map(); for (const s of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) { if (!s || typeof s !== 'object' || !s.id) continue; const o = m.get(s.id); if (!o || (+s.at || 0) >= (+o.at || 0)) m.set(s.id, s); }
  return [...m.values()].sort((x, y) => (+x.at || 0) - (+y.at || 0)).slice(-MAX_PIECES * 2);
}

// ---------- Teilen per Link ----------
const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = t => { const s = atob(t.replace(/-/g, '+').replace(/_/g, '/')); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
export function encodePiece(p) { const s = packPiece(p); return b64(new TextEncoder().encode(JSON.stringify([1, s.title, s.clef === 'bass' ? 1 : 0, s.num, s.den, s.bpm, s.pickup, s.n, s.fifths || 0, s.s || '']))); }
export function decodePiece(text) {
  let a; try { a = JSON.parse(new TextDecoder().decode(unb64(String(text).trim()))); } catch (e) { throw new Error('Dieser Link ist unvollständig oder beschädigt.'); }
  if (!Array.isArray(a) || a[0] !== 1) throw new Error('Dieser Link passt nicht zu dieser Fassung des Spiels.');
  const p = cleanPiece({ title: a[1], clef: a[2] ? 'bass' : 'treble', num: a[3], den: a[4], bpm: a[5], pickup: a[6], n: a[7], fifths: a[8], s: a[9] || null }); if (!noteCount(p)) throw new Error('In diesem Link stecken keine Noten.'); return p;
}

// ---------- Bearbeiten ----------
export const DURS = [[4, 'Ganze'], [2, 'Halbe'], [1, 'Viertel'], [0.5, 'Achtel'], [0.25, 'Sechzehntel']];
/** Grundwert und Punkt eines Notenwerts (für die Knöpfe im Editor). */
export function durParts(beats) { for (const [d] of DURS) { if (Math.abs(beats - d) < EPS) return { base: d, dot: false }; if (Math.abs(beats - d * 1.5) < EPS) return { base: d, dot: true }; } return { base: null, dot: false }; }
/** Eine Note einen Schritt im Notensystem hoch oder runter (ohne Vorzeichen). */
export function stepKey(key, dir) { const n = N(key), m = note(n.step + dir, 0), midi = midiOf(m); return midi < MIN_MIDI || midi > MAX_MIDI ? key : m.key; }
export function altKey(key, alt) { const n = N(key), m = note(n.step, alt), midi = midiOf(m); return midi < MIN_MIDI || midi > MAX_MIDI ? key : m.key; }
/** Der Notenname (0 = c … 6 = h) in der Oktave, die am nächsten an der vorigen Note liegt. */
export function nearKey(letter, prevKey, clef) {
  const ref = prevKey ? N(prevKey).step : clef === 'bass' ? -5 : 3; let best = null;
  for (let o = -3; o <= 5; o++) { const s = letter + 7 * o, m = midiOf(note(s, 0)); if (m < MIN_MIDI || m > MAX_MIDI) continue; if (best == null || Math.abs(s - ref) < Math.abs(best - ref)) best = s; }
  return note(best, 0).key;
}
export function letterOf(key) { return letterIdx(N(key)); }
/** Taktstriche: nach welchen Noten (Index) ein Takt endet. */
export function barEnds(p) { const bl = barLen(p), pk = p.pickup || 0, out = []; let t = 0; p.notes.forEach((n, i) => { t = q(t + n.beats); const off = t - pk; if ((pk && Math.abs(off) < EPS) || (off > EPS && Math.abs(off / bl - Math.round(off / bl)) < EPS)) out.push(i); }); return out; }

// ---------- Mini-XML (MusicXML ist einfach genug; so läuft der Import überall gleich) ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unent = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] != null ? ENT[e] : m));
export function parseXml(src) {
  const root = { name: '#root', attrs: {}, kids: [], text: '' }, stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>\[]*(?:\[[\s\S]*?\])?[^>]*>|<\/([^\s>]+)\s*>|<([^\s>\/!?]+)((?:\s+[^\s=>\/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) { const top = stack[stack.length - 1];
    if (m[1] != null) top.text += m[1];
    else if (m[2]) { if (stack.length > 1) stack.pop(); }
    else if (m[3]) { const el = { name: m[3].replace(/^.*:/, ''), attrs: {}, kids: [], text: '' }; if (m[4]) { const ar = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let a; while ((a = ar.exec(m[4]))) el.attrs[a[1]] = unent(a[2] != null ? a[2] : a[3]); } top.kids.push(el); if (!m[5]) stack.push(el); }
    else if (m[6]) top.text += unent(m[6]); }
  return root;
}
const kid = (el, name) => (el ? el.kids.find(k => k.name === name) : null) || null;
const kids = (el, name) => (el ? el.kids.filter(k => k.name === name) : []);
const txt = (el, name) => { const k = kid(el, name); return k ? k.text.trim() : ''; };
const find = (el, name) => { if (!el) return null; for (const k of el.kids) { if (k.name === name) return k; const f = find(k, name); if (f) return f; } return null; };

const STEP = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 }, SEMI = [0, 2, 4, 5, 7, 9, 11];
const UNIT = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 };
/**
 * MusicXML lesen. Ergebnis: { title, voices: [{ label, clef, num, den, bpm, pickup, count, chords, events }] }.
 * Jede Stimme (Instrument, Notenzeile, Stimme in der Zeile) wird einzeln angeboten.
 */
export function parseMusicXML(text) {
  const doc = parseXml(String(text)), score = kid(doc, 'score-partwise');
  if (!score) throw new Error(kid(doc, 'score-timewise') ? 'Diese Datei ist „taktweise“ gespeichert. Bitte exportiere sie noch einmal als normales MusicXML.' : 'Das ist keine MusicXML-Datei.');
  const title = txt(kid(score, 'work'), 'work-title') || txt(score, 'movement-title') || '', names = {}; for (const sp of kids(kid(score, 'part-list'), 'score-part')) names[sp.attrs.id] = txt(sp, 'part-name');
  const voices = [], parts = kids(score, 'part');
  parts.forEach((part, pi) => {
    let div = 1, pos = 0, last = 0, num = 0, den = 0, bpm = 0, pickup = 0, staves = 1, fifths = null; const clefs = {}, ev = []; let mi = 0;
    for (const meas of kids(part, 'measure')) { const start = pos; let end = pos;
      for (const el of meas.kids) {
        if (el.name === 'attributes') { const d = +txt(el, 'divisions'); if (d > 0) div = d; const tm = kid(el, 'time'); if (tm && !num) { num = parseInt(txt(tm, 'beats'), 10) || 0; den = parseInt(txt(tm, 'beat-type'), 10) || 0; } const st = +txt(el, 'staves'); if (st > 1) staves = st; const ky = kid(el, 'key'); if (ky && fifths == null && txt(ky, 'fifths') !== '') fifths = Math.max(-7, Math.min(7, parseInt(txt(ky, 'fifths'), 10) || 0));
          for (const c of kids(el, 'clef')) { const no = +(c.attrs.number || 1); if (!clefs[no]) clefs[no] = { sign: txt(c, 'sign'), oct: +txt(c, 'clef-octave-change') || 0 }; } }
        else if (el.name === 'direction' || el.name === 'sound') { const s = el.name === 'sound' ? el : find(el, 'sound'); if (!bpm && s && +s.attrs.tempo > 0) bpm = +s.attrs.tempo; const mt = find(el, 'metronome'); if (!bpm && mt && +txt(mt, 'per-minute') > 0) bpm = +txt(mt, 'per-minute') * (UNIT[txt(mt, 'beat-unit')] || 1) * (kid(mt, 'beat-unit-dot') ? 1.5 : 1); }
        else if (el.name === 'backup') pos = q(pos - (+txt(el, 'duration') || 0) / div);
        else if (el.name === 'forward') { pos = q(pos + (+txt(el, 'duration') || 0) / div); end = Math.max(end, pos); }
        else if (el.name === 'note') { if (kid(el, 'grace') || kid(el, 'cue')) continue; const dur = q((+txt(el, 'duration') || 0) / div), chord = !!kid(el, 'chord'), on = chord ? last : pos; if (!chord) { last = pos; pos = q(pos + dur); end = Math.max(end, pos); }
          const pit = kid(el, 'pitch'); if (!pit || dur <= 0) continue; const st = STEP[txt(pit, 'step')], alt = Math.round(+txt(pit, 'alter') || 0), oct = +txt(pit, 'octave'); if (st == null || !isFinite(oct)) continue;
          const ties = kids(el, 'tie').map(t => t.attrs.type); ev.push({ staff: +txt(el, 'staff') || 1, voice: txt(el, 'voice') || '1', on, dur, step: Math.abs(alt) > 1 ? null : st + 7 * (oct - 4), alt, midi: 12 * (oct + 1) + SEMI[st] + alt, tieStop: ties.includes('stop'), tieStart: ties.includes('start') }); } }
      pos = end; if (mi === 0 && num && den) { const len = q(end - start), bl = num * 4 / den; if (len > EPS && len < bl - EPS) pickup = len; } mi++; }
    const groups = new Map(); for (const e of ev) { const k = e.staff + '/' + e.voice; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
    const perStaff = {}; for (const k of groups.keys()) { const s = k.split('/')[0]; perStaff[s] = (perStaff[s] || 0) + 1; }
    const pname = names[part.attrs.id] || (parts.length > 1 ? 'Stimme ' + (pi + 1) : '');
    for (const [k, list] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de', { numeric: true }))) { const [s] = k.split('/'), c = clefs[+s] || clefs[1] || { sign: 'G', oct: 0 }, shift = -12 * c.oct;
      const events = list.map(e => ({ on: e.on, dur: e.dur, midi: e.midi + shift, step: e.step == null ? null : e.step - 7 * c.oct, alt: e.alt, tieStop: e.tieStop, tieStart: e.tieStart })), avg = events.reduce((a, e) => a + e.midi, 0) / events.length;
      const vi = [...groups.keys()].filter(x => x.startsWith(s + '/')).sort((a, b) => a.localeCompare(b, 'de', { numeric: true })).indexOf(k) + 1;
      const label = [pname, staves > 1 ? (+s === 1 ? 'rechte Hand' : +s === 2 ? 'linke Hand' : 'Zeile ' + s) : '', perStaff[s] > 1 ? vi + '. Stimme' : ''].filter(Boolean).join(' · ') || 'Melodie';
      voices.push({ label, clef: c.sign === 'F' ? 'bass' : c.sign === 'G' ? 'treble' : avg >= 58 ? 'treble' : 'bass', num: num || 4, den: den || 4, bpm: clampBpm(bpm), pickup, fifths: fifths || 0, count: new Set(events.map(e => e.on)).size, chords: hasChords(events), events }); }
  });
  if (!voices.length) throw new Error('In dieser Datei habe ich keine Noten gefunden.');
  return { title, voices };
}
function hasChords(events) { const seen = new Set(); for (const e of events) { if (seen.has(e.on)) return true; seen.add(e.on); } return false; }

/** Aus den Ereignissen einer Stimme eine einstimmige Linie machen. pick: 'top' (oberste Note eines Akkords) oder 'bottom'. */
export function lineOf(voice, pick = 'top') {
  const byOn = new Map(); for (const e of voice.events) { const o = byOn.get(e.on); if (!o || (pick === 'bottom' ? e.midi < o.midi : e.midi > o.midi)) byOn.set(e.on, e); }
  const seq = [...byOn.values()].sort((a, b) => a.on - b.on), kept = [];
  for (const e of seq) { const l = kept[kept.length - 1]; if (l && e.tieStop && l.tie && l.midi === e.midi && Math.abs(l.on + l.dur - e.on) < EPS) { l.dur = q(l.dur + e.dur); l.tie = e.tieStart; continue; } kept.push({ on: e.on, dur: e.dur, midi: e.midi, step: e.step, alt: e.alt, tie: e.tieStart }); }
  const notes = []; let t = kept.length ? kept[0].on : 0; const first = t;
  for (const e of kept) { if (e.midi < MIN_MIDI || e.midi > MAX_MIDI) continue; if (e.on > t + EPS) notes.push({ key: null, beats: q(e.on - t) }); else if (e.on < t - EPS && notes.length) { const l = notes[notes.length - 1]; l.beats = q(l.beats - (t - e.on)); if (l.beats <= EPS) notes.pop(); }
    const n = e.step != null ? note(e.step, e.alt) : noteOfMidi(e.midi, voice.flat); notes.push({ key: n.key, beats: e.dur }); t = q(e.on + e.dur); }
  const bl = voice.num * 4 / voice.den, p0 = voice.pickup || 0; let pickup; if (first < p0 - EPS) pickup = q(p0 - first); else { const w = q((first - p0) % bl); pickup = w < EPS || bl - w < EPS ? 0 : q(bl - w); }
  return cleanPiece({ clef: voice.clef, fifths: voice.fifths || 0, num: voice.num, den: voice.den, bpm: voice.bpm, pickup, notes });
}

// ---------- MIDI-Datei ----------
/** MIDI lesen (Format 0 und 1). shift: bei der Gitarre +12, weil sie eine Oktave höher notiert wird, als sie klingt. */
export function parseMidi(buf, shift = 0) {
  const d = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let p = 0; const u32 = () => (d[p++] << 24 | d[p++] << 16 | d[p++] << 8 | d[p++]) >>> 0, u16 = () => d[p++] << 8 | d[p++], str = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d[p++]); return s; };
  if (str(4) !== 'MThd') throw new Error('Das ist keine MIDI-Datei.'); const hl = u32(), format = u16(), ntr = u16(), divv = u16(); p = 8 + hl; if (divv & 0x8000) throw new Error('Diese MIDI-Datei nutzt eine Zeitangabe, die ich nicht lesen kann.'); if (format > 1) throw new Error('Dieses MIDI-Format (Typ 2) kann ich nicht lesen.');
  let tempo = 0, num = 0, den = 0, sf = null; const tracks = [];
  for (let ti = 0; ti < ntr && p < d.length - 8; ti++) { if (str(4) !== 'MTrk') break; const len = u32(), end = p + len; let tick = 0, run = 0, name = ''; const open = new Map(), notes = [];
    const vlq = () => { let v = 0, b; do { b = d[p++]; v = (v << 7) | (b & 127); } while (b & 128 && p < end); return v; };
    while (p < end) { tick += vlq(); let st = d[p]; if (st & 128) p++; else st = run;
      if (st === 0xFF) { const type = d[p++], l = vlq(); if (type === 0x51 && l === 3 && !tempo) tempo = 60000000 / (d[p] << 16 | d[p + 1] << 8 | d[p + 2]); else if (type === 0x58 && l >= 2 && !num) { num = d[p]; den = 1 << d[p + 1]; } else if (type === 0x59 && l >= 1 && sf == null) sf = d[p] > 127 ? d[p] - 256 : d[p]; else if (type === 0x03 && !name) { name = new TextDecoder('utf-8').decode(d.subarray(p, p + l)).trim(); } p += l; }
      else if (st === 0xF0 || st === 0xF7) { p += vlq(); }
      else { run = st; const hi = st & 0xF0, ch = st & 15; if (hi === 0xC0 || hi === 0xD0) { p += 1; continue; } const a = d[p++], b = d[p++];
        if (hi === 0x90 && b > 0) { const k = ch * 128 + a; if (!open.has(k)) open.set(k, tick); } else if (hi === 0x80 || (hi === 0x90 && b === 0)) { const k = ch * 128 + a, t0 = open.get(k); if (t0 != null) { open.delete(k); if (ch !== 9) notes.push({ ch, t0, t1: tick, midi: a }); } } } }
    p = end; if (notes.length) tracks.push({ name, notes }); }
  if (!tracks.length) throw new Error('In dieser MIDI-Datei habe ich keine Noten gefunden.');
  const g = 12, qz = t => Math.round(t / divv * g) / g, voices = [];
  for (const tr of tracks) { const chans = [...new Set(tr.notes.map(n => n.ch))].sort((a, b) => a - b);
    for (const ch of chans) { const raw = tr.notes.filter(n => n.ch === ch).map(n => ({ on: qz(n.t0), len: (n.t1 - n.t0) / divv, midi: n.midi + shift })).sort((a, b) => a.on - b.on), ons = [...new Set(raw.map(e => e.on))];
      const events = raw.map(e => { const nx = ons[ons.indexOf(e.on) + 1], gap = nx != null ? nx - e.on : null; let dur = gap != null && e.len >= gap * 0.5 - 0.02 ? gap : nearestValue(e.len); if (gap != null && dur > gap) dur = gap; return { on: e.on, dur: q(dur), midi: e.midi, step: null, alt: 0 }; }).filter(e => e.dur > 0);
      if (!events.length) continue; const avg = events.reduce((a, e) => a + e.midi, 0) / events.length;
      voices.push({ label: [tr.name || (tracks.length > 1 ? 'Spur ' + (tracks.indexOf(tr) + 1) : 'Melodie'), chans.length > 1 ? 'Kanal ' + (ch + 1) : ''].filter(Boolean).join(' · '), clef: avg >= 58 ? 'treble' : 'bass', num: [2, 3, 4, 5, 6, 7, 9, 12].includes(num) ? num : 4, den: [2, 4, 8].includes(den) ? den : 4, bpm: clampBpm(tempo || 120), pickup: 0, fifths: sf || 0, flat: sf != null && sf < 0, count: ons.length, chords: hasChords(events), events }); } }
  return { title: '', voices };
}
const VALUES = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.5, 2, 3, 4, 6, 8];
function nearestValue(len) { let best = VALUES[0]; for (const v of VALUES) if (Math.abs(v - len) < Math.abs(best - len)) best = v; return best; }

// ---------- Komprimiertes MusicXML (.mxl ist ein ZIP) ----------
async function inflate(bytes) { if (typeof DecompressionStream === 'undefined') throw new Error('Dieser Browser kann .mxl-Dateien nicht öffnen. Bitte exportiere das Stück als „MusicXML unkomprimiert“ (.musicxml).'); const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); }
export async function unzipMxl(buf) {
  const d = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(d.buffer, d.byteOffset, d.byteLength); let e = d.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('Diese .mxl-Datei ist beschädigt.');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = [];
  for (let i = 0; i < n && p + 46 <= d.length; i++) { if (dv.getUint32(p, true) !== 0x02014b50) break; const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true); files.push({ name: new TextDecoder().decode(d.subarray(p + 46, p + 46 + nl)), method, csize, off }); p += 46 + nl + el + cl; }
  const read = async f => { const nl = dv.getUint16(f.off + 26, true), el = dv.getUint16(f.off + 28, true), start = f.off + 30 + nl + el, raw = d.subarray(start, start + f.csize); return new TextDecoder().decode(f.method === 0 ? raw : await inflate(raw)); };
  let want = null; const cont = files.find(f => f.name === 'META-INF/container.xml'); if (cont) { const rf = find(parseXml(await read(cont)), 'rootfile'); if (rf) want = files.find(f => f.name === rf.attrs['full-path']); }
  want = want || files.find(f => !f.name.startsWith('META-INF') && /\.(musicxml|xml)$/i.test(f.name)); if (!want) throw new Error('In dieser .mxl-Datei steckt keine Notendatei.'); return read(want);
}
/** Eine Datei lesen – erkennt MusicXML, .mxl und MIDI am Inhalt. */
export async function readScoreFile(buf, shift = 0) {
  const d = buf instanceof Uint8Array ? buf : new Uint8Array(buf); if (d.length > 8e6) throw new Error('Diese Datei ist zu groß.');
  if (d[0] === 0x4D && d[1] === 0x54 && d[2] === 0x68 && d[3] === 0x64) return parseMidi(d, shift);
  if (d[0] === 0x50 && d[1] === 0x4B) return parseMusicXML(await unzipMxl(d));
  if (d[0] === 0x25 && d[1] === 0x50 && d[2] === 0x44 && d[3] === 0x46) throw new Error('Das ist ein PDF. Ein PDF enthält nur das Bild der Noten – bitte exportiere das Stück als MusicXML oder MIDI.');
  if ((d[0] === 0xFF && d[1] === 0xD8) || (d[0] === 0x89 && d[1] === 0x50) || (d[4] === 0x66 && d[5] === 0x74 && d[6] === 0x79 && d[7] === 0x70) || (d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46)) throw new Error('Das ist ein Bild. Fotos von Noten kann das Spiel noch nicht lesen – bitte lade eine MusicXML- oder MIDI-Datei oder tippe die Noten ein.');
  let text; if (d[0] === 0xFF && d[1] === 0xFE) text = new TextDecoder('utf-16le').decode(d); else if (d[0] === 0xFE && d[1] === 0xFF) text = new TextDecoder('utf-16be').decode(d); else text = new TextDecoder('utf-8').decode(d);
  if (!/<score-(partwise|timewise)/.test(text)) throw new Error('Diese Datei kann ich nicht lesen. Es gehen MusicXML (.musicxml, .xml, .mxl) und MIDI (.mid).'); return parseMusicXML(text);
}
