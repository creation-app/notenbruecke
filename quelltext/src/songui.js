import { $t } from './lang.js';
// Liederwelt: Leiste auf der Karte, Liederbuch, Karte eines Lieds, Ergebnis.
import { map, calibrate, esc, stars } from './screens.js';
import { INSTR } from './instrument.js';
import { N, nameHtml } from './music.js';
import { songs, songById, songRec, songOpen, missingNotes, TEMPOS, songStarTotal } from './songs.js';
import { pieceShelf, shelfHandlers } from './pieceui.js';
import { pieces } from './piece.js';
import { CONFIG } from './config.js';

export function songLevel(song, mode, bpm) { return { id: 'lied-' + song.id, type: 'song', song, mode, bpm: bpm || song.bpm, title: song.title, theme: 'abend', clef: 'treble', notes: song.keys, fresh: [] }; }
const played = p => songs().filter(s => songRec(p, s.id).step > 0).length;
/** Die Kachel unten auf der Karte. */
export function songTile(p) {
  const all = songs(), open = all.filter(s => songOpen(p, s)).length, done = played(p), own = CONFIG.beta ? pieces(p).length : 0;
  return $t`<button class="btn play songtile" data-act="songs"><b>Liederbuch${CONFIG.beta ? $t(' <span class="betatag">Beta</span>') : ''}</b><small>${done ? $t`${done} von ${all.length} Liedern${own ? ` · ${own} ${own === 1 ? 'eigenes' : 'eigene'}` : ''}` : open ? $t`${open === 1 ? $t('1 Lied') : open + $t(' Lieder')} zum Spielen` : $t('Echte Lieder vom Blatt')}</small></button>`;
}
export function songBook(app) {
  if (app.needFull && app.needFull($t('Das Liederbuch'))) return;
  const p = app.profile; app.backdrop('abend');
  app.screen($t`<div class="maphead"><div><small class="kicker">Echte Lieder vom Blatt · ${songStarTotal(p)} von ${songs().length * 6} Sternen</small><h2>Liederbuch</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    ${pieceShelf(p)}<h3 class="shelfh">Lieder</h3>
    <p class="lead">Ein Lied öffnet sich, sobald du alle seine Noten kennst. Erst <b>Note für Note</b>, dann <b>im Tempo</b>.</p>
    <div class="nodes songs">${songs().map((s, i) => { const r = songRec(p, s.id), miss = missingNotes(p, s), open = !miss.length; return `<button class="node song ${r.step ? 'done' : ''}" ${open ? '' : 'disabled'} data-act="song" data-id="${s.id}"><span class="num">${i + 1}</span><b>${esc(s.title)}</b><small>${esc(s.from)}</small>${open ? $t`<span class="srow"><small>Note für Note</small>${stars(r.step)}</span><span class="srow"><small>Im Tempo</small>${stars(r.tempo)}</span>` : $t`<small class="lock">Dafür fehlt dir noch: ${miss.slice(0, 4).map(k => nameHtml(N(k))).join(', ')}${miss.length > 4 ? ' …' : ''}</small>`}</button>`; }).join('')}</div>`,
  { back: () => map(app), song: e => songCard(app, songById(e.dataset.id)), ...shelfHandlers(app) }, 'wide');
}
export function songCard(app, song, msg = '') {
  const p = app.profile, r = songRec(p, song.id), mic = app.audio.micState, noMic = !app.keysOn && (mic === 'denied' || mic === 'unsupported'); let tempo = app._songTempo == null ? 0 : app._songTempo;
  const run = (mode, bpm) => app.runLevel(songLevel(song, mode, bpm));
  const play = async (mode, keys) => { app.audio.ensure(); if (keys) app.keysSession = true; const bpm = song.bpm * TEMPOS[tempo][1];
    if (!app.keysOn) { app.audio.micState = app.audio.micState === 'on' ? 'on' : 'off'; const res = await app.audio.startMic(); if (res !== 'on') return songCard(app, song, $t('Das Mikrofon ist gerade nicht verfügbar.')); if (!p.calibrated) return calibrate(app, () => run(mode, bpm)); } run(mode, bpm); };
  const render = () => app.screen($t`<div class="maphead"><div><small class="kicker">Liederbuch · ${esc(song.from)}</small><h2>${esc(song.title)}</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    <p class="lead">Noten in diesem Lied: ${song.keys.map(k => `<b>${nameHtml(N(k))}</b>`).join(', ')} · ${song.notes.length} Noten im ${song.meter}/4-Takt</p>${msg ? `<p class="note warn" role="status">${esc(msg)}</p>` : ''}
    <div class="songmodes">
      <div class="card"><h3>1. Anhören</h3><p>Hör dir das Lied an und lies mit.</p><button class="btn" data-act="listen">Anhören</button></div>
      <div class="card"><h3>2. Note für Note ${stars(r.step)}</h3><p>Spiele das Lied in deinem Tempo. Wenn eine Note nicht stimmt, bekommst du Hilfe.</p><button class="btn go" data-act="${noMic ? 'stepkeys' : 'step'}">${noMic ? $t`Ohne Mikrofon: ${INSTR.pad}` : $t`Spielen ${INSTR.at}`}</button></div>
      <div class="card ${r.step ? '' : 'off'}"><h3>3. Im Tempo ${stars(r.tempo)}</h3>${r.step ? $t`<p>Spiele im Takt – wie in echter Musik.${r.bpm ? $t` Dein schnellstes Tempo: <b>${r.bpm}</b>.` : ''}</p><div class="row tight" role="group" aria-label="Tempo">${TEMPOS.map(([nm, f], i) => `<button class="btn sm seg ${i === tempo ? 'sel' : ''}" data-act="tempo" data-v="${i}" aria-pressed="${i === tempo}">${nm} <small>${Math.round(song.bpm * f)}</small></button>`).join('')}</div><button class="btn go" data-act="${noMic ? 'tempokeys' : 'playtempo'}">${noMic ? $t`Ohne Mikrofon: ${INSTR.pad}` : $t('Im Tempo spielen')}</button>` : $t('<p class="muted">Öffnet sich, wenn du das Lied einmal Note für Note gespielt hast.</p>')}</div>
    </div>`, { back: () => songBook(app), listen: () => { app.audio.ensure(); run('listen', song.bpm); }, step: () => play('step', false), stepkeys: () => play('step', true), playtempo: () => play('tempo', false), tempokeys: () => play('tempo', true), tempo: e => { tempo = +e.dataset.v; app._songTempo = tempo; render(); } }, 'wide');
  render();
}
export function songResult(app, level, r) {
  const song = level.song, tempo = level.mode === 'tempo', next = songs()[songs().indexOf(song) + 1], p = app.profile;
  const head = tempo ? (r.stars === 3 ? $t('Wie ein Profi!') : r.stars === 2 ? $t('Schön im Takt!') : r.stars === 1 ? $t('Geschafft!') : $t('Noch nicht ganz …')) : r.stars === 3 ? $t('Wunderschön gespielt!') : r.stars === 2 ? $t('Gut gespielt!') : $t('Lied geschafft!');
  app.screen($t`<div class="petcard"><small class="kicker">${esc(song.title)} · ${tempo ? $t`im Tempo (${Math.round(level.bpm)})` : $t('Note für Note')}</small><h2>${head}</h2>${stars(r.stars, 'huge pop')}
    <p id="sLine">${tempo ? $t`<b>${r.hits} von ${r.n}</b> Noten im Takt gespielt` : $t`Beim ersten Versuch richtig: <b>${r.hits} von ${r.n}</b>`}</p>
    <p class="muted" id="sHint">${tempo ? (r.stars === 0 ? $t('Probier es mit einem langsameren Tempo – oder nochmal Note für Note.') : r.stars < 3 ? $t('Für drei Sterne: mindestens 9 von 10 Noten im Takt.') : level.bpm < song.bpm - 1 ? $t('Stark! Schaffst du es auch schneller?') : $t('Besser geht es nicht!')) : r.first ? $t('Jetzt kannst du das Lied auch <b>im Tempo</b> spielen.') : r.stars < 3 ? $t('Für drei Sterne: mindestens 9 von 10 Noten beim ersten Versuch.') : $t('Alles richtig gelesen!')}</p>
    <div class="row"><button class="btn" data-act="book">Liederbuch</button><button class="btn" data-act="again">Nochmal</button>${!tempo ? $t('<button class="btn go" data-act="tempo">Im Tempo spielen</button>') : next && songOpen(p, next) && r.stars > 0 ? $t('<button class="btn go" data-act="next">Nächstes Lied</button>') : ''}</div></div>`,
  { book: () => songBook(app), again: () => songCard(app, song), tempo: () => songCard(app, song), next: () => songCard(app, next) });
  app.audio.fanfare(Math.max(1, r.stars));
}
