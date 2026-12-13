// Eigenes Stück: Import (MusicXML, .mxl, MIDI), einstimmige Linie, Speichern, Teilen, Bearbeiten.
import test from 'node:test'; import assert from 'node:assert/strict'; import zlib from 'node:zlib';
import * as P from '../src/piece.js'; import * as M from '../src/music.js'; import { mergeProfiles } from '../src/merge.js'; import * as V from '../src/save.js';

const note = (step, oct, dur, o = {}) => `<note>${o.chord ? '<chord/>' : ''}${o.grace ? '<grace/>' : ''}${o.rest ? '<rest/>' : `<pitch><step>${step}</step>${o.alter ? `<alter>${o.alter}</alter>` : ''}<octave>${oct}</octave></pitch>`}${o.grace ? '' : `<duration>${dur}</duration>`}${o.tie ? `<tie type="${o.tie}"/>` : ''}<voice>${o.voice || 1}</voice><type>quarter</type>${o.staff ? `<staff>${o.staff}</staff>` : ''}</note>`;
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>Tanz &amp; Lied</work-title></work>
<part-list><score-part id="P1"><part-name>Klavier</part-name></score-part></part-list>
<part id="P1">
<measure number="0" implicit="yes"><attributes><divisions>2</divisions><key><fifths>1</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>96</per-minute></metronome></direction-type><sound tempo="96"/></direction>
${note('D', 4, 2, { staff: 1 })}<backup><duration>2</duration></backup>${note('', 0, 2, { rest: true, voice: 5, staff: 2 })}</measure>
<measure number="1">${note('G', 4, 2, { staff: 1 })}${note('B', 4, 2, { staff: 1, chord: true })}${note('F', 4, 1, { alter: 1, staff: 1 })}${note('C', 5, 0, { grace: true, staff: 1 })}${note('G', 4, 1, { staff: 1 })}${note('A', 4, 2, { staff: 1, tie: 'start' })}
<backup><duration>6</duration></backup>${note('G', 2, 4, { voice: 5, staff: 2 })}${note('D', 3, 2, { voice: 5, staff: 2 })}</measure>
<measure number="2">${note('A', 4, 2, { staff: 1, tie: 'stop' })}${note('', 0, 2, { rest: true, staff: 1 })}${note('B', 4, 2, { alter: -1, staff: 1 })}
<backup><duration>6</duration></backup>${note('G', 2, 6, { voice: 5, staff: 2 })}</measure>
</part></score-partwise>`;

test('MusicXML: Stimmen, Schlüssel, Takt, Tempo, Auftakt', () => {
  const sc = P.parseMusicXML(XML); assert.equal(sc.title, 'Tanz & Lied'); assert.equal(sc.voices.length, 2);
  const [rh, lh] = sc.voices; assert.equal(rh.label, 'Klavier · rechte Hand'); assert.equal(lh.label, 'Klavier · linke Hand'); assert.equal(rh.clef, 'treble'); assert.equal(lh.clef, 'bass');
  assert.deepEqual([rh.num, rh.den, rh.bpm, rh.pickup], [3, 4, 96, 1]); assert.equal(rh.chords, true); assert.equal(lh.chords, false); assert.equal(rh.count, 7);
});
test('Einstimmige Linie: oberste oder unterste Note, Bindebögen, Pausen, Vorschläge fallen weg', () => {
  const sc = P.parseMusicXML(XML), top = P.lineOf(sc.voices[0], 'top'), bot = P.lineOf(sc.voices[0], 'bottom');
  assert.equal(P.notesToText(top.notes), 'd1 h1 fis1:0.5 g1:0.5 a1:2 - b1'); assert.equal(P.notesToText(bot.notes), 'd1 g1 fis1:0.5 g1:0.5 a1:2 - b1');
  assert.equal(top.pickup, 1); assert.deepEqual(P.barEnds(top), [0, 6], 'Taktstriche: nach dem Auftakt und am Ende – die gebundene Note ragt über den Taktstrich dazwischen');
  const lh = P.lineOf(sc.voices[1]); assert.equal(P.notesToText(lh.notes), 'G:2 d G:3'); assert.equal(lh.clef, 'bass'); assert.equal(lh.pickup, 0, 'die linke Hand beginnt erst auf der Eins');
  assert.deepEqual(P.pieceKeys(top), ['d1', 'fis1', 'g1', 'a1', 'b1', 'h1']); assert.equal(P.noteCount(top), 6);
});
test('MusicXML: Gitarren-Schlüssel (oktaviert), Doppelvorzeichen, Fehlerfälle', () => {
  const g = P.parseMusicXML(`<score-partwise><part id="a"><measure><attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef></attributes>${note('E', 2, 1)}${note('E', 4, 1)}${note('F', 3, 1, { alter: 2 })}</measure></part></score-partwise>`);
  assert.equal(P.notesToText(P.lineOf(g.voices[0]).notes), 'e e2 g1', 'klingend E → notiert kleines e; fisis wird als g geschrieben'); assert.equal(g.voices[0].label, 'Melodie'); assert.equal(g.voices[0].bpm, 80);
  assert.throws(() => P.parseMusicXML('<html></html>'), /keine MusicXML/); assert.throws(() => P.parseMusicXML('<score-timewise></score-timewise>'), /taktweise/); assert.throws(() => P.parseMusicXML('<score-partwise><part id="x"><measure></measure></part></score-partwise>'), /keine Noten/);
  const two = P.parseMusicXML(`<score-partwise><part id="a"><measure><attributes><divisions>1</divisions></attributes>${note('C', 5, 2)}<backup><duration>2</duration></backup>${note('E', 4, 1, { voice: 2 })}${note('F', 4, 1, { voice: 2 })}</measure></part></score-partwise>`);
  assert.deepEqual(two.voices.map(v => v.label), ['1. Stimme', '2. Stimme']); assert.equal(P.notesToText(P.lineOf(two.voices[1]).notes), 'e1 f1');
});
// ---- MIDI bauen ----
const vlq = n => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const track = ev => { const body = [...ev.flat(), 0, 0xFF, 0x2F, 0]; return [0x4D, 0x54, 0x72, 0x6B, (body.length >>> 24) & 255, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255, ...body]; };
const midi = (tracks, div = 480) => new Uint8Array([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, div >> 8, div & 255, ...tracks.flat()]);
const on = (dt, n, ch = 0) => [...vlq(dt), 0x90 | ch, n, 80], off = (dt, n, ch = 0) => [...vlq(dt), 0x80 | ch, n, 0];
test('MIDI: Tempo, Takt, Tonart, Notenwerte, Akkorde, Pausen', () => {
  const cond = track([[0, 0xFF, 0x51, 3, 0x07, 0xA1, 0x20], [0, 0xFF, 0x58, 4, 3, 2, 24, 8], [0, 0xFF, 0x59, 2, 0xFF, 0]]); // 120, 3/4, F-Dur (ein b)
  const mel = track([[0, 0xFF, 0x03, 3, 0x52, 0x48, 0x21], on(0, 65), on(0, 69), off(456, 65), off(0, 69), on(24, 70), off(228, 70), [...vlq(12), 0x90, 72, 80], [...vlq(240), 0x90, 72, 0], on(480, 60), off(960, 60)]);
  const sc = P.parseMidi(midi([cond, mel])); assert.equal(sc.voices.length, 1); const v = sc.voices[0]; assert.equal(v.label, 'RH!'); assert.deepEqual([v.num, v.den, v.bpm, v.flat, v.clef, v.chords], [3, 4, 120, true, 'treble', true]);
  assert.equal(P.notesToText(P.lineOf(v).notes), 'a1 b1:0.5 c2:0.5 - c1:2', 'kurz gespielte Noten füllen ihren Platz; b statt ais wegen der Tonart'); assert.equal(P.notesToText(P.lineOf(v, 'bottom').notes).split(' ')[0], 'f1');
  const gt = P.parseMidi(midi([track([on(0, 40), off(480, 40)])]), 12); assert.equal(P.notesToText(P.lineOf(gt.voices[0]).notes), 'e', 'Gitarre: eine Oktave höher notiert'); assert.equal(gt.voices[0].bpm, 120);
  const bass = P.parseMidi(midi([track([on(0, 43), off(480, 43), on(0, 48, 1), off(480, 48, 1), on(0, 36, 9), off(100, 36, 9)])])); assert.deepEqual(bass.voices.map(x => x.label), ['Melodie · Kanal 1', 'Melodie · Kanal 2'], 'Schlagzeug-Kanal fällt weg'); assert.equal(bass.voices[0].clef, 'bass');
  assert.throws(() => P.parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])), /keine MIDI/); assert.throws(() => P.parseMidi(midi([track([])])), /keine Noten/);
});
// ---- ZIP bauen ----
function zip(files) { const parts = [], cd = []; let off = 0; const u16 = n => [n & 255, n >> 8], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [name, text, store] of files) { const nm = Buffer.from(name), raw = Buffer.from(text), data = store ? raw : zlib.deflateRawSync(raw), m = store ? 0 : 8;
    const lh = Buffer.from([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(m), ...u16(0), ...u16(0), ...u32(0), ...u32(data.length), ...u32(raw.length), ...u16(nm.length), ...u16(0)]); parts.push(lh, nm, data);
    cd.push(Buffer.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(m), ...u16(0), ...u16(0), ...u32(0), ...u32(data.length), ...u32(raw.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nm); off += lh.length + nm.length + data.length; }
  const cdb = Buffer.concat(cd); return new Uint8Array(Buffer.concat([...parts, cdb, Buffer.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdb.length), ...u32(off), ...u16(0)])])); }
test('Dateien erkennen: .mxl (ZIP), MusicXML mit BOM, MIDI, PDF und Unbekanntes', async () => {
  const mxl = zip([['META-INF/container.xml', '<container><rootfiles><rootfile full-path="noten/stueck.xml"/></rootfiles></container>', true], ['noten/stueck.xml', XML, false]]);
  assert.equal((await P.readScoreFile(mxl)).title, 'Tanz & Lied'); assert.equal((await P.readScoreFile(zip([['a.musicxml', XML, false]]))).voices.length, 2, 'ohne Inhaltsverzeichnis: erste Notendatei');
  assert.equal((await P.readScoreFile(new TextEncoder().encode('﻿' + XML))).voices.length, 2); const le = Buffer.from('﻿' + XML, 'utf16le'); assert.equal((await P.readScoreFile(new Uint8Array(le))).title, 'Tanz & Lied', 'UTF-16');
  assert.equal((await P.readScoreFile(midi([track([on(0, 60), off(480, 60)])]))).voices.length, 1);
  await assert.rejects(P.readScoreFile(new TextEncoder().encode('%PDF-1.7 ...')), /PDF/); await assert.rejects(P.readScoreFile(new TextEncoder().encode('Hallo')), /MusicXML/); await assert.rejects(P.readScoreFile(zip([['bild.png', 'x', true]])), /keine Notendatei/);
});
test('Speichern, Löschen, Abgleich zwischen Geräten, Link', () => {
  const p = V.newProfile('S'), a = P.savePiece(p, { title: '  Mein   Walzer  ', clef: 'bass', num: 3, den: 4, bpm: 500, notes: [{ key: null, beats: 1 }, { key: 'c', beats: 1 }, { key: null, beats: 1 }, { key: null, beats: 2 }, { key: 'G', beats: 0.5 }, { key: null, beats: 4 }] }, 1000);
  assert.equal(a.title, 'Mein   Walzer'); assert.equal(a.bpm, 240); assert.equal(P.notesToText(a.notes), 'c -:3 G:0.5', 'Pausen am Rand weg, mittlere zusammengefasst'); assert.equal(P.pieces(p).length, 1); assert.equal(typeof p.pieces[0].n, 'string');
  const b = P.savePiece(p, { ...a, title: 'Neu' }, 2000); assert.equal(b.id, a.id); assert.equal(P.pieces(p).length, 1); assert.equal(P.pieceById(p, a.id).title, 'Neu');
  p.songs = { ['p-' + a.id]: { step: 3 } }; P.deletePiece(p, a.id, 3000); assert.equal(P.pieces(p).length, 0); assert.equal(P.pieceById(p, a.id), null); assert.deepEqual(p.songs, {}); assert.equal(p.pieces[0].del, true);
  // Abgleich: das neuere gewinnt, Gelöschtes bleibt gelöscht, Neues von beiden Seiten bleibt
  const srv = { pieces: [{ id: 'x', title: 'alt', n: 'c1', at: 5 }, { id: 'y', title: 'nur Server', n: 'd1', at: 7 }, { id: 'z', title: 'war da', n: 'e1', at: 1 }] }, dev = { pieces: [{ id: 'x', title: 'neu', n: 'c1 d1', at: 9 }, { id: 'z', del: true, at: 4 }, { id: 'w', title: 'nur Gerät', n: 'f1', at: 2 }] };
  const m = mergeProfiles(srv, dev); assert.deepEqual(P.pieces(m).map(x => x.title).sort(), ['neu', 'nur Gerät', 'nur Server']); assert.equal(mergeProfiles({}, {}).pieces, undefined);
  const link = P.encodePiece({ title: 'Für Élise ♪', clef: 'treble', num: 3, den: 8, bpm: 70, pickup: 0.5, notes: P.textToNotes('e2:0.25 dis2:0.25 e2:0.25 dis2:0.25 e2:0.25 h1:0.25 d2:0.25 c2:0.25 a1') }); assert.match(link, /^[A-Za-z0-9_-]+$/);
  const back = P.decodePiece(link); assert.deepEqual([back.title, back.num, back.den, back.bpm, back.pickup, P.notesToText(back.notes)], ['Für Élise ♪', 3, 8, 70, 0.5, 'e2:0.25 dis2:0.25 e2:0.25 dis2:0.25 e2:0.25 h1:0.25 d2:0.25 c2:0.25 a1']);
  assert.throws(() => P.decodePiece('!!!'), /beschädigt/); assert.throws(() => P.decodePiece(Buffer.from('[2]').toString('base64')), /Fassung/); assert.throws(() => P.decodePiece(Buffer.from(JSON.stringify([1, 'x', 0, 4, 4, 80, 0, ''])).toString('base64')), /keine Noten/);
});
test('Bearbeiten: Schritte, Vorzeichen, nächste Oktave, Notenwerte, Takt', () => {
  assert.equal(P.stepKey('h1', 1), 'c2'); assert.equal(P.stepKey('fis1', -1), 'e1', 'Vorzeichen fällt beim Verschieben weg'); assert.equal(P.stepKey('C', -1), 'C', 'tiefer als das große C geht es nicht'); assert.equal(P.stepKey('c4', 1), 'c4');
  assert.equal(P.altKey('f1', 1), 'fis1'); assert.equal(P.altKey('h1', -1), 'b1'); assert.equal(P.altKey('fis1', 0), 'f1'); assert.equal(P.altKey('C', -1), 'C');
  assert.equal(P.nearKey(0, null, 'treble'), 'c1'); assert.equal(P.nearKey(6, null, 'treble'), 'h1'); assert.equal(P.nearKey(4, null, 'bass'), 'g'); assert.equal(P.nearKey(6, 'c2', 'treble'), 'h1'); assert.equal(P.nearKey(0, 'h1', 'treble'), 'c2'); assert.equal(P.nearKey(4, 'c1', 'treble'), 'g', 'die Quarte nach unten liegt näher als die Quinte nach oben');
  assert.deepEqual(P.durParts(1.5), { base: 1, dot: true }); assert.deepEqual(P.durParts(0.25), { base: 0.25, dot: false }); assert.deepEqual(P.durParts(1 / 3), { base: null, dot: false });
  assert.equal(P.barLen({ num: 6, den: 8 }), 3); assert.equal(P.pulseOf({ num: 6, den: 8 }), 1.5); assert.equal(P.pulseOf({ num: 3, den: 8 }), 0.5); assert.equal(P.pulseOf({ num: 2, den: 2 }), 2); assert.equal(P.pulseOf({}), 1);
  const s = P.toSong(P.cleanPiece({ id: 'ab', title: 'T', num: 3, den: 4, pickup: 1, n: 'c1 d1:2 -:1 e1:3' })); assert.equal(s.id, 'p-ab'); assert.deepEqual(s.notes.map(n => n.t0), [0, 1, 3, 4]); assert.equal(s.beats, 7); assert.equal(s.notes[2].rest, true); assert.deepEqual(s.keys, ['c1', 'd1', 'e1']); assert.equal(s.meter, 3);
  assert.equal(P.textToNotes('c1 quatsch d9 C -:0 e1:99 | f1:1.5').map(n => n.key).join(','), 'c1,C,f1', 'Ungültiges fällt weg'); assert.equal(P.textToNotes(Array(700).fill('c1').join(' ')).length, P.MAX_NOTES);
});

test('Tonart, Notenvorrat und Sichtbarkeit', async () => {
  const M = await import('../src/music.js'), assert = (await import('node:assert')).default;
  assert.deepStrictEqual(M.keySigPositions(2, 'treble'), [8, 5]); assert.deepStrictEqual(M.keySigPositions(-3, 'bass'), [2, 5, 1]);
  assert.strictEqual(M.shownAcc(M.N('fis1'), 1), null); assert.strictEqual(M.shownAcc(M.N('f1'), 1), 0); assert.strictEqual(M.shownAcc(M.N('b1'), 0), -1);
  const mem = {}; assert.strictEqual(M.shownAcc(M.N('c2'), 2, mem), 0); assert.strictEqual(M.shownAcc(M.N('c2'), 2, mem), null); assert.strictEqual(M.shownAcc(M.N('cis2'), 2, mem), 1);
  assert.deepStrictEqual(M.fitPos(M.N('c1'), 'treble'), { clef: 'treble', pos: -2, oct: 0 }); const hi = M.fitPos(M.N('c4'), 'treble'); assert.ok(hi.oct === 1 && hi.pos <= 14);
  const P = await import('../src/piece.js'), p = P.cleanPiece({ title: 'Mond', fifths: 4, set: [{ key: 'gis', clef: 'treble' }, { key: 'Cis', clef: 'bass' }, { key: 'gis', clef: 'treble' }], notes: [] });
  assert.strictEqual(P.noteCount(p), 2); const back = P.decodePiece(P.encodePiece(p)); assert.strictEqual(back.fifths, 4); assert.deepStrictEqual(back.set, p.set);
  const u = P.unpackPiece(P.packPiece(p)); assert.deepStrictEqual(u.set, p.set); assert.strictEqual(P.unpackPiece(P.packPiece(P.cleanPiece({ n: 'c1 d1' }))).set, undefined);
});
