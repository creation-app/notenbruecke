// Eigenes Stück: Regal im Liederbuch, Datei laden, Stimme wählen, Noten prüfen und eintippen, Karte, Ergebnis, Teilen.
import { map, calibrate, esc, stars, title, profiles } from './screens.js';
import { INSTR, isGuitar } from './instrument.js';
import { N, nameHtml, midiOf, staffPos, ledgerPositions, stemUp, note, keyName, shownAcc, fitPos } from './music.js';
import * as G from './gfx.js';
import * as P from './piece.js';
import { songRec, TEMPOS } from './songs.js';
import { songBook } from './songui.js';
import { TRAIN_COUNT } from './training.js';
import { track } from './stats.js';
import * as OMR from './omr.js';
import { CONFIG } from './config.js';

const SLOT = 22, X0 = 40;
const freq = m => 440 * Math.pow(2, (m - 69) / 12);
const beep = (app, key) => { const a = app.audio; if (!key || a.muted || !a.ensure()) return; try { a.tone(freq(midiOf(N(key)) - INSTR.shift), a.ctx.currentTime + 0.005, 0.35, 'triangle', 0.1); } catch (e) { /* kein Ton */ } };
export function pieceSongLevel(piece, mode, bpm) { const song = P.toSong(piece); return { id: 'stueck-' + piece.id, type: 'song', piece: piece.id, song, mode, bpm: bpm || song.bpm, title: song.title, theme: piece.clef === 'bass' ? 'tiefe' : 'abend', clef: piece.clef, notes: song.keys, fresh: [] }; }
export function pieceQuizLevel(piece, input) { return { id: 'stueck-quiz', type: 'train', piece: piece.id, title: piece.title, fifths: piece.fifths || 0, cfg: { input, range: 'piece', acc: false, len: 'count', weak: false }, pool: piece.set ? piece.set.map(e => ({ key: e.key, clef: isGuitar() ? 'treble' : e.clef })) : P.pieceKeys(piece).map(k => ({ key: k, clef: piece.clef })), theme: piece.clef === 'bass' ? 'tiefe' : 'himmel', clef: piece.clef, notes: [] }; }

const clefWord = c => (c === 'bass' ? 'Bassschlüssel' : 'Violinschlüssel');
/** Kurzinfo für Regal und Hinweise: „24 Noten · Violinschlüssel“ oder beim Notenvorrat „30 verschiedene Noten · Violin- und Bassschlüssel“. */
function clefInfo(s) { if (!s.set) return `${P.noteCount(s)} Noten · ${clefWord(s.clef)}`; const cs = new Set(s.set.map(e => e.clef)); return `${s.set.length} verschiedene Noten · ${cs.size > 1 ? 'Violin- und Bassschlüssel' : clefWord([...cs][0])}`; }
/** Das Regal im Liederbuch. */
export function pieceShelf(p) {
  if (!CONFIG.beta) return ''; // Eigene Stücke (Datei, Foto, Eintippen) vorerst nur in der Beta-Fassung
  const list = P.pieces(p);
  return `<div class="shelf"><h3>Meine Stücke <span class="betatag">Beta</span></h3><div class="nodes songs">${list.map(s => { const r = songRec(p, 'p-' + s.id); return `<button class="node song own ${r.step ? 'done' : ''}" data-act="piece" data-id="${s.id}"><b>${esc(s.title)}</b><small>${clefInfo(s)}</small><span class="srow"><small>Der Reihe nach</small>${stars(r.step)}</span><span class="srow"><small>Im Tempo</small>${stars(r.tempo)}</span></button>`; }).join('')}
    ${list.length < P.MAX_PIECES ? `<button class="node song add" data-act="newpiece"><span class="plus" aria-hidden="true">+</span><b>Eigenes Stück <span class="betatag">Beta</span></b><small>Auch vom Foto. Übe genau die Noten aus dem Stück, das du gerade spielst.</small></button>` : ''}</div></div>`;
}
export const shelfHandlers = app => ({ piece: e => { const s = P.pieceById(app.profile, e.dataset.id); if (s) pieceCard(app, s); }, newpiece: () => pieceNew(app) });

/** Ein Stück aus einem Link (#p=…) wartet, bis ein Profil gewählt ist. */
export function takePending(app) {
  const s = app.pendingPiece; if (!s || !app.profile) return false; app.pendingPiece = null;
  const have = P.pieces(app.profile).find(x => x.title === s.title && P.notesToText(x.notes) === P.notesToText(s.notes) && P.setToText(x.set) === P.setToText(s.set)); if (have) { pieceCard(app, have); return true; }
  if (P.pieces(app.profile).length >= P.MAX_PIECES) { app.toast('Dein Regal ist voll. Lösche erst ein Stück.'); return false; }
  const saved = P.savePiece(app.profile, { ...s, id: undefined }); app.save(); track('stueck/link'); pieceCard(app, saved, `„${saved.title}“ liegt jetzt in deinem Liederbuch.`); return true;
}

/** Gleich nach dem Öffnen eines Stück-Links: sagen, was kommt, dann zum Profil. */
export function pendingNotice(app) {
  const s = app.pendingPiece, ps = app.state.profiles;
  app.screen(`<small class="kicker">Ein Stück für dich</small><h2>${esc(s.title)}</h2><p class="lead">${clefInfo(s)}. Das Stück kommt in dein Liederbuch${ps.length > 1 ? ' – wähle gleich dein Profil.' : ps.length ? '.' : ', sobald du dein Profil angelegt hast.'}</p><div class="row"><button class="btn go" data-act="ok">Weiter</button></div>`, {
    ok: () => { app.audio.ensure(); if (!ps.length) return title(app); if (ps.length > 1) return profiles(app); app.state.current = ps[0].id; app.save(); app.applyProfile(); map(app); } });
}

// ---------- Neues Stück ----------
export function pieceNew(app, msg = '') {
  app.backdrop('abend');
  app.screen(`<div class="maphead"><div><small class="kicker">Liederbuch · Eigenes Stück</small><h2>Neues Stück</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    <p class="lead">Hol dir die Noten deines Stücks ins Spiel. Danach kannst du sie <b>der Reihe nach spielen</b> oder dich <b>kreuz und quer abfragen</b> lassen.</p>${msg ? `<p class="note warn" role="alert" id="pcErr">${esc(msg)}</p>` : ''}
    <div class="songmodes">
      <div class="card"><h3>Foto vom Notenblatt</h3><p>Fotografiere eine Seite <b>gerade von oben</b>, hell und scharf. Gedruckte Noten klappen am besten. Danach prüfst du, ob alles stimmt.</p><button class="btn go" data-act="photo">Foto machen oder wählen</button><input type="file" id="pcPhoto" accept="image/*" hidden></div>
      <div class="card"><h3>Noten-Datei laden</h3><p>Aus einem Notenprogramm wie MuseScore: <b>Datei → Exportieren → MusicXML</b> (oder MIDI). Die Noten kommen fehlerfrei an.</p><button class="btn" data-act="file">Datei auswählen</button><input type="file" id="pcFile" hidden></div>
      <div class="card"><h3>Selbst eintippen</h3><p>Tippe die Noten ab, wie sie auf deinem Blatt stehen – Note für Note.</p><button class="btn" data-act="type">Noten eintippen</button></div>
    </div><p class="muted">Immer eine Stimme: Bei Klaviernoten wählst du die rechte oder die linke Hand.</p>`, {
    back: () => songBook(app), type: () => pieceEditor(app, P.cleanPiece({ title: '', clef: 'treble', notes: [] }), () => pieceNew(app), true), file: () => document.getElementById('pcFile').click(), photo: () => document.getElementById('pcPhoto').click() }, 'wide');
  document.getElementById('pcFile').addEventListener('change', async ev => { const f = ev.target.files && ev.target.files[0]; if (!f) return;
    if (/^image\//.test(f.type)) return piecePhoto(app, f);
    try { const score = await P.readScoreFile(new Uint8Array(await f.arrayBuffer()), INSTR.shift); track('stueck/datei'); pieceVoices(app, score, f.name.replace(/\.[^.]+$/, '')); } catch (e) { pieceNew(app, e.message || 'Diese Datei kann ich nicht lesen.'); } });
  document.getElementById('pcPhoto').addEventListener('change', ev => { const f = ev.target.files && ev.target.files[0]; if (f) piecePhoto(app, f); });
}
/** Foto lesen: erst ein Wartebildschirm, dann die Erkennung (läuft im Browser, das Foto verlässt das Gerät nicht). */
export async function piecePhoto(app, file) {
  app.screen(`<div class="center"><small class="kicker">Eigenes Stück · Foto</small><h2>Ich lese die Noten …</h2><p class="lead">Notenlinien suchen, Schlüssel und Vorzeichen erkennen, Note für Note lesen. Das dauert ein paar Sekunden.</p><div class="spinner" aria-hidden="true"></div></div>`, {}, 'wide');
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 60)));
  let url = '';
  try { url = URL.createObjectURL(file); const img = new Image(); img.src = url; try { await img.decode(); } catch (e) { throw new Error('Dieses Bild kann der Browser nicht öffnen. Nimm bitte ein Foto als JPG oder PNG (beim iPhone: Kamera-Einstellungen → Formate → „Maximale Kompatibilität“).'); }
    const f = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * f)), h = Math.max(1, Math.round(img.naturalHeight * f)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
    const t0 = performance.now(), score = OMR.recognizePhoto({ w, h, g: OMR.toGray(x.getImageData(0, 0, w, h).data, w, h) });
    track('stueck/foto'); track('stueck/foto-ms/' + (performance.now() - t0 < 2000 ? 'unter2s' : performance.now() - t0 < 5000 ? 'unter5s' : 'laenger'));
    if (score.voices.length > 1 || score.voices.some(v => v.chords)) { const set = P.setOf(score, isGuitar() ? () => 'treble' : null); if (!P.noteCount(set)) throw new Error('Ich habe Notenzeilen gefunden, aber keine Noten darin erkannt. Ist das Foto scharf und hell genug?'); return pieceSetEditor(app, { ...set, title: '', photo: url }, () => pieceNew(app), true); }
    pieceVoices(app, score, '', url);
  } catch (e) { if (url) URL.revokeObjectURL(url); track('stueck/foto-fehler'); pieceNew(app, e.message || 'Auf diesem Foto kann ich keine Noten lesen.'); }
}
/** Nach dem Laden: Stimme wählen (bei nur einer Stimme ohne Akkorde geht es gleich weiter). */
export function pieceVoices(app, score, fileName, photo = '') {
  let pick = 'top'; const title = (score.title || fileName || '').slice(0, 40);
  const open = v => { const line = P.lineOf(v, pick); if (!P.noteCount(line)) return pieceNew(app, 'In dieser Stimme liegen keine Noten im spielbaren Bereich.'); if (isGuitar()) line.clef = 'treble'; pieceEditor(app, { ...line, title, photo }, () => (score.voices.length > 1 || v.chords ? render() : pieceNew(app)), true, v.chords ? pick : null, v.count > line.notes.filter(n => n.key).length + 5 && line.notes.length >= P.MAX_NOTES); };
  const render = () => app.screen(`<div class="maphead"><div><small class="kicker">Eigenes Stück · ${esc(title || (photo ? 'Foto' : 'Datei'))}</small><h2>Welche Stimme?</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    <p class="lead">Das Spiel übt immer <b>eine Stimme</b>. Wähle, was du spielst.</p>
    <div class="col voices">${score.voices.map((v, i) => `<button class="btn opt" data-act="voice" data-i="${i}"><b>${esc(v.label)}</b><small>${v.count} Noten · ${v.clef === 'bass' ? 'Bassschlüssel' : 'Violinschlüssel'}${v.chords ? ' · mit Akkorden' : ''}</small></button>`).join('')}</div>
    ${score.voices.some(v => v.chords) ? `<h3 class="segq">Bei mehreren Noten gleichzeitig nehme ich …</h3><div class="segrow c2"><button class="btn opt seg ${pick === 'top' ? 'sel' : ''}" data-act="pick" data-v="top" aria-pressed="${pick === 'top'}"><b>die oberste Note</b><small>meist die Melodie</small></button><button class="btn opt seg ${pick === 'bottom' ? 'sel' : ''}" data-act="pick" data-v="bottom" aria-pressed="${pick === 'bottom'}"><b>die unterste Note</b><small>meist der Bass</small></button></div>` : ''}`, {
    back: () => pieceNew(app), pick: e => { pick = e.dataset.v; render(); }, voice: e => open(score.voices[+e.dataset.i]) }, 'wide');
  if (score.voices.length === 1 && !score.voices[0].chords) open(score.voices[0]); else render();
}

// ---------- Noten prüfen und eintippen ----------
const KEYS = [0, 1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7], LETTERS = ['c', 'd', 'e', 'f', 'g', 'a', 'h'], METERS = [[2, 4], [3, 4], [4, 4], [6, 8], [2, 2], [3, 8], [5, 4], [9, 8], [12, 8]], PICKUPS = [[0, 'kein Auftakt'], [0.5, 'eine Achtel'], [1, 'eine Viertel'], [1.5, 'drei Achtel'], [2, 'zwei Viertel'], [3, 'drei Viertel']];
export function pieceEditor(app, piece, back, isNew, reduced, cut) {
  const st = { notes: piece.notes.map(n => ({ ...n })), clef: piece.clef, num: piece.num, den: piece.den, bpm: piece.bpm, pickup: piece.pickup || 0, fifths: piece.fifths || 0, sel: -1, dur: 1 }; st.sel = st.notes.length ? 0 : -1; let dirty = false;
  const cur = () => st.notes[st.sel] || null, $ = id => document.getElementById(id);
  app.backdrop('abend');
  app.screen(`<div class="maphead"><div><small class="kicker">Eigenes Stück</small><h2>${isNew ? 'Stimmen die Noten?' : 'Noten bearbeiten'}</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    ${piece.photo ? `<p class="note">Vom Foto gelesen. <b>Vergleiche Note für Note mit deinem Blatt</b> – auch die Vorzeichen. Beim Lesen kann ich mich irren. Eine Note antippen, dann mit <b>höher</b>, <b>tiefer</b>, ♯ und ♭ verbessern.</p><details class="pcphoto"><summary>Foto zum Vergleichen zeigen</summary><img src="${esc(piece.photo)}" alt="Dein Foto vom Notenblatt"></details>` : ''}
    ${reduced || cut ? `<p class="note">${reduced ? `Bei Akkorden steht hier nur die <b>${reduced === 'top' ? 'oberste' : 'unterste'}</b> Note. ` : ''}${cut ? `Das Stück ist sehr lang – hier steht nur der Anfang (${P.MAX_NOTES} Noten und Pausen).` : ''}</p>` : ''}
    <div class="pced"><div class="pcleft"><p class="muted" id="pcHelp"></p><div class="pcstrip" id="pcStrip" tabindex="0" aria-label="Die Noten des Stücks"></div></div><div class="pcctl">
    <div class="pcrow"><span class="pclab">Neue Note</span><div class="pcbtns" role="group" aria-label="Note anhängen">${LETTERS.map((l, i) => `<button class="btn sm let" data-act="add" data-l="${i}">${l}</button>`).join('')}<button class="btn sm" data-act="addrest">Pause</button></div></div>
    <div class="pcrow"><span class="pclab">Länge</span><div class="pcbtns" role="group" aria-label="Notenwert">${P.DURS.map(([d, nm]) => `<button class="btn sm seg" data-act="dur" data-v="${d}">${d === 0.25 ? '16tel' : nm}</button>`).join('')}<button class="btn sm seg" data-act="dot">Punkt</button></div></div>
    <div class="pcrow"><span class="pclab">Tonhöhe</span><div class="pcbtns" role="group" aria-label="Tonhöhe"><button class="btn sm" data-act="up" aria-label="einen Schritt höher">▲ höher</button><button class="btn sm" data-act="down" aria-label="einen Schritt tiefer">▼ tiefer</button><button class="btn sm seg" data-act="alt" data-v="1" aria-label="Kreuz">♯</button><button class="btn sm seg" data-act="alt" data-v="-1" aria-label="Be">♭</button><button class="btn sm del" data-act="del">Löschen</button><label class="pckey">Vorzeichen vorn <select id="pcKey" aria-label="Vorzeichen am Zeilenanfang">${KEYS.map(f => `<option value="${f}">${keyName(f)}</option>`).join('')}</select></label></div></div>
    <div class="pcrow set"><span class="pclab">Stück</span><div class="pcbtns"><label>Name <input id="pcTitle" maxlength="40" autocomplete="off" value="${esc(piece.title || '')}" placeholder="Mein Stück"></label>${isGuitar() ? '' : `<label>Schlüssel <select id="pcClef"><option value="treble">Violin</option><option value="bass">Bass</option></select></label>`}<label>Takt <select id="pcMeter">${METERS.map(([a, b]) => `<option value="${a}/${b}">${a}/${b}</option>`).join('')}</select></label><label>Auftakt <select id="pcPick"></select></label><label>Tempo <select id="pcBpm">${[50, 60, 70, 80, 90, 100, 110, 120, 132, 144, 160].map(b => `<option value="${b}">${b}</option>`).join('')}</select></label></div></div>
    </div></div>
    <p class="err" id="pcErr2" role="alert"></p>
    <div class="row stick"><span class="muted" id="pcCount"></span><button class="btn go" data-act="ok">${isNew ? 'Stimmt – speichern' : 'Speichern'}</button></div>`, {
    back: () => { if (dirty && st.notes.length > 3 && !confirmLeave()) return; back(); },
    add: e => { const prev = lastKey(st.sel), key = P.nearKey(+e.dataset.l, prev, st.clef); insert({ key, beats: st.dur }); beep(app, key); },
    addrest: () => insert({ key: null, beats: st.dur }),
    dur: e => { const d = +e.dataset.v, n = cur(), dot = n ? P.durParts(n.beats).dot : false; st.dur = d * (dot && d > 0.25 ? 1.5 : 1); if (n) { n.beats = st.dur; dirty = true; } refresh(); },
    dot: () => { const n = cur(), parts = P.durParts(n ? n.beats : st.dur); if (parts.base == null || parts.base < 0.5) return; st.dur = parts.base * (parts.dot ? 1 : 1.5); if (n) { n.beats = st.dur; dirty = true; } refresh(); },
    up: () => move(1), down: () => move(-1),
    alt: e => { const n = cur(); if (!n || !n.key) return; const a = +e.dataset.v, now = N(n.key).alt; n.key = P.altKey(n.key, now === a ? 0 : a); dirty = true; beep(app, n.key); refresh(); },
    del: () => { if (st.sel < 0) return; st.notes.splice(st.sel, 1); st.sel = Math.min(st.notes.length - 1, Math.max(0, st.sel - 1)); if (!st.notes.length) st.sel = -1; dirty = true; refresh(true); },
    ok: () => { const p = P.cleanPiece({ id: piece.id, title: $('pcTitle').value, clef: st.clef, fifths: st.fifths, num: st.num, den: st.den, bpm: st.bpm, pickup: st.pickup, notes: st.notes }); if (!P.noteCount(p)) { $('pcErr2').textContent = 'Hier steht noch keine Note. Tippe oben auf einen Notennamen.'; return; }
      if (isNew && P.pieces(app.profile).length >= P.MAX_PIECES) { $('pcErr2').textContent = 'Dein Regal ist voll. Lösche erst ein anderes Stück.'; return; }
      const saved = P.savePiece(app.profile, p); app.save(); if (isNew) track('stueck/neu'); pieceCard(app, saved, isNew ? `„${saved.title}“ liegt jetzt in deinem Liederbuch.` : ''); } }, 'wide');
  const confirmLeave = () => { if (st.asked) return true; st.asked = true; $('pcErr2').textContent = 'Deine Änderungen sind noch nicht gespeichert. Tippe nochmal auf „Zurück“, wenn du sie verwerfen willst.'; return false; };
  const lastKey = i => { for (let k = Math.min(i, st.notes.length - 1); k >= 0; k--) if (st.notes[k].key) return st.notes[k].key; for (const n of st.notes) if (n.key) return n.key; return null; };
  const insert = n => { if (st.notes.length >= P.MAX_NOTES) { $('pcErr2').textContent = `Mehr als ${P.MAX_NOTES} Noten passen nicht in ein Stück.`; return; } st.notes.splice(st.sel + 1, 0, n); st.sel++; dirty = true; refresh(true); };
  const move = d => { const n = cur(); if (!n) return; if (!n.key) n.key = P.nearKey(d > 0 ? 6 : 4, lastKey(st.sel), st.clef); else n.key = P.stepKey(n.key, d); dirty = true; beep(app, n.key); refresh(); };
  const strip = $('pcStrip'), stg = document.getElementById('stage'), SCALE = stg.classList.contains('phone') && !stg.classList.contains('port') ? 2 : 3; let cv = null, top = 0, XS = X0;
  const draw = scroll => {
    XS = X0 + G.keySigWidth(st.fifths);
    const off = staffPos(N('c1'), st.clef), ps = st.notes.filter(n => n.key).map(n => staffPos(N(n.key), st.clef)), lo = Math.min(-2, ...ps), hi = Math.max(10, ...ps); top = G.yOfPos(hi) - 9; const bot = G.yOfPos(lo) + 9, w = Math.max(XS + SLOT * (st.notes.length + 1) + 8, 230), h = bot - top;
    if (!cv || cv.width !== w || cv.height !== h) { cv = G.cv(w, h); cv.className = 'pix'; cv.style.width = w * SCALE + 'px'; cv.style.height = h * SCALE + 'px'; strip.innerHTML = ''; strip.appendChild(cv); }
    const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.translate(0, -top);
    if (st.sel >= 0) { x.fillStyle = '#FFE9A8'; x.fillRect(XS + SLOT * st.sel - 1, top, SLOT, h); }
    G.drawStaff(x, G.C.K, 2, w - 2, st.clef); G.drawClef(x, st.clef, 3, G.C.K); G.drawKeySig(x, st.fifths, st.clef, 36, G.C.K); let mem = {};
    const ends = new Set(P.barEnds({ num: st.num, den: st.den, pickup: st.pickup, notes: st.notes })); x.fillStyle = G.C.K;
    st.notes.forEach((n, i) => { const nx = XS + SLOT * i + 10; if (n.key) { const nn = N(n.key), pos = staffPos(nn, st.clef), y = G.yOfPos(pos); G.drawLedgers(x, nx - 9, 19, ledgerPositions(pos, st.clef), G.C.K); G.drawNote(x, nx, y, { style: i === st.sel ? 'gold' : 'ink', up: stemUp(pos, st.clef), acc: shownAcc(nn, st.fifths, mem), beats: n.beats, stemLen: 19 }); } else G.drawRest(x, nx, n.beats, G.C.K);
      if (ends.has(i)) { mem = {}; x.fillStyle = G.C.K; x.fillRect(XS + SLOT * (i + 1) - 1, G.yOfPos(8), 1, G.yOfPos(0) - G.yOfPos(8) + 1); } });
    cv._off = off; if (scroll && st.sel >= 0) { const want = (XS + SLOT * st.sel) * SCALE - strip.clientWidth / 2; strip.scrollLeft = Math.max(0, want); }
  };
  strip.addEventListener('click', ev => { if (!cv) return; const r = cv.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width * cv.width, fy = (ev.clientY - r.top) / r.height * cv.height + top, i = Math.floor((fx - XS + 1) / SLOT); if (i < 0 || i >= st.notes.length) return;
    if (i !== st.sel) { st.sel = i; const n = cur(); st.dur = n.beats; if (n.key) beep(app, n.key); return refresh(); }
    const n = cur(), pos = Math.round((G.yOfPos(0) - fy) / 5), key = note(pos - cv._off, 0).key, m = midiOf(N(key)); if (m < P.MIN_MIDI || m > P.MAX_MIDI || key === n.key) return; n.key = key; dirty = true; beep(app, key); refresh(); });
  const refresh = scroll => {
    const n = cur(), parts = P.durParts(n ? n.beats : st.dur), alt = n && n.key ? N(n.key).alt : 0;
    document.querySelectorAll('#screen [data-act="dur"]').forEach(b => { const on = parts.base === +b.dataset.v; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
    const dot = document.querySelector('#screen [data-act="dot"]'); dot.classList.toggle('sel', parts.dot); dot.setAttribute('aria-pressed', parts.dot);
    document.querySelectorAll('#screen [data-act="alt"]').forEach(b => { const on = alt === +b.dataset.v; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); b.disabled = !n || !n.key; });
    for (const a of ['up', 'down', 'del']) document.querySelector(`#screen [data-act="${a}"]`).disabled = !n;
    const bl = st.num * 4 / st.den; if (st.pickup >= bl) st.pickup = 0; $('pcPick').innerHTML = PICKUPS.filter(([v]) => v < bl).map(([v, nm]) => `<option value="${v}" ${v === st.pickup ? 'selected' : ''}>${nm}</option>`).join('');
    const cnt = st.notes.filter(x => x.key).length; $('pcCount').textContent = cnt === 1 ? '1 Note' : cnt + ' Noten';
    $('pcHelp').innerHTML = !st.notes.length ? 'Tippe auf einen <b>Notennamen</b> – die Note erscheint hier. Mit <b>höher</b> und <b>tiefer</b> schiebst du sie an ihren Platz.' : n && n.key ? `Ausgewählt: <b>${nameHtml(N(n.key))}</b>. Andere Note antippen: auswählen. In die gelbe Spalte tippen: Note dorthin setzen.` : n ? 'Ausgewählt: eine <b>Pause</b>.' : '';
    $('pcErr2').textContent = ''; draw(scroll);
  };
  if (!isGuitar()) { $('pcClef').value = st.clef; $('pcClef').addEventListener('change', e => { st.clef = e.target.value === 'bass' ? 'bass' : 'treble'; dirty = true; cv = null; refresh(true); }); }
  $('pcKey').value = String(st.fifths); $('pcKey').addEventListener('change', e => { st.fifths = +e.target.value || 0; dirty = true; cv = null; refresh(); });
  $('pcMeter').value = `${st.num}/${st.den}`; $('pcMeter').addEventListener('change', e => { const [a, b] = e.target.value.split('/').map(Number); st.num = a; st.den = b; dirty = true; refresh(); });
  $('pcPick').addEventListener('change', e => { st.pickup = +e.target.value; dirty = true; refresh(); });
  { const sel = $('pcBpm'); if (![...sel.options].some(o => +o.value === st.bpm)) { const o = document.createElement('option'); o.value = st.bpm; o.textContent = st.bpm; sel.appendChild(o); } sel.value = st.bpm; sel.addEventListener('change', e => { st.bpm = +e.target.value; dirty = true; }); }
  $('pcTitle').addEventListener('input', () => { dirty = true; });
  if (st.sel >= 0) st.dur = cur().beats; refresh(true);
}

// ---------- Notenvorrat prüfen (mehrstimmige Stücke vom Foto) ----------
export function pieceSetEditor(app, piece, back, isNew) {
  const rows = isGuitar() ? ['treble'] : ['treble', 'bass'], st = { set: (piece.set || []).map(e => ({ ...e })), fifths: piece.fifths || 0, row: 'treble', i: -1 }; let dirty = false;
  if (!st.set.some(e => e.clef === 'treble') && st.set.length) st.row = st.set[0].clef;
  const $ = id => document.getElementById(id), inRow = c => st.set.filter(e => e.clef === c), cur = () => inRow(st.row)[st.i] || null;
  app.backdrop('abend');
  app.screen(`<div class="maphead"><div><small class="kicker">Eigenes Stück</small><h2>${isNew ? 'Stimmen die Noten?' : 'Noten bearbeiten'}</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    ${piece.photo ? `<p class="note">Vom Foto gelesen: <b>alle Noten</b> des Stücks, auch aus Akkorden und aus beiden Händen – jede in ihrem Schlüssel. Im Quiz kommen sie <b>kreuz und quer</b>. Fehlt eine Note oder ist eine falsch? Note antippen, dann mit <b>höher</b>, <b>tiefer</b>, ♯, ♭ oder <b>Löschen</b> verbessern.</p><details class="pcphoto"><summary>Foto zum Vergleichen zeigen</summary><img src="${esc(piece.photo)}" alt="Dein Foto vom Notenblatt"></details>` : '<p class="muted">Alle Noten des Stücks, jede in ihrem Schlüssel. Im Quiz kommen sie kreuz und quer.</p>'}
    <div class="pced"><div class="pcleft"><p class="muted" id="pcHelp"></p>${rows.map(c => `<div class="pcstrip" id="pcRow-${c}" tabindex="0" aria-label="Noten im ${clefWord(c)}"></div>`).join('')}</div><div class="pcctl">
    <div class="pcrow"><span class="pclab">Neue Note</span><div class="pcbtns" role="group" aria-label="Note hinzufügen">${LETTERS.map((l, i) => `<button class="btn sm let" data-act="add" data-l="${i}">${l}</button>`).join('')}</div></div>
    <div class="pcrow"><span class="pclab">Tonhöhe</span><div class="pcbtns" role="group" aria-label="Tonhöhe"><button class="btn sm" data-act="up" aria-label="einen Schritt höher">▲ höher</button><button class="btn sm" data-act="down" aria-label="einen Schritt tiefer">▼ tiefer</button><button class="btn sm seg" data-act="alt" data-v="1" aria-label="Kreuz">♯</button><button class="btn sm seg" data-act="alt" data-v="-1" aria-label="Be">♭</button><button class="btn sm del" data-act="del">Löschen</button></div></div>
    <div class="pcrow set"><span class="pclab">Stück</span><div class="pcbtns"><label>Name <input id="pcTitle" maxlength="40" autocomplete="off" value="${esc(piece.title || '')}" placeholder="Mein Stück"></label><label>Vorzeichen <select id="pcKey">${KEYS.map(f => `<option value="${f}">${keyName(f)}</option>`).join('')}</select></label></div></div>
    </div></div>
    <p class="err" id="pcErr2" role="alert"></p>
    <div class="row stick"><span class="muted" id="pcCount"></span><button class="btn go" data-act="ok">${isNew ? 'Stimmt – speichern' : 'Speichern'}</button></div>`, {
    back: () => { if (dirty && !st.asked) { st.asked = true; $('pcErr2').textContent = 'Deine Änderungen sind noch nicht gespeichert. Tippe nochmal auf „Zurück“, wenn du sie verwerfen willst.'; return; } back(); },
    add: e => { const c = cur(), key = P.nearKey(+e.dataset.l, c ? c.key : null, st.row); change({ key, clef: st.row }); beep(app, key); },
    up: () => { const c = cur(); if (c) change({ key: P.stepKey(c.key, 1), clef: c.clef }, c); },
    down: () => { const c = cur(); if (c) change({ key: P.stepKey(c.key, -1), clef: c.clef }, c); },
    alt: e => { const c = cur(); if (!c) return; const a = +e.dataset.v; change({ key: P.altKey(c.key, N(c.key).alt === a ? 0 : a), clef: c.clef }, c); },
    del: () => { const c = cur(); if (!c) return; st.set.splice(st.set.indexOf(c), 1); st.i = Math.min(st.i, inRow(st.row).length - 1); dirty = true; refresh(); },
    ok: () => { const set = P.cleanSet(st.set); if (!set) { $('pcErr2').textContent = 'Hier steht noch keine Note. Tippe auf einen Notennamen.'; return; }
      if (isNew && P.pieces(app.profile).length >= P.MAX_PIECES) { $('pcErr2').textContent = 'Dein Regal ist voll. Lösche erst ein anderes Stück.'; return; }
      const bass = set.filter(e => e.clef === 'bass').length, p = P.cleanPiece({ id: piece.id, title: $('pcTitle').value, clef: bass > set.length / 2 ? 'bass' : 'treble', fifths: st.fifths, num: piece.num, den: piece.den, bpm: piece.bpm, set, notes: [] });
      const saved = P.savePiece(app.profile, p); app.save(); if (isNew) track('stueck/neu-vorrat'); pieceCard(app, saved, isNew ? `„${saved.title}“ liegt jetzt in deinem Liederbuch.` : ''); } }, 'wide');
  /** Eine Note ersetzen (old) oder hinzufügen; danach neu sortieren und die Note ausgewählt lassen. */
  const change = (n, old) => { if (old) st.set.splice(st.set.indexOf(old), 1); if (st.set.length >= P.MAX_SET && !old) { $('pcErr2').textContent = `Mehr als ${P.MAX_SET} verschiedene Noten passen nicht in ein Stück.`; return; }
    st.set.push(n); st.set = P.cleanSet(st.set) || []; st.row = n.clef; st.i = inRow(n.clef).findIndex(e => e.key === N(n.key).key); dirty = true; if (old) beep(app, n.key); refresh(); };
  const stg = document.getElementById('stage'), SCALE = stg.classList.contains('phone') && !stg.classList.contains('port') ? 2 : 3, cvs = {};
  const draw = c => { const strip = $('pcRow-' + c), list = inRow(c), XS = X0 + G.keySigWidth(st.fifths), ps = list.map(e => staffPos(N(e.key), c)), lo = Math.min(-2, ...ps), hi = Math.max(10, ...ps), top = G.yOfPos(hi) - 9, bot = G.yOfPos(lo) + 9, w = Math.max(XS + SLOT * (list.length + 1) + 8, 230), h = bot - top;
    let cv = cvs[c]; if (!cv || cv.width !== w || cv.height !== h) { cv = cvs[c] = G.cv(w, h); cv.className = 'pix'; cv.style.width = w * SCALE + 'px'; cv.style.height = h * SCALE + 'px'; strip.innerHTML = ''; strip.appendChild(cv); }
    cv._xs = XS; const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.translate(0, -top);
    if (st.row === c && st.i >= 0) { x.fillStyle = '#FFE9A8'; x.fillRect(XS + SLOT * st.i - 1, top, SLOT, h); }
    G.drawStaff(x, G.C.K, 2, w - 2, c); G.drawClef(x, c, 3, G.C.K); G.drawKeySig(x, st.fifths, c, 36, G.C.K);
    list.forEach((e, i) => { const nn = N(e.key), pos = staffPos(nn, c), nx = XS + SLOT * i + 10; G.drawLedgers(x, nx - 9, 19, ledgerPositions(pos, c), G.C.K); G.drawNote(x, nx, G.yOfPos(pos), { style: st.row === c && i === st.i ? 'gold' : 'ink', up: stemUp(pos, c), acc: shownAcc(nn, st.fifths), beats: 4 }); }); };
  for (const c of rows) $('pcRow-' + c).addEventListener('click', ev => { const cv = cvs[c]; if (!cv) return; const r = cv.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width * cv.width, i = Math.floor((fx - cv._xs + 1) / SLOT); st.row = c; st.i = i >= 0 && i < inRow(c).length ? i : -1; const n = cur(); if (n) beep(app, n.key); refresh(); });
  const refresh = () => { const n = cur(), alt = n ? N(n.key).alt : 0;
    document.querySelectorAll('#screen [data-act="alt"]').forEach(b => { const on = !!n && alt === +b.dataset.v; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); b.disabled = !n; });
    for (const a of ['up', 'down', 'del']) document.querySelector(`#screen [data-act="${a}"]`).disabled = !n;
    $('pcCount').textContent = st.set.length === 1 ? '1 Note' : st.set.length + ' verschiedene Noten';
    $('pcHelp').innerHTML = n ? `Ausgewählt: <b>${nameHtml(N(n.key))}</b> im ${clefWord(n.clef)}.` : `Tippe eine Note an, um sie zu ändern. Neue Noten kommen in die Zeile im <b>${clefWord(st.row)}</b> – tippe zuerst in die passende Zeile.`;
    $('pcErr2').textContent = ''; rows.forEach(draw); };
  $('pcKey').value = String(st.fifths); $('pcKey').addEventListener('change', e => { st.fifths = +e.target.value || 0; dirty = true; refresh(); });
  $('pcTitle').addEventListener('input', () => { dirty = true; });
  refresh();
}

// ---------- Karte eines Stücks ----------
export function pieceCard(app, piece, msg = '') {
  const p = app.profile, mic = app.audio.micState, noMic = !app.keysOn && (mic === 'denied' || mic === 'unsupported'), keys = P.pieceKeys(piece); let tempo = app._songTempo == null ? 0 : app._songTempo; app.backdrop(piece.clef === 'bass' ? 'tiefe' : 'abend');
  const withMic = async (useKeys, run) => { app.audio.ensure(); if (useKeys) app.keysSession = true;
    if (!app.keysOn) { app.audio.micState = app.audio.micState === 'on' ? 'on' : 'off'; const res = await app.audio.startMic(); if (res !== 'on') return pieceCard(app, piece, 'Das Mikrofon ist gerade nicht verfügbar.'); if (!p.calibrated) return calibrate(app, run); } run(); };
  const song = (mode, useKeys) => withMic(useKeys, () => app.runLevel(pieceSongLevel(piece, mode, piece.bpm * (mode === 'tempo' ? TEMPOS[tempo][1] : 1))));
  const quizCard = () => `<div class="card ${keys.length > 1 ? '' : 'off'}"><h3>Noten-Quiz</h3>${keys.length > 1 ? `<p>Die Noten deines Stücks <b>kreuz und quer</b> – ${TRAIN_COUNT} Stück.</p><div class="row tight"><button class="btn sm go" data-act="${noMic ? 'quizkeys' : 'quiz'}">${noMic ? INSTR.pad : 'Spielen'}</button><button class="btn sm" data-act="quizname">Namen antippen</button></div>` : '<p class="muted">Dafür braucht das Stück mindestens zwei verschiedene Noten.</p>'}</div>`;
  const render = () => { const r = songRec(p, 'p-' + piece.id);
    app.screen(`<div class="maphead"><div><small class="kicker">Liederbuch · Eigenes Stück</small><h2>${esc(piece.title)}</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    <p class="lead">${keys.length === 1 ? 'Note' : `${keys.length} verschiedene Noten`} in diesem Stück: ${keys.map(k => `<b>${nameHtml(N(k))}</b>`).join(', ')}${piece.set ? '' : ` · ${P.noteCount(piece)} Noten im ${piece.num}/${piece.den}-Takt`}</p>${msg ? `<p class="note ${/nicht/.test(msg) ? 'warn' : 'ok'}" role="status">${esc(msg)}</p>` : ''}
    ${piece.set ? `<div class="songmodes">${quizCard()}<div class="card off"><h3>Der Reihe nach</h3><p class="muted">Dieses Stück hat mehrere Stimmen oder Akkorde. Darum übst du hier alle seine Noten <b>kreuz und quer</b> – jede in ihrem Schlüssel. Der Reihe nach geht bei Stücken mit einer Stimme.</p></div></div>` : `<div class="songmodes four">
      <div class="card"><h3>Anhören</h3><p>Hör dir dein Stück an und lies mit.</p><button class="btn" data-act="listen">Anhören</button></div>
      <div class="card"><h3>Der Reihe nach ${stars(r.step)}</h3><p>Spiele dein Stück Note für Note, in deinem Tempo. Jede falsche Note wird sofort gezeigt.</p><button class="btn go" data-act="${noMic ? 'stepkeys' : 'step'}">${noMic ? `Ohne Mikrofon: ${INSTR.pad}` : `Spielen ${INSTR.at}`}</button></div>
      <div class="card ${r.step ? '' : 'off'}"><h3>Im Tempo ${stars(r.tempo)}</h3>${r.step ? `<p>Spiele im Takt.${r.bpm ? ` Dein schnellstes Tempo: <b>${r.bpm}</b>.` : ''}</p><div class="row tight" role="group" aria-label="Tempo">${TEMPOS.map(([nm, f], i) => `<button class="btn sm seg ${i === tempo ? 'sel' : ''}" data-act="tempo" data-v="${i}" aria-pressed="${i === tempo}">${nm} <small>${Math.round(piece.bpm * f)}</small></button>`).join('')}</div><button class="btn go" data-act="${noMic ? 'tempokeys' : 'playtempo'}">${noMic ? `Ohne Mikrofon: ${INSTR.pad}` : 'Im Tempo spielen'}</button>` : '<p class="muted">Öffnet sich, wenn du das Stück einmal der Reihe nach gespielt hast.</p>'}</div>
      ${quizCard()}
    </div>`}<div class="row tight foot"><button class="btn sm" data-act="edit">Noten bearbeiten</button><button class="btn sm" data-act="share">Teilen</button><button class="btn sm quiet" data-act="del">Löschen</button></div>`, {
      back: () => songBook(app), listen: () => { app.audio.ensure(); app.runLevel(pieceSongLevel(piece, 'listen', piece.bpm)); }, step: () => song('step', false), stepkeys: () => song('step', true), playtempo: () => song('tempo', false), tempokeys: () => song('tempo', true), tempo: e => { tempo = +e.dataset.v; app._songTempo = tempo; render(); },
      quiz: () => withMic(false, () => app.runLevel(pieceQuizLevel(piece, 'play'))), quizkeys: () => withMic(true, () => app.runLevel(pieceQuizLevel(piece, 'play'))), quizname: () => { app.audio.ensure(); app.runLevel(pieceQuizLevel(piece, 'name')); },
      edit: () => (piece.set ? pieceSetEditor : pieceEditor)(app, piece, () => pieceCard(app, piece), false), share: () => pieceShare(app, piece), del: () => pieceDelete(app, piece) }, 'wide'); };
  render();
}
function pieceDelete(app, piece) {
  app.screen(`<h2>Stück löschen?</h2><p>„${esc(piece.title)}“ verschwindet aus deinem Liederbuch – mit seinen Sternen.</p><div class="row"><button class="btn" data-act="back">Behalten</button><button class="btn go" data-act="ok">Löschen</button></div>`, { back: () => pieceCard(app, piece), ok: () => { P.deletePiece(app.profile, piece.id); app.save(); songBook(app); } });
}
export function pieceShare(app, piece) {
  const link = location.origin + location.pathname + '#p=' + P.encodePiece(piece), can = typeof navigator.share === 'function';
  app.screen(`<div class="maphead"><div><small class="kicker">Eigenes Stück</small><h2>„${esc(piece.title)}“ teilen</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    <p class="lead">Wer diesen Link öffnet, bekommt das Stück in sein Liederbuch – zum Beispiel deine ganze Klasse.</p><p class="muted">Im Link stecken nur die Noten und der Name des Stücks, nichts über dich.</p>
    <textarea id="codeOut" rows="4" readonly aria-label="Link zum Stück">${link}</textarea><div class="row tight"><button class="btn sm go" data-act="copy">Link kopieren</button>${can ? '<button class="btn sm" data-act="send">Verschicken …</button>' : ''}</div><p class="note" id="copyMsg" role="status"></p>`, {
    back: () => pieceCard(app, piece), send: async () => { try { await navigator.share({ title: piece.title, text: `„${piece.title}“ in der Notenbrücke üben:`, url: link }); } catch (e) { /* abgebrochen */ } },
    copy: async () => { const ta = document.getElementById('codeOut'); ta.select(); let m = 'Kopiert.'; try { await navigator.clipboard.writeText(link); } catch (e) { m = 'Bitte den markierten Link von Hand kopieren.'; } document.getElementById('copyMsg').textContent = m; } }, 'wide');
  track('stueck/teilen');
}

// ---------- Ergebnisse ----------
export function pieceResult(app, level, r) {
  const piece = P.pieceById(app.profile, level.piece), tempo = level.mode === 'tempo', back = () => (piece ? pieceCard(app, piece) : songBook(app));
  const head = tempo ? (r.stars === 3 ? 'Wie ein Profi!' : r.stars === 2 ? 'Schön im Takt!' : r.stars === 1 ? 'Geschafft!' : 'Noch nicht ganz …') : r.stars === 3 ? 'Wunderschön gespielt!' : r.stars === 2 ? 'Gut gespielt!' : 'Stück geschafft!';
  app.screen(`<div class="petcard"><small class="kicker">${esc(level.title)} · ${tempo ? `im Tempo (${Math.round(level.bpm)})` : 'der Reihe nach'}</small><h2>${head}</h2>${stars(r.stars, 'huge pop')}
    <p id="sLine">${tempo ? `<b>${r.hits} von ${r.n}</b> Noten im Takt gespielt` : `Beim ersten Versuch richtig: <b>${r.hits} von ${r.n}</b>`}</p>
    <p class="muted" id="sHint">${tempo ? (r.stars === 0 ? 'Probier es mit einem langsameren Tempo – oder nochmal der Reihe nach.' : r.stars < 3 ? 'Für drei Sterne: mindestens 9 von 10 Noten im Takt.' : 'Besser geht es nicht!') : r.first ? 'Jetzt kannst du das Stück auch <b>im Tempo</b> spielen.' : r.stars < 3 ? 'Für drei Sterne: mindestens 9 von 10 Noten beim ersten Versuch.' : 'Alles richtig gelesen!'}</p>
    <div class="row"><button class="btn" data-act="book">Liederbuch</button><button class="btn go" data-act="again">Zum Stück</button></div></div>`, { book: () => songBook(app), again: back });
  app.audio.fanfare(Math.max(1, r.stars));
}
export function pieceQuizResult(app, level, raw) {
  const piece = P.pieceById(app.profile, level.piece), acc = raw.tried ? Math.round(100 * raw.first / raw.tried) : 0, secs = Math.round(raw.ms / 1000), st = acc >= 90 ? 3 : acc >= 70 ? 2 : 1;
  app.screen(`<div class="petcard"><small class="kicker">${esc(level.title)} · Noten-Quiz</small><h2>${st === 3 ? 'Die Noten sitzen!' : st === 2 ? 'Gut gemacht!' : 'Quiz geschafft!'}</h2>${stars(st, 'huge pop')}
    <p id="qLine"><b>${raw.correct}</b> Noten in ${secs} Sekunden · beim ersten Versuch richtig: <b>${acc} %</b></p><p class="muted">${st < 3 ? 'Für drei Sterne: mindestens 9 von 10 Noten beim ersten Versuch.' : 'Jetzt spiel das Stück der Reihe nach!'}</p>
    <div class="row"><button class="btn" data-act="again">Nochmal</button><button class="btn go" data-act="back">Zum Stück</button></div></div>`, { again: () => app.runLevel(level), back: () => (piece ? pieceCard(app, piece) : map(app)) });
  app.audio.fanfare(st);
}
