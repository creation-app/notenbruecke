import { $t, EN, longDate } from './lang.js';
// Menüs und Übersichten (DOM über der Pixelwelt).
import { N, nameHtml, nameStr, noteOfMidi, midiOf, staffPos, describePos, ledgerPositions } from './music.js';
import { WORLDS, LEVELS, TYPE_LABEL, ALL_NOTES, levelsOf, doneCount, worldUnlocked, levelUnlocked, nextLevel, totalStars, creatureTotal, PLACEMENT, PLACEMENT_Q, PLACEMENT_PASS } from './levels.js';
import { letterName, showName } from './music.js';
import { PEGASUS, PEGASUS_WORLD, WILD, petName, wildLevel, ownedPets, duePets } from './pets.js';
import { HEROES, HATS, hatOf, buddyStage, BUDDY_STAGE, makeHero, makeCreature, makePet, makeEgg, cv, drawStaff, drawClef, drawNote, drawLedgers, yOfPos, C } from './gfx.js';
import { newProfile, importCode, exportShort, importShort, exportPayload, importPayload, streak, dayKey, practiced, practiceDays, DAY_MIN_S } from './save.js';
import { CONFIG, showPrice } from './config.js';
import { SONGS, gainFor, refFor } from './audio.js';
import { trainSetup, trainCard } from './trainui.js';
import { accountScreen, loginForm, registerForm } from './accountui.js';
import { takePending } from './pieceui.js';
import { feedbackScreen, feedbackBar, feedbackHandlers } from './feedback.js';
import { ANBIETER as ANB } from './anbieter.mjs';
import { canSpeak } from './speak.js';
import { accountsOn, ago, pull, redeem, checkout, subState, refreshBilling } from './account.js';
import { weakNotes, WEAK_MIN, boardDisc } from './training.js';
import { INSTR, INSTRUMENTS, isGuitar } from './instrument.js';
import { SETS, LEVEL_SET, SKIP_KEY } from './levels.js';
import { track, once, flushStats } from './stats.js';
import { classify } from './music.js';
import { dailyBar, dailyCard } from './dailyui.js';
import { endlessTile, endlessCard } from './endlessui.js';
import { songTile, songBook } from './songui.js';
import { songs, songRec } from './songs.js';
import { ENDLESS_TYPES, endlessBest, endlessTop } from './endless.js';
import { nest } from './daily.js';
import { EGGS } from './pets.js';
import { prevWorld, masterLevels, masterOpen, findLevel, crownOf, crownCount, worldMastered, MASTER_RULES, MASTER_LEN } from './levels.js';
import qrcode from 'qrcode-generator';
const idsOf = set => set.worlds.map((w, i) => set.levels.filter(l => l.world === i).map(l => l.id));
const worldIds = () => idsOf(SETS[LEVEL_SET]);
const seenKey = world => (isGuitar() ? 'g' : '') + world;
import { isMastered, topConfusions } from './srs.js';
import { a4FromCents } from './pitch.js';
import { INTRO, WORLD_INTRO, WORLD_OUTRO, LEVEL_STORY } from './story.js';
import { fmtTime } from './jump.js';
import { freshBox, fillFresh } from './neu.js';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** Krone einer Meisterprüfung: 0 keine, 1 Bronze, 2 Silber, 3 Gold. */
export const crown = (n, cls = '') => `<span class="crown c${n} ${cls}" role="img" aria-label="${[$t('noch keine Krone'), $t('Bronze-Krone'), $t('Silber-Krone'), $t('Gold-Krone')][n]}"></span>`;
const CROWN_NAME = ['', $t('Bronze'), $t('Silber'), $t('Gold')];
export const stars = (n, cls = '') => $t`<span class="stars ${cls}" role="img" aria-label="${n} von 3 Sternen">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const safeN = k => { try { return N(k); } catch (e) { return null; } };
function crCanvas(key, locked, size = 64) { const n = N(key), c = makeCreature(((n.step % 7) + 7) % 7, n.alt, locked); c.style.width = c.style.height = size + 'px'; c.className = 'pix'; c.setAttribute('aria-hidden', 'true'); return c; }
function heroCanvas(i, size = 72, hat = 0) { const c = makeHero(i, hat).idle0; c.style.width = size + 'px'; c.style.height = size * 24 / 18 + 'px'; c.className = 'pix'; c.setAttribute('aria-hidden', 'true'); return c; }
export function fill(root) { root.querySelectorAll('[data-cr]').forEach(e => e.appendChild(crCanvas(e.dataset.cr, e.dataset.locked === '1', +e.dataset.size || 64))); root.querySelectorAll('[data-egg]').forEach(e => { const c = makeEgg(+e.dataset.egg, +e.dataset.warm || 0, e.dataset.locked === '1'), size = +e.dataset.size || 48; c.style.height = size + 'px'; c.style.width = size * c.width / c.height + 'px'; c.className = 'pix'; c.setAttribute('aria-hidden', 'true'); e.appendChild(c); }); root.querySelectorAll('[data-pet]').forEach(e => { const c = makePet(e.dataset.pet, e.dataset.locked === '1')[0], size = +e.dataset.size || 64; c.style.width = size + 'px'; c.style.height = size * c.height / c.width + 'px'; c.className = 'pix'; c.setAttribute('aria-hidden', 'true'); e.appendChild(c); }); root.querySelectorAll('[data-hero]').forEach(e => e.appendChild(heroCanvas(+e.dataset.hero, +e.dataset.size || 72, +e.dataset.hat || 0))); }

export function title(app) {
  app.backdrop('himmel'); const ps = app.state.profiles, has = ps.length > 0, signed = ps.filter(p => p.acct);
  const start = () => { app.audio.ensure(); app.musicReady = true; app.audio.startMusic(); };
  // Das Konto drängt sich nicht vor: neue Spieler legen erst ein Profil an, das Konto wird nach dem ersten Fortschritt angeboten (accountNews) und steht in den Einstellungen. Hier nur der Weg zurück zu einem vorhandenen Konto.
  const acc = !accountsOn() ? '' : signed.length ? $t`<p class="tsigned">Angemeldet als <b>${signed.map(p => esc(p.acct.name)).join(', ')}</b></p>` : $t('<button class="tlink" data-act="acc">Ich habe schon ein Konto</button>');
  app.screen($t`<div class="title"><div class="logo">DIE<br>NOTENBRÜCKE</div><p class="sub">Ein Abenteuer auf fünf Linien</p>
    <div class="tmain"><button class="btn big" data-act="go">${has ? $t('Weiterspielen') : $t('Neues Spiel')}</button>${has ? $t('<button class="btn" data-act="quick">Freies Training</button>') : ''}</div>${acc ? `<div class="tlinks">${acc}</div>` : ''}
    <button class="tlink tinfo" data-act="info">Info und Datenschutz</button>${langLink()}${CONFIG.beta ? `<div class="betabox" id="betaBox"><b>Beta-Funktionen zum Ausprobieren</b> <span class="betatag">Beta</span><ul><li><b>🔊 Vorlesen:</b> Knopf „Vorlesen“ oben auf jeder Level-Karte (automatisch: Einstellungen).</li><li><b>🎵 Eigene Stücke, auch vom Foto:</b> Karte → unten „Liederbuch“ → „Eigenes Stück“.</li></ul></div>` : ''}</div>`, { acc: () => { app.audio.ensure(); loginForm(app, () => title(app)); },
    go: () => { start(); has ? profiles(app) : newProf(app); },
    quick: () => { start(); if (app.state.profiles.length === 1) { app.state.current = app.state.profiles[0].id; app.save(); app.applyProfile(); trainSetup(app); } else profiles(app, 'train'); }, info: () => about(app, () => title(app)) }, 'clear');
}
export function profiles(app, to) {
  app.backdrop('himmel');
  app.screen($t`<h2>${to === 'train' ? $t('Wer trainiert?') : $t('Wer spielt?')}</h2><div class="plist">${app.state.profiles.map(p => $t`<button class="pcard" data-act="pick" data-id="${p.id}"><span data-hero="${p.hero}" data-hat="${hatOf(p, totalStars(p))}"></span><b>${esc(p.name)}</b><small>${totalStars(p)} Sterne · ${p.creatures.length} Notenwesen</small></button>`).join('')}
    <button class="pcard new" data-act="new"><span class="plus">+</span><b>Neu</b><small>Neues Profil</small></button></div>
    <div class="row">${accountsOn() ? $t('<button class="btn" data-act="acc">Mit Konto anmelden</button>') : ''}<button class="btn" data-act="code">Spielstand-Code eingeben</button></div>`, {
    pick: e => { app.state.current = e.dataset.id; app.save(); app.applyProfile(); pull(app, app.profile); const go = () => (to === 'train' ? trainSetup(app) : map(app)); accountNewsDue(app.profile) ? accountNews(app, go) : go(); }, new: () => newProf(app), code: () => importScreen(app), acc: () => loginForm(app, () => profiles(app, to)) });
}
/** Einmaliger Hinweis für alle, die schon spielen und noch kein Konto haben. */
export function accountNewsDue(p) { return accountsOn() && !!p && !p.acct && !p.acctInfo && (Object.keys(p.levels || {}).length > 0 || !!p.train || (p.skip || p.skipG || []).some(Boolean)); }
export function accountNews(app, then) {
  const p = app.profile, seen = () => { p.acctInfo = true; app.save(); };
  app.screen($t`<div class="news"><small class="kicker">Tipp</small><h2>Sichere deinen Spielstand</h2>
    <ul class="plus"><li><b>Nichts geht verloren.</b> Dein Spielstand ist online gesichert.</li><li><b>Überall weiterspielen.</b> Auf Handy, Tablet und Computer.</li><li><b>Vollversion auf jedem Gerät.</b> Abo oder Code gelten überall, wo du dich anmeldest.</li></ul>
    <p class="muted">Kostenlos. Du brauchst nur einen Benutzernamen und ein Passwort. Alles, was „${esc(p.name)}“ bisher erreicht hat, kommt mit.</p>
    <div class="row"><button class="btn" data-act="later">Später</button><button class="btn go" data-act="reg">Konto erstellen</button></div></div>`, {
    later: () => { seen(); app.toast($t('Du findest das Konto jederzeit in den <b>Einstellungen</b>.')); then(); }, reg: () => { seen(); registerForm(app, then, then); } });
}

function newProf(app, withAccount) {
  let hero = 0, mode = 'abenteuer', instr = 'klavier';
  const render = () => app.screen($t`<h2>Neues Profil</h2>${withAccount ? $t('<p class="note">Erst dein Profil, im nächsten Schritt dein Konto.</p>') : ''}<div class="fld">Mein Instrument<div class="row instr">${INSTRUMENTS.map(i => `<button class="btn opt ${instr === i.id ? 'sel' : ''}" data-act="instr" data-v="${i.id}" aria-pressed="${instr === i.id}"><b>${i.name}</b></button>`).join('')}</div></div>
    <label class="fld">Dein Name<input id="pname" maxlength="20" autocomplete="off" value="${esc(app._pn || '')}"></label>
    <div class="fld">Deine Figur<div class="heroes">${HEROES.map((h, i) => `<button class="hpick ${i === hero ? 'sel' : ''}" data-act="hero" data-i="${i}" aria-label="Figur ${h.name}"><span data-hero="${i}" data-size="60"></span></button>`).join('')}</div></div>
    <div class="fld">So möchte ich spielen<div class="row"><button class="btn opt ${mode === 'abenteuer' ? 'sel' : ''}" data-act="mode" data-m="abenteuer"><b>Abenteuer</b><small>Mit mehr Tipps und ohne Zeitdruck</small></button>
    <button class="btn opt ${mode === 'profi' ? 'sel' : ''}" data-act="mode" data-m="profi"><b>Profi</b><small>Mit Stoppuhr, Serien und weniger Tipps</small></button></div></div>
    <p class="err" id="perr" role="alert"></p><div class="row">${app.state.profiles.length || withAccount ? $t('<button class="btn" data-act="back">Zurück</button>') : ''}<button class="btn go" data-act="ok">${withAccount ? $t('Weiter') : $t('Los geht’s')}</button></div>`, {
    hero: e => { keep(); hero = +e.dataset.i; render(); }, mode: e => { keep(); mode = e.dataset.m; render(); }, instr: e => { keep(); instr = e.dataset.v; render(); }, back: () => app.state.profiles.length ? profiles(app) : title(app),
    ok: () => { const name = document.getElementById('pname').value.trim(); if (!name) { document.getElementById('perr').textContent = $t('Bitte gib einen Namen ein.'); return; }
      const p = newProfile(name, hero, mode); p.created = Date.now(); if (instr !== 'klavier') p.instr = instr; once(p, '1-profil-angelegt'); track('kontext/neues-profil/' + instr); app.state.profiles.push(p); app.state.current = p.id; app._pn = ''; app.save(); app.applyProfile(); const go = () => story(app, INTRO, () => { p.seenIntro = true; app.save(); askLevel(app); }); withAccount ? registerForm(app, go, go) : go(); } });
  const keep = () => { app._pn = document.getElementById('pname').value; };
  render();
}
function importScreen(app, back) {
  app.screen($t`<h2>Spielstand-Code eingeben</h2><p>Tippe deinen Kurzcode ein (12 Zeichen) oder füge einen Spielstand-Link ein.</p><textarea id="codeIn" rows="3" spellcheck="false" autocapitalize="characters" aria-label="Spielstand-Code"></textarea>
    <label class="fld">Dein Name (nur beim Kurzcode nötig)<input id="codeName" maxlength="20" autocomplete="off"></label><p class="err" id="cerr" role="alert"></p>
    <div class="row"><button class="btn" data-act="back">Zurück</button><button class="btn go" data-act="ok">Laden</button></div>`, { back: () => (back || profiles)(app),
    ok: async () => { try { const raw = document.getElementById('codeIn').value.trim(); let p; const link = /#s=([A-Za-z0-9_-]+)/.exec(raw);
      if (link) p = await importPayload(link[1]); else if (/^NB1\./.test(raw)) p = importCode(raw); else { p = importShort(raw, { klavier: idsOf(SETS.klavier), gitarre: idsOf(SETS.gitarre) }); const nm = document.getElementById('codeName').value.trim(); if (!nm) throw new Error($t('Bitte gib noch deinen Namen ein.')); p.name = nm.slice(0, 20);
        SETS[p.instr || 'klavier'].levels.forEach(l => { if (p.levels[l.id] && l.type !== 'regen') l.notes.forEach(k => { if (!p.creatures.includes(k)) p.creatures.push(k); p.notes[k] = p.notes[k] || { box: 2, seen: 1, ok: 1 }; }); }); p.seenWorld = { 0: 1, 1: 1, 2: 1, 3: 1, g0: 1, g1: 1, g2: 1, g3: 1 }; p.calibrated = false; }
      const i = app.state.profiles.findIndex(q => q.id === p.id); if (i >= 0) app.state.profiles[i] = p; else app.state.profiles.push(p);
      app.state.current = p.id; app.save(); app.applyProfile(); map(app); } catch (e) { document.getElementById('cerr').textContent = e.message; } } });
}

function askLevel(app) {
  app.screen($t`<h2>Kennst du schon Noten?</h2><p>Wer schon Noten lesen kann, muss nicht ganz vorne anfangen. Ein kurzer Test findet den passenden Einstieg: erst Noten benennen, dann ${INSTR.at} spielen. ${INSTR.has}</p>
    <div class="row"><button class="btn opt" data-act="new"><b>Ich fange neu an</b><small>Los geht es mit den ersten zwei Tönen</small></button><button class="btn opt go" data-act="test"><b>Ich kann schon etwas</b><small>Kurzer Test für den richtigen Einstieg</small></button></div>`, { new: () => { once(app.profile, '2-einstieg-gewaehlt'); track('einstieg/von-vorne'); map(app); }, test: () => { once(app.profile, '2-einstieg-gewaehlt'); track('einstieg/test'); startPlacement(app, () => map(app)); } });
}
/** Mikrofon einschalten (für den Spiel-Teil), bei Bedarf einstimmen, dann testen. Ohne Mikrofon wird nur das Lesen getestet. */
export async function startPlacement(app, then) { app.audio.ensure(); const r = await app.audio.startMic(); if (r === 'on' && !app.profile.calibrated) calibrate(app, () => placement(app, then)); else placement(app, then); }
/** Einstufung: je Stufe erst Noten benennen, dann (mit Mikrofon) Noten am Klavier spielen. Bei der ersten nicht bestandenen Stufe ist Schluss. */
export function placement(app, then) {
  app.audio.stopMusic(); const p = app.profile, mic = app.audio.micState === 'on'; let si = 0, qi = 0, right = 0, cur = null, last = null, reached = null, fb = '', mode = 'read', busy = false, asking = false, t0 = 0;
  const order = ['c', 'cis', 'des', 'd', 'es', 'e', 'f', 'fis', 'g', 'gis', 'as', 'a', 'b', 'h'], PLAY_Q = 3, PLAY_PASS = 2, READ_MS = 6000, PLAY_MS = 9000;
  const pick = () => { const st = PLACEMENT[si]; let k; do { k = st.notes[Math.floor(Math.random() * st.notes.length)]; } while (k === last && st.notes.length > 1); last = k; cur = N(k); t0 = performance.now(); };
  const finish = () => { app.calib = null; const done = reached; if (done) { p[SKIP_KEY] = done.skip.map((v, i) => Math.max(v, (p[SKIP_KEY] || [])[i] || 0)); p.seenWorld = p.seenWorld || {}; } app.save(); track('einstufung-' + (done ? PLACEMENT.indexOf(done) + 1 : 0));
    const w = done ? (done.skip[2] ? 2 : done.skip[1] ? 1 : 0) : 0, start = done ? levelsOf(w)[Math.min(done.skip[w], levelsOf(w).length) - 1] : null;
    app.screen($t`<h2>${done ? $t('Dein Einstieg steht fest') : $t('Du startest am Anfang')}</h2><p class="lead">${done ? $t`Sicher gelesen${mic ? $t(' und gespielt') : ''}: <b>${esc(done.name)}</b>.` : $t('Das macht nichts: Im ersten Level lernst du die Noten Schritt für Schritt.')}</p>
      ${start ? (app.locked(start) ? $t`<p>Dein passender Einstieg ist <b>${esc(start.title)}</b> in „${esc(WORLDS[w].name)}“. Dieses Level gehört zur Vollversion. Zum Ausprobieren sind die ersten ${CONFIG.freeCount} Level der ersten Welt frei.</p>` : $t`<p>Du kannst jetzt direkt bei <b>${esc(start.title)}</b> in „${esc(WORLDS[w].name)}“ einsteigen. Alle Level davor sind offen, falls du sie trotzdem spielen möchtest.</p>`) : ''}${mic ? '' : $t`<p class="note warn">Ohne Mikrofon wurde nur das Lesen getestet, nicht das Spielen ${INSTR.at}.</p>`}<div class="row">${done && PLACEMENT.indexOf(done) >= 2 ? $t('<button class="btn" data-act="train">Direkt ins Training</button>') : ''}<button class="btn go" data-act="ok">Zur Karte</button></div>${done && PLACEMENT.indexOf(done) >= 2 ? $t('<p class="muted">Im Training übst du Tempo und Treffsicherheit, ohne Level und Geschichte.</p>') : ''}`, { ok: () => { if (done) p.lastWorld = w; then(); }, train: () => { p.lastWorld = w; app.save(); trainSetup(app); } }); };
  const passed = () => { reached = PLACEMENT[si]; si++; qi = 0; right = 0; mode = 'read'; fb = $t('Stufe geschafft! Weiter geht es.'); if (si >= PLACEMENT.length) return finish(); pick(); render(); };
  const judge = ok => { const slow = performance.now() - t0 > (mode === 'read' ? READ_MS : PLAY_MS); if (ok && !slow) right++; else if (ok) fb = $t('Richtig – aber noch nicht flüssig. Das üben wir.'); qi++; const st = PLACEMENT[si], total = mode === 'read' ? PLACEMENT_Q : PLAY_Q, need = mode === 'read' ? PLACEMENT_PASS : PLAY_PASS;
    if (qi >= total) { if (right < need) return finish(); if (mode === 'read' && mic) { mode = 'play'; qi = 0; right = 0; fb = $t`Gut gelesen! Jetzt ${INSTR.at}.`; } else return passed(); }
    pick(); render(); };
  const render = () => { const st = PLACEMENT[si], names = [...new Set((st.acc ? [...st.notes, 'f1', 'h1', 'c2', 'e2', 'g1', 'a1', 'd2'] : ['c1', 'd1', 'e1', 'f1', 'g1', 'a1', 'h1']).map(k => letterName(N(k))))].sort((a, b) => order.indexOf(a) - order.indexOf(b)), play = mode === 'play';
    const total = play ? PLAY_Q : PLACEMENT_Q, dots = Array.from({ length: total }, (_, k) => `<i class="${k < qi ? 'on' : k === qi ? 'now' : ''}"></i>`).join('');
    app.screen($t`<div class="maphead"><small class="kicker">Einstufung · Stufe ${si + 1} von ${PLACEMENT.length} · ${esc(st.name)}</small>${asking ? $t`<span class="row tight"><b>Test wirklich abbrechen?</b><button class="btn sm" data-act="no">Nein, weiter</button><button class="btn sm danger" data-act="yes">Ja, abbrechen</button></span>` : $t('<button class="btn quiet" data-act="stop">✕ Test abbrechen</button>')}</div>
      <h2>${play ? $t`Spiele diese Note ${INSTR.onThe}` : $t('Wie heißt diese Note?')}</h2><div class="place"><div id="plStaff"></div><div><div class="dots small" role="img" aria-label="Frage ${qi + 1} von ${total}">${dots}</div><p class="note ${/^(Richtig|Gut|Stufe|Correct|Played correctly|Well read|Stage)/.test(fb) ? 'ok' : 'warn'}" role="status">${fb}</p>
      <p class="muted">${play ? $t`Spiele die Note einmal, zügig, aber ohne Hektik. ${INSTR.octave} Danach kommt von selbst die nächste.` : $t('Tippe unten den Namen an, zügig, aber ohne Hektik. Danach kommt von selbst die nächste Note.')}</p></div></div>
      ${play ? '' : `<div class="answers small">${names.map(n => `<button class="btn ans" data-act="a" data-n="${n}">${showName(n)}</button>`).join('')}</div>`}`, {
      stop: () => { asking = true; render(); }, no: () => { asking = false; render(); }, yes: () => finish(), a: e => { const ok = letterName(cur) === e.dataset.n; fb = ok ? $t('Richtig!') : $t`Das war ${nameStr(cur)}.`; app.audio.sfx(ok ? 'ok' : 'miss'); judge(ok); } }, 'wide');
    document.getElementById('plStaff').appendChild(staffCanvas(cur, st.clef));
    app.calib = play ? { level() {}, onNote(midi) { if (busy) return; const c = classify(midiOf(cur), midi), ok = c === 'correct'; fb = ok ? $t('Richtig gespielt!') : c === 'wrong' ? $t`Das war ${nameStr(noteOfMidi(midi, cur.alt < 0))}, gesucht war ${nameStr(cur)}.` : $t`Das war ein ${showName(letterName(cur))}, aber in einer anderen Oktave.`;
      app.audio.sfx(ok ? 'ok' : 'miss'); busy = true; setTimeout(() => { busy = false; judge(ok); }, 700); } } : null; };
  pick(); render();
}

/** Erzählbild: Text Seite für Seite. */
export function story(app, pages, then, theme) {
  app.backdrop(theme || (app.scene && app.scene.theme) || 'himmel'); let i = 0;
  const render = () => app.screen($t`<div class="story"><span data-hero="${app.profile ? app.profile.hero : 0}" data-hat="${app.profile ? hatOf(app.profile, totalStars(app.profile)) : 0}" data-size="90"></span><p data-read>${esc(pages[i])}</p></div>
    <div class="row"><button class="btn quiet" data-act="skip">Geschichte überspringen</button><button class="btn go" data-act="next">${i < pages.length - 1 ? $t('Weiter') : $t('Los!')}</button></div>`, {
    next: () => { app.audio.sfx('click'); if (++i >= pages.length) then(); else render(); }, skip: () => then() }, 'low');
  render();
}

/** Neue Tiere freigeschaltet (einmalig): der Pegasus nach der zweiten Welt, ein wildes Tier nach jedem Level der letzten Welt. Mehrere auf einmal (z. B. nach dem Laden eines Spielstands) kommen auf eine gemeinsame Karte. */
export function petCard(app, ids, then) {
  const p = app.profile, one = ids.length === 1 ? ids[0] : null, peg = ids.includes(PEGASUS), lv = one && wildLevel(one); app.audio.sfx('star');
  const pegLine = $t('Der Pegasus fliegt dir ab jetzt im Spiel hinterher.');
  app.screen(one ? $t`<div class="petcard"><small class="kicker">Neues Tier freigeschaltet</small><h2>${peg ? $t('Der Pegasus') : esc(petName(one))}</h2><span data-pet="${one}" data-size="192"></span><p class="lead">Du hast „${esc(peg ? WORLDS[PEGASUS_WORLD].name : lv ? lv.title : '')}“ geschafft!</p>
    <p>${peg ? pegLine : $t('Dieses Tier wohnt jetzt in deiner Sammlung.')} <span class="tip">Auf der Karte unter <b>Sammlung</b> wählst du deinen <b>Begleiter</b> und einen <b>Hut</b> für deine Figur.</span></p>
    <div class="row">${peg ? '' : $t('<button class="btn" data-act="take">Als Begleiter mitnehmen</button>')}<button class="btn go big" data-act="ok">Weiter</button></div></div>`
    : $t`<div class="petcard"><small class="kicker">Neue Tiere freigeschaltet</small><h2>${ids.length} neue Tiere</h2><div class="petrow">${ids.map(id => `<span class="crcard pet"><span data-pet="${id}" data-size="72"></span><b>${esc(petName(id))}</b></span>`).join('')}</div>
    <p>${peg ? pegLine + ' ' : ''}Alle Tiere wohnen jetzt in deiner <b>Sammlung</b> – dort wählst du <b>Begleiter</b> und <b>Hut</b>.</p><div class="row"><button class="btn go big" data-act="ok">Weiter</button></div></div>`,
    { ok: then, take: () => { p.buddy = one; app.save(); app.refreshLook(); app.audio.sfx('ok'); then(); } });
}
/** Eine Welt im Nebel: kurz, und nur bei der nächsten Welt steht, wie viele Level noch fehlen. */
const LOCK = '<svg class="padlock" viewBox="0 0 10 12" aria-hidden="true" shape-rendering="crispEdges"><path d="M2 0h6v1H2zM1 1h1v4H1zM8 1h1v4H8zM0 5h10v7H0z"/><path class="kh" d="M4 7h2v3H4z"/></svg>';
function fogTab(p, i) {
  const pv = prevWorld(i), left = WORLDS[i].need - doneCount(p, pv);
  return $t`${LOCK}Im Nebel${worldUnlocked(p, pv) && left > 0 ? $t`<small>noch ${left} Level in „${esc(WORLDS[pv].short)}“</small>` : ''}`;
}
export function map(app, world) {
  app.refreshLook();
  const p = app.profile; if (world == null) world = p.lastWorld || 0; if (!worldUnlocked(p, world)) world = 0; p.lastWorld = world; p.seenWorld = p.seenWorld || {};
  const W = WORLDS[world]; app.backdrop(W.theme);
  if (app.pendingPiece && takePending(app)) return;
  { const due = duePets(p); if (due.length) { p.pets = [...(Array.isArray(p.pets) ? p.pets : []), ...due]; if (due.includes(PEGASUS)) p.buddy = PEGASUS; app.save(); app.refreshLook(); due.forEach(id => track('tier/' + id)); return petCard(app, due, () => map(app, world)); } }
  if (!p.seenWorld[seenKey(world)]) { p.seenWorld[seenKey(world)] = 1; app.save(); return story(app, WORLD_INTRO[world], () => map(app, world), W.theme); }
  const ls = levelsOf(world), mOpen = masterOpen(p, world), kr = crownCount(p), goal = p.goal || 5, today = Math.floor((p.days[dayKey()] || 0) / 60);
  const first = !Object.keys(p.levels || {}).length, nextL = ls.find(l => levelUnlocked(p, l) && !p.levels[l.id]); // allererste Karte: nur das Nötigste, und klar zeigen, wo es losgeht
  const mBlock = $t`<h3 class="mapq mq2 ${mOpen ? 'first' : ''}">Meisterprüfungen <small>${mOpen ? $t('Alle Noten dieser Welt – schneller und ohne Hilfen. Hol dir die Gold-Kronen!') : $t('Sie öffnen sich, wenn du alle Level dieser Welt geschafft hast.')}</small></h3>
    <div class="nodes masters">${masterLevels(world).map(l => { const c = crownOf(p, l); return `<button class="node master t-${l.type} ${c ? 'done' : ''}" ${mOpen ? '' : 'disabled'} data-act="lvl" data-id="${l.id}"><b>${esc(l.title)}</b><small>${TYPE_LABEL[l.type]}</small>${!mOpen ? LOCK : app.locked(l) ? $t('<small class="lock full">Vollversion</small>') : crown(c)}</button>`; }).join('')}</div>`;
  app.screen($t`<div class="maphead"><button class="chip" data-act="prof" aria-label="Profil wechseln"><span data-hero="${p.hero}" data-hat="${hatOf(p, totalStars(p))}" data-size="36"></span><b>${esc(p.name)}</b></button>
    <div class="row tight"><span class="pill goal ${today >= goal ? 'ok' : ''}" role="img" aria-label="Tagesziel: ${today} von ${goal} Minuten">Heute geübt: ${Math.min(today, goal)} von ${goal} Minuten<i style="width:${Math.min(100, 100 * today / goal)}%"></i></span><span class="pill">${totalStars(p)} Sterne</span>${kr.any ? $t`<span class="pill kr">${kr.gold} von ${kr.total} Gold-Kronen</span>` : ''}</div></div>
    ${first ? '' : `${feedbackBar(p)}${dailyBar(p)}`}
    ${first ? $t('<h3 class="mapq">Dein Abenteuer beginnt hier: Tippe auf das leuchtende Level!</h3>') : ''}
    <div class="tabs" role="tablist">${WORLDS.map((w, i) => { const open = worldUnlocked(p, i); return `<button role="tab" aria-selected="${i === world}" class="tab ${i === world ? 'sel' : ''}" ${open ? '' : 'disabled'} data-act="world" data-w="${i}">${open ? esc(w.name) + (worldMastered(p, i) ? ' ' + crown(3, 'mini') : '') : fogTab(p, i)}</button>`; }).join('')}</div>
    ${mOpen ? mBlock + $t('<h3 class="mapq mq2">Alle Level dieser Welt</h3>') : ''}
    <div class="nodes">${ls.map((l, i) => { const open = levelUnlocked(p, l), rec = p.levels[l.id]; const nx = l === nextL && !app.locked(l); return `<button class="node t-${l.type} ${rec ? 'done' : ''} ${nx ? 'next' : ''}" ${open ? '' : 'disabled'} data-act="lvl" data-id="${l.id}"${open ? '' : $t` aria-label="Level ${i + 1}: ${esc(l.title)}, noch im Nebel"`}>${nx ? `<span class="go-here">${first ? $t('Hier geht’s los!') : $t('Weiter')}</span>` : ''}<span class="num">${i + 1}</span><b>${esc(l.title)}</b>${open ? `<small>${TYPE_LABEL[l.type]}</small>` : ''}${!open ? LOCK : app.locked(l) ? $t('<small class="lock full">Vollversion</small>') : stars(rec ? rec.stars : 0)}</button>`; }).join('')}</div>${mOpen ? '' : mBlock}
    <nav class="mapnav" aria-label="Bereiche"><div class="playrow"><button class="btn play tr" data-act="train"><b>Freies Training</b><small>Tempo üben, ohne Level</small></button>${first ? '' : endlessTile(p) + songTile(p)}</div>
    <div class="morerow"><button class="btn" data-act="coll"><b>Sammlung</b></button><button class="btn" data-act="pass"><b>Übungspass</b></button><button class="btn" data-act="book"><b>Geschichte</b></button><button class="btn" data-act="set" aria-label="Einstellungen: ${accountsOn() ? $t('Konto, Ton, Mikro') : $t('Ton, Mikro, Code')}"><b>Einstellungen</b></button></div></nav>`, {
    prof: () => profiles(app), daily: () => app.needFull($t('Die Tagesaufgabe')) || dailyCard(app), endless: () => app.needFull($t('Der Endlos-Modus')) || endlessCard(app), songs: () => app.needFull($t('Das Liederbuch')) || songBook(app), train: () => app.needFull($t('Das freie Training')) || trainSetup(app), coll: () => collection(app), pass: () => pass(app), set: () => settings(app), book: () => storyBook(app, null, () => map(app, world)),
    world: e => map(app, +e.dataset.w), lvl: e => levelCard(app, findLevel(e.dataset.id)), ...feedbackHandlers(app, () => map(app, world)) }, 'wide map');
  { const nx = document.querySelector('#screen .node.next'); if (nx && nx.scrollIntoView) nx.scrollIntoView({ block: 'nearest' }); }
  if (CONFIG.shop && !app.licensed) for (const b of document.querySelectorAll('#screen [data-act="daily"], #screen [data-act="endless"], #screen [data-act="songs"], #screen .mapnav [data-act="train"] b')) { const t = b.querySelector ? (b.querySelector('b') || b) : b; if (!t.querySelector('.lockfull')) t.insertAdjacentHTML('beforeend', $t(' <span class="lockfull">Vollversion</span>')); }
}

/** Anleitung auf der Level-Karte (wird vorgelesen; tools/vorlesetexte.mjs zählt alle Fassungen auf). */
export function howText(level, keys) {
  const rule = level.master ? MASTER_RULES[level.type][3] : null, goldLine = !level.master ? '' : level.type === 'regen' ? $t`Für Gold: mindestens <b>${rule.correct} Noten</b> in 60 Sekunden und höchstens <b>${rule.errors} Fehler</b>.` : $t`Für Gold: mindestens <b>${Math.ceil(rule.ratio * MASTER_LEN[level.type] - 1e-9)} von ${MASTER_LEN[level.type]}</b> beim ersten Versuch und im Schnitt höchstens <b>${String(rule.perNote).replace('.', ',')} Sekunden</b> pro Note.`;
  return level.endless ? { jump: $t`Lies jede Note und spiele sie ${INSTR.onThe}. Für jede Note hast du nur begrenzt Zeit – und es wird immer knapper.${keys ? '' : $t(' <b>Achte auf eine ruhige Umgebung:</b> Jeder falsche Ton, den das Mikrofon hört, kostet ein Leben.')}`, regen: $t('Tippe den Namen jeder Note, bevor sie das Tor erreicht. Der Notenregen wird immer schneller.'), bau: $t('Setze jede Note an die richtige Stelle. Für jede Note hast du nur begrenzt Zeit – und es wird immer knapper.') }[level.type] + $t(' Du hast <b>drei Leben</b>.') : level.master ? { jump: $t`Lies jede Note und spiele sie ${INSTR.onThe} – es kommen <b>alle Noten dieser Welt</b>, und es gibt keine Tipps.`, regen: $t('Tippe den Namen jeder Note. Es kommen <b>alle Noten dieser Welt</b>, und der Notenregen ist von Anfang an schnell.'), bau: $t('Setze jede Note an die richtige Stelle. Es kommen <b>alle Noten dieser Welt</b> – zügig und ohne Fehler!') }[level.type] + ' ' + goldLine : { jump: $t`Lies die leuchtende Note und spiele sie ${INSTR.onThe}. ${INSTR.octave}`, boss: $t`Spiele die Melodie Note für Note ${INSTR.onThe}.`, regen: $t('Tippe den Namen der leuchtenden Note, bevor sie das Tor erreicht. 60 Sekunden!'), bau: $t('Schiebe die Note an die richtige Stelle und tippe auf „Setzen“.') }[level.type];
}

export function levelCard(app, level) {
  if (app.locked(level)) return paywall(app, level);
  const p = app.profile, needsPiano = level.type === 'jump' || level.type === 'boss', mic = app.audio.micState, keys = app.keysOn;
  const eBest = level.endless ? endlessBest(p, level.type) : 0;
  const how = howText(level, keys);
  let micLine = '';
  if (needsPiano) micLine = keys ? $t`<p class="note">Du spielst mit: ${INSTR.pad}.</p>` : mic === 'on' ? $t('<p class="note ok">Mikrofon ist an.</p>') : mic === 'off' ? $t`<p class="note">${INSTR.place} Das Spiel fragt gleich nach dem Mikrofon.</p>` : $t`<p class="note warn">${mic === 'denied' ? $t('Das Mikrofon wurde nicht erlaubt.') : $t('Hier gibt es kein Mikrofon.')} Öffne den Link direkt in Safari oder Chrome und erlaube dort das Mikrofon. Bis dahin kannst du ohne Mikrofon spielen (${INSTR.pad}).</p>`;
  micLine = freshBox(level) + micLine; // neue Noten: wo sie im Notensystem und auf dem Instrument liegen
  const blocked = needsPiano && !keys && (mic === 'denied' || mic === 'unsupported');
  app.screen($t`<small class="kicker">${level.endless ? $t('Endlos-Modus · ') + TYPE_LABEL[level.type] : esc(WORLDS[level.world].name) + ' · ' + (level.master ? $t('Meisterprüfung') : TYPE_LABEL[level.type])}</small><h2>${esc(level.title)}</h2>${level.endless ? `<p class="lead">${eBest ? $t`Dein Rekord: <b>${eBest}</b> ${eBest === 1 ? $t('Note') : $t('Noten')}` : $t('Noch kein Rekord – leg einen vor!')}</p>` : level.master ? `<p class="lead">${crown(crownOf(p, level))} ${crownOf(p, level) ? $t`Deine Krone bisher: <b>${CROWN_NAME[crownOf(p, level)]}</b>` : $t('Noch keine Krone')}</p>` : `<p class="lead" data-read>${esc(LEVEL_STORY[level.id] || '')}</p>`}<p data-read>${how}</p>${micLine}
    <div class="row"><button class="btn" data-act="back">Zurück</button>${level.master || level.endless ? '' : $t('<button class="btn" data-act="book">Was bisher geschah</button>')}${blocked ? $t`<button class="btn go" data-act="keys">Ohne Mikrofon: ${INSTR.pad}</button><button class="btn" data-act="go">Mikrofon nochmal versuchen</button>` : $t('<button class="btn go" data-act="go">Los!</button>')}</div>`, {
    back: () => (level.endless ? endlessCard(app) : map(app)), book: () => storyBook(app, level, () => levelCard(app, level)), keys: () => { track('mikro/ohne-mikrofon-gestartet'); app.keysSession = true; app.runLevel(level); },
    go: async () => { app.audio.ensure(); if (needsPiano && !keys) { app.audio.micState = app.audio.micState === 'on' ? 'on' : 'off'; const r = await app.audio.startMic(); if (r !== 'on') return levelCard(app, level);
      if (!p.calibrated) return calibrate(app, () => app.runLevel(level)); } app.runLevel(level); } });
  fillFresh(document.getElementById('screen'), staffCanvas);
}

export function calibrate(app, then) {
  app.audio.stopMusic(); const p = app.profile, cents = [], peaks = [], g0 = app.audio.gain; let last = $t('Ich höre noch nichts.'), peak = 0; app.audio.setA4(440); app.audio.probe(true); // zum Messen stark verstärkt hören
  const finish = (skip) => { track(skip ? 'mikro/einstimmen-uebersprungen' : 'mikro/eingestimmt'); app.calib = null; app.audio.probe(false); if (!skip) { p.a4 = a4FromCents(cents); app.state.micGain = gainFor(peaks); app.state.micRef = refFor(peaks); app.audio.setRef(app.state.micRef); } app.audio.setGain(skip ? g0 : app.state.micGain); p.calibrated = true; app.audio.setA4(p.a4); app.save(); then(); };
  const tune = N(INSTR.tuneKey), tuneMidi = midiOf(tune), want = isGuitar() ? $t('die leere A-Saite') : $t('das mittlere c');
  const render = () => app.screen($t`<h2>${INSTR.name} einstimmen</h2><p>${INSTR.tune} So stellt sich das Spiel auf dein Instrument und dein Mikrofon ein.</p>${isGuitar() ? $t('<p class="muted">Wichtig: Die Gitarre sollte vorher gestimmt sein (Stimmgerät oder Stimm-App), sonst erkennt das Spiel falsche Töne.</p>') : ''}
    <div class="calib"><div class="dots">${[0, 1, 2].map(i => `<i class="${i < cents.length ? 'on' : ''}"></i>`).join('')}</div><p id="calMsg" role="status">${last}</p><div class="meter big" id="calMeter" aria-hidden="true">${'<i></i>'.repeat(12)}</div></div>
    <div class="row"><button class="btn quiet" data-act="skip">Ohne Einstimmen weiter</button></div>`, { skip: () => finish(true) });
  app.calib = { onNote(midi, ev) { const dev = (midi - tuneMidi) * 100 + (ev ? ev.cents : 0);
      if (Math.abs(dev) <= 80) { cents.push(dev); peaks.push(peak); peak = 0; last = $t`Gut! Noch ${3 - cents.length}×`; app.audio.sfx('ok'); if (cents.length >= 3) { const c = Math.round(cents.slice().sort((a, b) => a - b)[1]);
        last = Math.abs(c) < 8 ? $t`${INSTR.tuned} ist gut gestimmt.` : $t`${INSTR.tuned} klingt ${Math.abs(c)} Cent ${c > 0 ? $t('höher') : 'tiefer'}. Das ist gespeichert.`; render(); app.calib = null; setTimeout(() => finish(false), 1600); return; } }
      else last = $t`Das war ${nameStr(noteOfMidi(midi))} – ich brauche ${want}.`; render(); },
    level(rms) { peak = Math.max(peak, rms / app.audio.gain); const m = document.getElementById('calMeter'); if (!m) return; rms = rms / app.audio.gain * gainFor([peak || 1]); const n = rms > 0 ? Math.max(0, Math.min(12, Math.round((Math.log10(rms) + 2.6) * 6))) : 0; [...m.children].forEach((b, i) => { b.className = i < n ? 'on' : ''; }); } };
  render();
}

/** Mikrofon-Pegel neu einstellen (Gerät oder Instrument gewechselt): drei beliebige Töne genügen. */
export function levelCheck(app, then) {
  app.audio.stopMusic(); const g0 = app.audio.gain, peaks = []; let peak = 0, msg = $t('Spiele dreimal einen Ton – egal welchen, so laut wie du sonst spielst.'), done = false; app.audio.probe(true);
  const close = ok => { app.calib = null; app.audio.probe(false); app.audio.setGain(ok ? app.state.micGain : g0); then(); };
  const render = () => app.screen($t`<h2>Mikrofon-Pegel</h2><p>${msg}</p><div class="calib"><div class="dots">${[0, 1, 2].map(i => `<i class="${i < peaks.length ? 'on' : ''}"></i>`).join('')}</div><div class="meter big" id="calMeter" aria-hidden="true">${'<i></i>'.repeat(12)}</div></div>
    <div class="row"><button class="btn quiet" data-act="x">${done ? $t('Fertig') : $t('Abbrechen')}</button></div>`, { x: () => close(done) });
  app.calib = { onNote() { if (done) return; peaks.push(peak); peak = 0; app.audio.sfx('ok');
      if (peaks.length >= 3) { done = true; const g = gainFor(peaks); app.state.micGain = g; app.state.micRef = refFor(peaks); app.audio.setRef(app.state.micRef); app.save(); msg = g > 1.2 ? $t`Eingestellt: Das Spiel hört jetzt ${String(g).replace('.', ',')}-mal so empfindlich hin.` : $t('Eingestellt: Dein Mikrofon ist laut genug.'); render(); app.calib = null; app.audio.probe(false); app.audio.setGain(g); setTimeout(() => { if (done && !document.getElementById('screen').hidden && document.getElementById('calMeter')) close(true); }, 1800); return; }
      msg = $t`Gut! Noch ${3 - peaks.length}×`; render(); },
    level(rms) { peak = Math.max(peak, rms / app.audio.gain); const m = document.getElementById('calMeter'); if (!m) return; const n = rms > 0 ? Math.max(0, Math.min(12, Math.round((Math.log10(rms / app.audio.gain * gainFor([peak || 1])) + 2.6) * 6))) : 0; [...m.children].forEach((b, i) => { b.className = i < n ? 'on' : ''; }); } };
  render();
}
/** Ergebnis einer Meisterprüfung: die Krone, was geklappt hat und was für die nächste fehlt. */
export function masterResult(app, level, res) {
  const c = res.crown, next = c < 3 ? MASTER_RULES[level.type][c + 1] : null, sec = x => x.toFixed(1).replace('.', ',');
  const mine = level.type === 'regen' ? $t`<b>${res.correct}</b> Noten richtig · <b>${res.errors}</b> Fehler` : $t`Beim ersten Versuch richtig: <b>${Math.round(res.ratio * res.n)} von ${res.n}</b> · im Schnitt <b>${sec(res.time / res.n)} Sekunden</b> pro Note`;
  const need = !next ? '' : level.type === 'regen' ? $t`Für ${CROWN_NAME[c + 1]}: mindestens ${next.correct} Noten und höchstens ${next.errors} Fehler.` : $t`Für ${CROWN_NAME[c + 1]}: mindestens ${Math.ceil(next.ratio * res.n - 1e-9)} von ${res.n} beim ersten Versuch und höchstens ${sec(next.perNote)} Sekunden pro Note.`;
  app.screen($t`<div class="petcard"><small class="kicker">${esc(WORLDS[level.world].name)} · Meisterprüfung</small><h2>${c === 3 ? $t('Gold-Krone!') : c === 2 ? $t('Silber-Krone!') : $t('Bronze-Krone!')}</h2>${crown(c, 'huge pop')}<p id="mMine">${mine}</p>
    ${need ? `<p class="muted" id="mNeed">${need}</p>` : $t('<p class="lead">Besser geht es nicht. Du bist Meister!</p>')}${res.best > c ? $t`<p class="muted">Deine beste Krone bleibt: <b>${CROWN_NAME[res.best]}</b>.</p>` : res.better && c > 1 ? $t('<p><b>Neue beste Krone!</b></p>') : ''}
    <div class="row"><button class="btn" data-act="map">Karte</button><button class="btn ${c === 3 ? '' : 'go'}" data-act="again">Nochmal</button></div></div>`, { map: () => map(app, level.world), again: () => levelCard(app, level) });
  app.audio.fanfare(c);
}
export function result(app, level, res) {
  const p = app.profile, nx = nextLevel(level), lastOfWorld = !nx || nx.world !== level.world, canNext = nx && levelUnlocked(p, nx);
  const tipNow = res.freed.length && (p.tipColl || 0) < 3; if (tipNow) { p.tipColl = (p.tipColl || 0) + 1; app.save(); } // Hinweis auf Begleiter und Hut nur die ersten Male
  const best = res.bestTime ? $t`<p>Deine Zeit: <b>${fmtTime(res.time)}</b>${res.newBest ? $t(' – neue Bestzeit!') : $t` · Bestzeit ${fmtTime(res.bestTime)}`}</p>` : res.score != null ? `<p>${res.newBest ? $t('Neuer Rekord!') : $t`Dein Rekord: <b>${res.bestScore}</b> Punkte`}</p>` : '';
  app.screen($t`<h2>${res.stars === 3 ? $t('Meisterhaft!') : res.stars === 2 ? $t('Stark gespielt!') : $t('Geschafft!')}</h2>${stars(res.stars, 'huge pop')}<p>${res.line}</p>${best}
    ${res.freed.length ? $t`<div class="freed"><p>Neu in deiner Sammlung:</p><div class="row tight">${res.freed.map(n => `<span class="crcard"><span data-cr="${n.key}"></span><b>${nameHtml(n)}</b></span>`).join('')}</div>${tipNow ? $t('<p class="muted tip">Auf der Karte unter <b>Sammlung</b> wählst du deinen <b>Begleiter</b> und einen <b>Hut</b> für deine Figur.</p>') : ''}</div>` : ''}
    <div class="row"><button class="btn" data-act="map">Karte</button><button class="btn" data-act="again">Nochmal</button>${canNext || (lastOfWorld && res.firstClear) ? $t('<button class="btn go" data-act="next">Weiter</button>') : ''}</div>`, {
    map: () => map(app), again: () => levelCard(app, level),
    next: () => { if (lastOfWorld && res.firstClear) return story(app, WORLD_OUTRO[level.world], () => map(app, nx && worldUnlocked(p, nx.world) ? nx.world : level.world)); levelCard(app, nx); } });
  app.audio.fanfare(res.stars);
}
export function pause(app) {
  app.paused = true;
  app.screen($t`<h2>Pause</h2><div class="col"><button class="btn go" data-act="go">Weiterspielen</button><button class="btn" data-act="snd">${app.audio.muted ? $t('Ton einschalten') : $t('Ton ausschalten')}</button><button class="btn" data-act="again">${app.scene.level && app.scene.level.type === 'train' ? $t('Runde neu starten') : $t('Level neu starten')}</button><button class="btn" data-act="map">Zur Karte</button><button class="tlink dark" data-act="problem">Etwas stimmt nicht? Problem melden</button></div>`, {
    go: () => { app.paused = false; app.closeScreen(); }, snd: () => { app.setMuted(!app.audio.muted); pause(app); }, again: () => { const l = app.scene.level; if (l) track('neustart/' + l.id); app.paused = false; app.runLevel(l); }, map: () => { const l = app.scene.level; if (l) { track('abbruch/' + l.id); track('abbruchzeit/' + l.id, Math.min(600, Math.round((performance.now() - (app.lvT0 || performance.now())) / 1000))); } app.paused = false; app.flush(); map(app); },
    problem: () => feedbackScreen(app, { mode: 'problem', back: () => pause(app) }) });
}

/** Eine Note im System. Der Ausschnitt wächst mit: Auch Noten mit vielen Hilfslinien (tiefe Gitarren-Saiten, großes C) sind ganz zu sehen. */
export function staffCanvas(n, clef) { const pos = staffPos(n, clef), ny = yOfPos(pos), up0 = pos < 4, top = Math.min(34, ny - (up0 ? 24 : 9)), bot = Math.max(124, ny + (up0 ? 9 : 24)), c = cv(70, bot - top), x = c.getContext('2d'); c.dataset.top = top; c.dataset.key = n.key; x.translate(0, -top); drawStaff(x, C.K, 2, 68); drawClef(x, clef, 3, C.K); drawLedgers(x, 39, 19, ledgerPositions(pos, clef), C.K); drawNote(x, 48, yOfPos(pos), { style: 'ink', up: pos < 4, alt: n.alt });
  c.className = 'pix staffpic'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', (EN ? `${describePos(pos)} in the ${clef === 'bass' ? 'bass' : 'treble'} clef` : `${describePos(pos)} im ${clef === 'bass' ? 'Bassschlüssel' : 'Violinschlüssel'}`)); return c; }
export function collection(app, sel) {
  const p = app.profile, stars = totalStars(p), worn = hatOf(p, stars), pets = ownedPets(p), nst = nest(p), bud = petName(p.buddy) && pets.includes(p.buddy) ? p.buddy : null; let detail = '';
  const petBtn = (id, hint) => { const own = pets.includes(id), on = bud === id; return `<button class="crcard pet ${on ? 'bud' : ''}" ${own ? '' : 'disabled'} data-act="pet" data-id="${id}" aria-pressed="${on}"><span data-pet="${id}" data-locked="${own ? 0 : 1}" data-size="62"></span><b>${own ? esc(petName(id)) : '?'}</b><small>${own ? (on ? $t('fliegt mit dir') : 'antippen: mitnehmen') : hint}</small></button>`; };
  if (sel) { const n = N(sel.key), st = p.notes[sel.key] || { box: 0, seen: 0, ok: 0 };
    detail = $t`<div class="crdetail"><span data-cr="${sel.key}" data-size="128"></span><div><h3>${nameHtml(n)}</h3><button class="btn sm ${p.buddy === sel.key ? '' : 'go'}" data-act="buddy" style="margin-bottom:8px">${p.buddy === sel.key ? $t('Begleiter ablegen') : $t('Als Begleiter mitnehmen')}</button><p class="muted" style="margin:0 0 8px;font-size:17px">Als Begleiter: <b>${BUDDY_STAGE[buddyStage(st)]}</b>.${buddyStage(st) < 2 ? $t(' Er wächst, wenn du diese Note sicherer spielst.') : ''}</p><div id="staffHere"></div><p>${describePos(staffPos(n, sel.clef))}</p>
      <p>Sicherheit <span class="bar"><i style="width:${st.box * 25}%"></i></span></p><p>${st.ok} von ${st.seen} Mal beim ersten Versuch</p><button class="btn sm" data-act="play">Anhören</button></div></div>`; }
  app.screen($t`<div class="maphead"><h2>Deine Sammlung</h2><button class="btn sm" data-act="back">Zurück</button></div><p class="muted" style="margin:0 0 8px">${bud ? $t`Dein Begleiter: <b>${bud === PEGASUS ? $t('der Pegasus') : esc(petName(bud))}</b>. Er fliegt dir im Spiel hinterher.` : p.buddy && p.creatures.includes(p.buddy) ? $t`Dein Begleiter: <b>${nameHtml(N(p.buddy))}</b>. Er fliegt dir im Spiel hinterher.` : $t('Tippe ein Notenwesen an und nimm es als Begleiter mit. Es fliegt dir dann im Spiel hinterher.')}</p><div class="collwrap"><div class="coll"><h3>Tiere</h3><div class="crgrid">${petBtn(PEGASUS, $t`wenn du „${esc(WORLDS[PEGASUS_WORLD].short)}“ geschafft hast`)}</div><h3>Aus Eiern geschlüpft <small class="muted">· Tagesaufgabe</small></h3><div class="crgrid">${EGGS.map((e, i) => petBtn(e.pet, nst && nst.tier === i ? $t`liegt im Nest: noch ${nst.left} ${nst.left === 1 ? $t('Tag') : $t('Tage')}` : $t`Ei Nr. ${i + 1}`)).join('')}</div><h3>Hüte für deine Figur <small class="muted">· du hast ${stars} Sterne</small></h3><div class="crgrid">${HATS.map((h, i) => { const open = stars >= h.stars; return `<button class="crcard hat ${worn === i ? 'bud' : ''}" ${open ? '' : 'disabled'} data-act="hat" data-i="${i}"><span data-hero="${p.hero}" data-hat="${open ? i : 0}" data-size="42"></span><b>${esc(h.name)}</b>${open ? '' : $t`<small>ab ${h.stars} Sternen</small>`}</button>`; }).join('')}</div>${WORLDS.map((w, wi) => !ALL_NOTES[wi].length ? $t`<h3>${esc(w.name)} <small class="muted">· wilde Tiere</small></h3><div class="crgrid">${WILD.map(([id], i) => petBtn(id, $t`Level ${i + 1} dieser Welt`)).join('')}</div>` : `<h3>${esc(w.name)}</h3><div class="crgrid">${ALL_NOTES[wi].map(k => { const has = p.creatures.includes(k);
      return `<button class="crcard ${sel && sel.key === k && sel.clef === w.clef ? 'sel' : ''} ${p.buddy === k ? 'bud' : ''}" ${has ? '' : 'disabled'} data-act="cr" data-k="${k}" data-clef="${w.clef}"><span data-cr="${k}" data-locked="${has ? 0 : 1}" data-size="56"></span><b>${has ? nameHtml(N(k)) : '?'}</b>${has && isMastered(p.notes[k]) ? '<i class="tick" title="sicher"></i>' : ''}</button>`; }).join('')}</div>`).join('')}</div>${detail}</div>`, {
    back: () => map(app), cr: e => collection(app, { key: e.dataset.k, clef: e.dataset.clef }), play: () => app.audio.playNote(midiOf(N(sel.key))), pet: e => { const id = e.dataset.id; p.buddy = p.buddy === id ? null : id; app.save(); app.refreshLook(); app.audio.sfx('ok'); collection(app, sel); }, hat: e => { p.hat = +e.dataset.i; app.save(); app.refreshLook(); app.audio.sfx('ok'); collection(app, sel); }, buddy: () => { p.buddy = p.buddy === sel.key ? null : sel.key; app.save(); app.refreshLook(); app.audio.sfx('ok'); collection(app, sel); } }, 'wide');
  if (sel) { const h = document.getElementById('staffHere'); if (h) h.appendChild(staffCanvas(N(sel.key), sel.clef)); }
}

export function pass(app) {
  const p = app.profile, today = new Date(), cells = []; let week = 0, total = 0;
  today.setHours(12, 0, 0, 0); for (let i = 27; i >= 0; i--) { const d = new Date(today); d.setDate(today.getDate() - i); const s = p.days[dayKey(d)] || 0; if (i < 7) week += s; cells.push(`<i class="${s >= 600 ? 'l3' : s >= 240 ? 'l2' : s >= DAY_MIN_S ? 'l1' : ''}" data-day="${dayKey(d)}" title="${d.getDate()}.${d.getMonth() + 1}.: ${Math.floor(s / 60)} min"></i>`); }
  Object.values(p.days).forEach(s => { total += s; });
  const known = Object.keys(p.notes).filter(k => safeN(k) && /\d|^[A-Ha-h]/.test(k)), sure = known.filter(k => isMastered(p.notes[k])), weak = known.filter(k => !isMastered(p.notes[k]) && p.notes[k].seen >= 2);
  const list = ks => ks.length ? ks.map(k => `<span class="tag">${nameHtml(N(k))}</span>`).join('') : $t('<span class="muted">noch keine</span>');
  const conf = topConfusions(p.conf).filter(c => safeN(c.target) && safeN(c.played));
  app.screen($t`<div class="maphead"><h2>Übungspass von ${esc(p.name)}</h2><button class="btn sm" data-act="back">Zurück</button></div>
    <div class="passgrid"><div class="card"><h3>Geübt</h3><p class="bigno" id="passStreak">${streak(p)}<small> ${streak(p) === 1 ? $t('Tag') : $t('Tage')} in Folge</small></p>${crownCount(p).any ? $t`<p id="passCrowns"><span class="nw">Meisterprüfungen: <b>${crownCount(p).gold} von ${crownCount(p).total}</b> Gold-Kronen</span></p>` : ''}${ENDLESS_TYPES.some(t => endlessBest(p, t)) ? $t`<p id="passEndless">Endlos-Rekorde: ${ENDLESS_TYPES.map(t => `<span class="nw">${{ jump: $t('Springen'), regen: $t('Notenregen'), bau: $t('Brückenbauer') }[t]} <b>${endlessBest(p, t) || '–'}</b></span>`).join(' · ')}</p>` : ''}${songs().some(s => songRec(p, s.id).step) ? $t`<p id="passSongs"><span class="nw">Liederbuch: <b>${songs().filter(s => songRec(p, s.id).step).length} von ${songs().length}</b> Liedern gespielt</span> <span class="nw">· <b>${songs().filter(s => songRec(p, s.id).tempo).length}</b> im Tempo</span></p>` : ''}<p id="passDays"><span class="nw">Übungstage insgesamt: <b>${practiceDays(p)}</b></span> <span class="nw">${practiced(p, dayKey()) ? $t('· heute schon geübt') : $t('· heute noch nicht')}</span></p><p id="passMin"><span class="nw">Letzte 7 Tage: <b>${Math.floor(week / 60)} min</b></span> <span class="nw">· Insgesamt: <b>${Math.floor(total / 60)} min</b></span></p><div class="cal" role="img" aria-label="Übungstage der letzten vier Wochen">${cells.join('')}</div><small class="muted">Die letzten 4 Wochen, heute unten rechts. Ein Tag zählt ab 1 Minute.</small></div>
    <div class="card"><div class="maphead"><h3>Fortschritt</h3>${app.state.profiles.length > 1 ? $t('<button class="btn sm" data-act="board">Bestenliste</button>') : ''}</div><p><b>${totalStars(p)}</b> Sterne · <b>${p.creatures.length}</b> von ${creatureTotal()} Notenwesen</p>${WORLDS.map((w, i) => $t`<p>${esc(w.short)}: ${doneCount(p, i)} von ${levelsOf(i).length} Leveln <span class="bar"><i style="width:${100 * doneCount(p, i) / levelsOf(i).length}%"></i></span></p>`).join('')}</div>
    <div class="card"><h3>Diese Noten sitzen sicher <small>(richtig und zügig)</small></h3><div class="tags">${list(sure)}</div><h3>Diese Noten noch üben</h3><div class="tags">${list(weak)}</div>${weakNotes(p).length >= WEAK_MIN ? $t('<p><button class="btn sm go" data-act="weak">Diese Noten trainieren</button></p>') : ''}</div>
    <div class="card"><h3>Häufige Verwechslungen</h3>${conf.length ? conf.map(c => $t`<p><b>${nameHtml(N(c.target))}</b> wird oft mit <b>${nameHtml(N(c.played))}</b> verwechselt <span class="muted">(${c.n}×)</span></p>`).join('') : $t('<p class="muted">Bisher keine auffälligen Verwechslungen.</p>')}</div>
    <div class="card span2"><div class="maphead"><h3>Training <small>(Tempo und Treffsicherheit)</small></h3><button class="btn sm" data-act="train">Training starten</button></div>${trainCard(p)}</div></div>`, { back: () => map(app), board: () => board(app), train: () => trainSetup(app, null, () => pass(app)), weak: () => trainSetup(app, { weak: true }, () => pass(app)) }, 'wide');
}
export function board(app) {
  const rows = app.state.profiles.map(p => ({ p, s: totalStars(p) })).sort((a, b) => b.s - a.s || b.p.regenBest - a.p.regenBest);
  app.screen($t`<div class="maphead"><h2>Bestenliste auf diesem Gerät</h2><button class="btn sm" data-act="back">Zurück</button></div>
    <table class="board"><thead><tr><th>Platz</th><th>Name</th><th>Sterne</th><th>Notenwesen</th><th>Notenregen-Rekord</th><th>Training (Noten pro Minute)</th><th>Endlos-Rekord</th><th>Tage in Folge</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.p.id === app.profile.id ? 'me' : ''}"><td>${i + 1}.</td><td>${esc(r.p.name)}</td><td>${r.s}</td><td>${r.p.creatures.length}</td><td>${r.p.regenBest || '–'}</td><td>${(r.p.train && Math.max((r.p.train['play-treble-time'] || {}).best || 0, (r.p.train['play-gall-time'] || {}).best || 0)) || '–'}</td><td>${endlessTop(r.p) || '–'}</td><td>${streak(r.p)}</td></tr>`).join('')}</tbody></table>
    <p class="muted">Die Liste zeigt alle Profile, die auf diesem Gerät spielen. Training: 60 Sekunden am Instrument (Klavier: Violinschlüssel, Gitarre: alle Saiten).</p>`, { back: () => pass(app) }, 'wide');
}
const day = t => longDate(t);
/** Einstellungen, Kauf-Fassung: Stand der Vollversion. „Abo kündigen“ steht hier nur bei einem laufenden, noch nicht gekündigten Abo;
 *  der gesetzliche Kündigungsbutton (§ 312k BGB) bleibt unabhängig davon in der Fußzeile und auf jeder Rechtsseite erreichbar. */
function planCard(app) {
  const p = app.profile, s = subState(p), plan = s && (s.plan === 'year' ? $t('Jahres-Abo') : $t('Monats-Abo')); let body;
  if (s && !s.cancel) body = $t`<p><b>${plan} aktiv.</b> Alle Welten und Spielarten sind offen.</p><p class="muted">${s.until ? $t`Verlängert sich automatisch am ${day(s.until)}, wenn du nicht vorher kündigst.` : $t('Verlängert sich automatisch, wenn du nicht kündigst.')}</p><a class="btn sm" href="${CONFIG.root}kuendigen/" target="_blank" rel="noopener">Abo kündigen</a>`;
  else if (s) body = $t`<p><b>${plan} gekündigt.</b> Du kannst die Vollversion bis zum ${day(s.until || app.accessUntil)} weiter nutzen.</p><p class="muted">Danach geht es mit den freien Leveln weiter. Dein Spielstand bleibt erhalten.</p>`;
  else if (app.licensed) body = $t`<p><b>Vollversion freigeschaltet</b>${isFinite(app.accessUntil) ? ` bis zum ${day(app.accessUntil)}` : ''}.</p>${p.acct && p.acct.sub === null || !p.acct ? `<p class="muted">${isFinite(app.accessUntil) ? $t('Das ist kein Abo: Der Zugang endet von selbst, du musst nichts kündigen.') : $t('Dauerhaft freigeschaltet, ohne Abo.')}</p>${isFinite(app.accessUntil) && CONFIG.payments ? $t('<button class="btn sm" data-act="buy">Abo ansehen</button>') : ''}` : ''}`;
  else body = $t`<p>Du spielst die kostenlose Probe: noch <b>${app.freeLeft} von ${CONFIG.freeCount}</b> freien Leveln.</p><p class="muted">Ein Abo ist nicht abgeschlossen.</p><button class="btn sm go" data-act="buy">Vollversion ansehen</button>`;
  return $t`<div class="card"><h3>Vollversion</h3>${body}</div>`;
}
/** Läuft das Spiel schon als installierte App (eigenes Fenster)? */
export const standalone = () => !!(navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
const isApple = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function settings(app, msg = '') {
  const p0 = app.profile; if (CONFIG.shop && CONFIG.payments && p0 && p0.acct && !(app._billAt > Date.now() - 60e3)) { app._billAt = Date.now(); const before = JSON.stringify(p0.acct.sub);
    refreshBilling(app, p0).then(() => { if (app.profile === p0 && p0.acct && JSON.stringify(p0.acct.sub) !== before && document.querySelector('#screen [data-act="cal"]')) settings(app, msg); }); } // Abo-Stand frisch holen, z. B. nach einer Kündigung in einem anderen Tab
  const p = app.profile, mic = { on: 'an', off: $t('noch nicht eingeschaltet'), denied: $t('nicht erlaubt'), unsupported: $t('hier nicht verfügbar') }[app.audio.micState];
  const tg = (act, on, label, hint) => `<button class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="${act}"><i></i><span><b>${label}</b><small>${hint}</small></span></button>`;
  app.screen($t`<div class="maphead"><h2>Einstellungen</h2><button class="btn sm" data-act="back">Zurück</button></div><div class="setgrid">
    <div class="card"><h3>Spielen</h3>${tg('mode', p.mode === 'profi', $t('Profi-Spielart'), $t('Stoppuhr, Serien und weniger Tipps'))}${tg('keys', p.keys, INSTR.pad, INSTR.padDesc)}${tg('mute', !app.audio.muted, $t('Ton'), $t('Alles an oder aus: Musik, Spielklänge, Erfolgsmelodie'))}${tg('music', p.music !== false, $t('Titelmusik'), $t('Läuft nur in den Menüs, nie im Level'))}${canSpeak() ? tg('read', !!p.read, $t('Texte automatisch vorlesen <span class="betatag">Beta</span>'), $t('Geschichte und Aufgaben werden vorgelesen')) : ''}<button class="btn sm" data-act="song">Titelmusik: ${(SONGS[app.state.song] || SONGS.tanz).name} (wechseln)</button> <button class="btn sm" data-act="goal">Tagesziel: ${p.goal || 5} Minuten (ändern)</button> <button class="btn sm" data-act="instr">Instrument: ${INSTR.name} (wechseln)</button></div>
    <div class="card"><h3>Mikrofon</h3><p>Mikrofon: <b>${mic}</b></p><p>Kammerton: <b>${Math.round(p.a4 * 10) / 10} Hz</b></p><button class="btn sm" data-act="cal">Mikrofon testen und ${INSTR.name} einstimmen</button> <button class="btn sm" data-act="lvl">Nur Pegel anpassen</button><p class="muted">Pegel: ${(app.state.micGain || 1) > 1.2 ? $t`${String(app.state.micGain).replace('.', ',')}-fach verstärkt` : 'normal'} (gilt für dieses Gerät)</p><h3>Einstieg</h3><button class="btn sm" data-act="place">Einstufung machen</button><p class="muted">Ein kurzer Test findet heraus, welche Level du überspringen kannst.</p></div>
    ${accountsOn() ? $t`<div class="card"><h3>Konto</h3>${p.acct ? $t`<p>Angemeldet als <b>${esc(p.acct.name)}</b>.</p><p class="muted">${p.acct.expired ? $t('Bitte neu anmelden.') : p.acct.err ? $t('Noch nicht gesichert – das Spiel versucht es später nochmal.') : $t`Online gesichert ${ago(p.acct.at)}.`}</p>` : $t('<p>Sichere deinen Spielstand online und spiele auf jedem Gerät weiter.</p>')}<button class="btn sm ${p.acct ? '' : 'go'}" data-act="acc">${p.acct ? $t('Konto verwalten') : $t('Konto anlegen oder anmelden')}</button></div>` : ''}
    ${CONFIG.apiUrl ? $t`<div class="card"><h3>Feedback und Wünsche</h3><p>Was gefällt dir, was fehlt dir? Deine Wünsche entscheiden mit, was als Nächstes gebaut wird.</p><button class="btn sm go" data-act="fb">Feedback geben</button> <button class="btn sm" data-act="fbprob">Problem melden</button></div>` : ''}
    <div class="card"><h3>Spielstand mitnehmen</h3><p>Dein Kurzcode zum Aufschreiben:</p><p class="shortcode" aria-label="Kurzcode">${exportShort(p, worldIds(), LEVEL_SET)}</p><p class="muted">Der Kurzcode merkt sich, wie weit du bist. Alles (Name, Sterne, Übungspass) steckt im QR-Code.</p><button class="btn sm" data-act="exp">QR-Code und Link</button> <button class="btn sm" data-act="imp">Code eingeben</button></div>
    ${standalone() ? '' : $t`<div class="card" id="instCard"><h3>Als App aufs Gerät</h3>${window.__install ? $t('<p>Lege die Notenbrücke wie eine App auf deinen Startbildschirm – mit eigenem Symbol und im Vollbild.</p><button class="btn sm go" data-act="inst">Jetzt installieren</button>') : `<p>${isApple() ? $t('<b>iPad und iPhone:</b> In Safari auf <b>Teilen</b> tippen (Kästchen mit Pfeil) und dann <b>„Zum Home-Bildschirm“</b> wählen.') : $t('<b>Android und Computer:</b> Im Browser-Menü <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b> wählen.')}</p>`}<p class="muted">Auf iPad und iPhone beginnt die App mit leerem Spielstand. Nimm deinen Stand vorher mit dem Kurzcode oder dem QR-Code mit.</p></div>`}
    <div class="card"><h3>Profil</h3>${tg('unlock', p.unlockAll, $t('Alle Level öffnen'), $t('Ohne feste Reihenfolge, zum gezielten Üben einzelner Noten'))}<button class="btn sm ${app._del ? 'danger' : ''}" data-act="del">${app._del ? $t('Wirklich löschen? Nochmal tippen') : $t('Dieses Profil löschen')}</button></div>
    ${CONFIG.shop ? planCard(app) : ''}</div><p class="row"><button class="btn sm" data-act="info">Info und Datenschutz</button> ${langLink(true)}</p>${CONFIG.shop && CONFIG.payments ? legalLinks() : ''}<p class="note" role="status">${msg}</p>`, {
    inst: async () => { const ev = window.__install; if (!ev) return settings(app); window.__install = null; try { ev.prompt(); await ev.userChoice; } catch (e) { /* abgebrochen */ } settings(app); },
    fb: () => feedbackScreen(app, { back: () => settings(app) }), fbprob: () => feedbackScreen(app, { mode: 'problem', back: () => settings(app) }),
    read: () => { p.read = !p.read; app.save(); settings(app); },
    back: () => { app._del = false; map(app); }, mode: () => { p.mode = p.mode === 'profi' ? 'abenteuer' : 'profi'; app.save(); settings(app); }, keys: () => { p.keys = !p.keys; app.save(); settings(app); },
    mute: () => { app.setMuted(!app.audio.muted); settings(app); },
    instr: () => { if (isGuitar()) delete p.instr; else p.instr = 'gitarre'; p.calibrated = false; p.lastWorld = 0; app.save(); app.applyProfile(); settings(app, $t`Instrument: ${INSTR.name}. Dein Fortschritt für jedes Instrument bleibt getrennt erhalten.`); },
    song: () => { const ks = Object.keys(SONGS); app.state.song = ks[(ks.indexOf(app.state.song || 'tanz') + 1) % ks.length]; app.save(); app.audio.stopMusic(); app.applyProfile(); setTimeout(() => app.audio.startMusic(), 320); settings(app); },
    music: () => { p.music = p.music === false; app.save(); app.applyProfile(); if (p.music) app.audio.startMusic(); settings(app); }, info: () => about(app, () => settings(app)), unlock: () => { p.unlockAll = !p.unlockAll; app.save(); settings(app); },
    lvl: async () => { app.audio.ensure(); const r = await app.audio.startMic(); if (r !== 'on') return settings(app, $t('Das Mikrofon ist nicht verfügbar.')); levelCheck(app, () => settings(app, $t('Gespeichert.'))); },
    cal: async () => { app.audio.ensure(); const r = await app.audio.startMic(); if (r !== 'on') return settings(app, r === 'denied' ? $t('Das Mikrofon wurde nicht erlaubt. Erlaube es in den Einstellungen deines Browsers.') : $t('Auf dieser Seite gibt es kein Mikrofon.')); calibrate(app, () => settings(app, $t('Gespeichert.'))); },
    exp: () => shareSave(app), acc: () => accountScreen(app),
    goal: () => { p.goal = { 5: 10, 10: 15, 15: 20, 20: 5 }[p.goal || 5]; app.save(); settings(app); }, buy: () => paywall(app, null),
    imp: () => importScreen(app, a => settings(a)), place: () => startPlacement(app, () => map(app)),
    del: () => { if (!app._del) { app._del = true; return settings(app); } app._del = false; app.state.profiles = app.state.profiles.filter(q => q.id !== p.id); app.state.current = null; app.save(); app.state.profiles.length ? profiles(app) : title(app); } }, 'wide');
}

function qrCanvas(text) {
  const qr = qrcode(0, 'L'); qr.addData(text); qr.make(); const n = qr.getModuleCount(), c = cv(n + 4, n + 4), x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, n + 4, n + 4); x.fillStyle = '#000000';
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) x.fillRect(q + 2, r + 2, 1, 1);
  c.className = 'pix qr'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', $t('QR-Code mit deinem Spielstand')); return c;
}
/** Einfacher Hinweis mit einer Schaltfläche. */
export function notice(app, head, text) {
  app.screen($t`<h2>${esc(head)}</h2><p class="lead">${esc(text)}</p><div class="row"><button class="btn go" data-act="ok">Weiter</button></div>`, { ok: () => (app.profile ? map(app) : title(app)) });
}
/** Installierte App auf der alten Adresse: nicht einfach wegspringen (der Spielstand der App würde dabei nicht sicher mitkommen), sondern erklären. */
export function movedNotice(app, url) {
  app.screen($t`<h2>Die Notenbrücke ist umgezogen</h2><p class="lead">Die neue Adresse ist <b>notenbruecke.de</b>. Diese App auf dem Home-Bildschirm läuft noch über die alte Adresse.</p>
    <p>So ziehst du um: Tippe auf „Spielstand mitnehmen“. Die Notenbrücke öffnet sich im Browser – mit deinem Spielstand. Lege sie dort neu auf den Home-Bildschirm und lösche danach diese alte App.</p>
    <p class="muted">Mit einem Konto ist dein Spielstand ohnehin auf jedem Gerät da.</p>
    <div class="row"><a class="btn go" href="${esc(url)}" target="_blank" rel="noopener" data-act="go">Spielstand mitnehmen</a><button class="btn" data-act="ok">Später</button></div>`,
    { go: () => {}, ok: () => (app.profile ? map(app) : title(app)) });
}
export function confirmImport(app, p) {
  const same = app.state.profiles.find(q => q.id === p.id);
  app.screen($t`<h2>Spielstand laden?</h2><p class="lead">Spielstand von <b>${esc(p.name)}</b>: ${totalStars(p)} Sterne, ${p.creatures.length} Notenwesen.</p>${same ? $t('<p class="note warn">Auf diesem Gerät gibt es dieses Profil schon. Es wird durch den geladenen Stand ersetzt.</p>') : ''}
    <div class="row"><button class="btn" data-act="no">Nicht laden</button><button class="btn go" data-act="ok">Laden</button></div>`, { no: () => title(app),
    ok: () => { const i = app.state.profiles.findIndex(q => q.id === p.id); if (i >= 0) app.state.profiles[i] = p; else app.state.profiles.push(p); app.state.current = p.id; app.save(); app.applyProfile(); map(app); } });
}
/** Die Geschichte zum Nachlesen: Vorgeschichte, dann je Welt die Kapitel bis zum aktuellen Stand (oder bis zu einem Level). */
export function storyBook(app, upto, back) {
  const p = app.profile; let html = $t`<h3>Wie alles begann</h3>${INTRO.map(t => `<p>${esc(t)}</p>`).join('')}`;
  WORLDS.forEach((w, wi) => { const ls = levelsOf(wi); let shown = ls.filter(l => p.levels[l.id]); if (upto) { if (upto.world === wi) shown = ls.slice(0, ls.indexOf(upto) + 1); else if (!ls.some(l => p.levels[l.id])) shown = []; }
    if (!shown.length && !(p.seenWorld || {})[wi]) return;
    html += `<h3>${esc(w.name)}</h3>${WORLD_INTRO[wi].map(t => `<p>${esc(t)}</p>`).join('')}${shown.map(l => `<p class="chapter"><b>${esc(l.title)}</b> ${esc(LEVEL_STORY[l.id] || '')}</p>`).join('')}`;
    if (ls.every(l => p.levels[l.id])) html += WORLD_OUTRO[wi].map(t => `<p><i>${esc(t)}</i></p>`).join(''); });
  app.screen($t`<div class="maphead"><h2>${upto ? $t('Was bisher geschah') : $t('Die Geschichte')}</h2><button class="btn sm" data-act="back">Zurück</button></div><div class="book">${html}</div>`, { back }, 'wide');
}
/** Wechsel zur anderen Sprache: Deutsch liegt unter /, Englisch unter /en/ (gleiche Spielstände). Die Wahl merkt sich das Gerät (main.js, data-lang). */
export function langLink(btn = false) {
  const href = EN ? CONFIG.root : CONFIG.root + 'en/', label = EN ? '🌐 Deutsch' : '🌐 English';
  return `<a class="${btn ? 'btn sm' : 'tlink tlang'}" href="${href || './'}" data-lang="${EN ? 'de' : 'en'}" lang="${EN ? 'de' : 'en'}" hreflang="${EN ? 'de' : 'en'}">${label}</a>`;
}
/** Links zu den Pflichtseiten (liegen neben dem Spiel). „Verträge hier kündigen“ ist der Kündigungsbutton nach § 312k BGB: ohne Anmeldung erreichbar. */
export function legalLinks() {
  const R = CONFIG.root, a = (p, t) => `<a href="${R}${p}/" target="_blank" rel="noopener">${t}</a>`;
  if (EN) return `<p class="muted legal">${a('en/imprint', 'Legal notice')} · ${a('en/privacy', 'Privacy')} · ${a('en/withdrawal', 'Withdrawal')} · ${a('en/terms', 'Terms')} · ${a('en/cancel', 'Cancel contracts here')}</p>`;
  return `<p class="muted legal">${a('impressum', 'Impressum')} · ${a('datenschutz', 'Datenschutz')} · ${a('widerruf', 'Widerruf')} · ${a('agb', 'AGB')} · ${a('kuendigen', 'Verträge hier kündigen')}</p>`;
}
/** Kauf-Variante: Hinweis auf die Vollversion (nur Abo, monatlich oder jährlich). Zugang auch per Gutschein-Code oder Schlüssel. Die Kauf-Adressen kommen aus der Konfiguration. */
export function paywall(app, level, msg = '', what = '', autoPlan = null) {
  track('kaufseite'); if (what) track('kaufseite/wegen/' + what.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/[äöüß]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }[c]))); once(app.profile, '7-kaufseite-gesehen');
  const p = app.profile, a = p && p.acct, open = CONFIG.payments, again = () => paywall(app, level, '', what), n = LEVELS.length;
  const buy = (label, act) => open ? `<button class="btn go" data-act="${act}">${label}</button>` : `<button class="btn" disabled>${label}</button>`;
  const pay = async plan => { const err = t => { document.getElementById('kerr').textContent = t; }; once(p, '8-kaufknopf-gedrueckt'); track('kaufknopf/' + (a ? 'mit-konto' : 'ohne-konto')); app.save();
    if (!(p && p.acct)) return accountScreen(app, again, () => paywall(app, level, '', what, plan), $t('Für das Abo brauchst du ein Konto. Danach geht es direkt weiter zur Bezahlung.'));
    err($t('Einen Moment …')); const r = await checkout(app, app.profile, plan); if (!r.ok || !r.url) return err(r.error || $t('Das hat nicht geklappt.')); track('kaufklick-' + (plan === 'year' ? 'jahr' : 'monat')); once(app.profile, '8b-zur-bezahlseite'); app.save(); flushStats(); location.href = r.url; };
  app.screen($t`<div class="maphead"><div><small class="kicker">Für Eltern</small><h2>Weiterspielen mit der Vollversion</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    <p class="lead pwl">${app.licensed && isFinite(app.accessUntil) ? $t`Deine Vollversion ist bis zum ${day(app.accessUntil)} freigeschaltet. Mit einem Abo geht es danach ohne Unterbrechung weiter.` : what ? $t`<b>${esc(what)}</b> gehört zur Vollversion.` : (app.freeLeft ? $t`Zum Ausprobieren sind die ersten ${CONFIG.freeCount} Level der ersten Welt frei.` : $t`Die ${CONFIG.freeCount} Probe-Level sind geschafft – super!`)} Mit der Vollversion geht es weiter: alle Welten mit ${n} Leveln, Bassschlüssel und Vorzeichen, Gitarre, Tagesaufgabe mit Eiern, Endlos-Modus, Lieder${CONFIG.beta ? $t(', eigene Stücke') : ''} und freies Training.</p>
    ${a ? '' : $t`<div class="pwstep"><span><b>1.</b> Konto anlegen (kostenlos) – <b>2.</b> Abo wählen</span><button class="btn sm go" data-act="acct">Konto anlegen</button></div>`}
    <div class="offers"><div class="card"><h3>Monat</h3><p class="bigno">${showPrice(CONFIG.priceMonth).replace(' ', '&nbsp;')}</p><p class="small">pro Monat, monatlich kündbar</p>${buy($t('Abo starten'), 'month')}</div>
    <div class="card best"><h3>Jahr</h3><p class="bigno">${showPrice(CONFIG.priceYear).replace(' ', '&nbsp;')}</p><p class="small">pro Jahr – nur ${(parseFloat(CONFIG.priceYear.replace(',', '.')) / 12).toFixed(2).replace('.', EN ? '.' : ',')}&nbsp;€ im Monat</p>${buy($t('Abo starten'), 'year')}</div></div>
    <p class="muted small">${open ? $t`${esc(CONFIG.vatNote)}. Das Abo verlängert sich automatisch um einen Monat bzw. ein Jahr, bis du kündigst – jederzeit online, auch ohne Anmeldung. Mit der Bestellung stimmst du den AGB zu. ` : $t`Der Kauf ist noch nicht freigeschaltet. `}${a ? $t`Angemeldet als <b>${esc(a.name)}</b>.` : $t('Zum Abo gehört ein Konto, damit es auf jedem Gerät gilt.')}</p>
    <div class="coderow"><button class="tlink dark" data-act="code" aria-expanded="false">Ich habe einen Code</button><span id="codeBox" hidden><input id="keyIn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="z. B. K7QM-4XPD" aria-label="Gutschein-Code"><button class="btn sm go" data-act="key">Einlösen</button></span></div>
    <p class="err" id="kerr" role="alert">${esc(msg)}</p>
    <div class="row stick pwfoot">${open ? legalLinks() : ''}</div>`, {
    back: () => map(app), month: () => pay('month'), year: () => pay('year'), acct: () => { track('kaufseite/konto-knopf'); accountScreen(app, again, again, $t('Zum Weiterspielen brauchst du ein Konto. Danach wählst du das Abo.')); },
    code: e => { const b = document.getElementById('codeBox'); b.hidden = !b.hidden; e.setAttribute('aria-expanded', String(!b.hidden)); if (!b.hidden) document.getElementById('keyIn').focus(); },
    key: async () => { const err = t => { document.getElementById('kerr').textContent = t; }, v = document.getElementById('keyIn').value.trim(); if (!v) return err($t('Bitte gib deinen Code ein.'));
      try {
        if (!(p && p.acct)) return accountScreen(app, again, () => paywall(app, level, '', what), $t('Ein Code gehört zu einem Konto. Lege es an oder melde dich an – danach gibst du den Code nochmal ein.'));
        if (/NBK/i.test(v)) { await app.activate(v); return notice(app, $t('Vollversion freigeschaltet'), $t('Alle Welten sind jetzt offen. Viel Spaß!')); }   // älterer Schlüssel (prüfbar ohne Server) – auch nur mit Konto
        const r = await redeem(app, p, v); if (!r.ok) return err(r.error || $t('Das hat nicht geklappt.')); track('freigeschaltet-code'); once(p, 'code-eingeloest');
        notice(app, $t('Vollversion freigeschaltet'), $t`Dein Zugang gilt bis zum ${EN ? longDate(r.until) : new Date(r.until).toLocaleDateString('de-DE')}. Viel Spaß!`);
      } catch (e) { err(e.message); } } }, 'wide');
  if (autoPlan && p && p.acct) pay(autoPlan);
}

/** Ganzen Spielstand mitnehmen: QR-Code zum Scannen mit der Kamera des anderen Geräts, oder Link zum Verschicken. */
export async function shareSave(app) {
  const p = app.profile, link = location.origin + location.pathname + '#s=' + await exportPayload(p);
  app.screen($t`<div class="maphead"><h2>Spielstand mitnehmen</h2><button class="btn sm" data-act="back">Zurück</button></div><div class="qrrow"><div id="qrHere"></div><div><p class="lead">Richte die Kamera des anderen Geräts auf den QR-Code und tippe auf den Link, der erscheint.</p>
    <p>Darin steckt alles: Name, Sterne, Notenwesen und der Übungspass von <b>${esc(p.name)}</b>.</p><p class="muted">Oder den Link verschicken:</p><textarea id="codeOut" rows="4" readonly aria-label="Spielstand-Link">${link}</textarea><button class="btn sm" data-act="copy">Link kopieren</button><p class="note" id="copyMsg" role="status"></p></div></div>`, {
    back: () => settings(app), copy: async () => { const ta = document.getElementById('codeOut'); ta.select(); let msg = $t('Kopiert.'); try { await navigator.clipboard.writeText(link); } catch (e) { msg = $t('Bitte den markierten Link von Hand kopieren.'); } document.getElementById('copyMsg').textContent = msg; } }, 'wide');
  document.getElementById('qrHere').appendChild(qrCanvas(link));
}

export const VERSION = '2.39 · 20.12.2026';
/** Die Beschreibung für Suchmaschinen steht fest in der Seite (#ueber), damit sie ohne Spiel lesbar ist; im Spiel erscheint sie oben unter „Info und Datenschutz“. */
function ueber() { const a = typeof document !== 'undefined' && document.getElementById('ueber'); return a ? `<div class="ueber">${a.innerHTML.replace(/<(\/?)h1>/g, '<$1h3>').replace(/<(\/?)h2>/g, '<$1h3>')}</div>` : ''; }
/** Info, Datenschutz und Quellen. */
export function about(app, back) {
  app.screen($t`<div class="maphead"><h2>Info und Datenschutz</h2><button class="btn sm" data-act="back">Zurück</button></div><div class="book">
    ${ueber()}<h3>Entwicklung und Version</h3><p>Ein Lernspiel zum Notenlesen am Klavier und auf der Gitarre, entwickelt von ${esc(ANB.name)} mit musikpädagogischem Fachwissen. Version ${VERSION}${CONFIG.beta ? $t(' · Beta-Fassung mit Funktionen zum Ausprobieren') : CONFIG.shop ? '' : $t(' · Test-Fassung')}.</p>
    <h3>Datenschutz in Kürze</h3><p><b>Mikrofon:</b> Das Spiel wertet den Ton direkt auf diesem Gerät aus, um die gespielte Note zu erkennen. Es wird nichts aufgenommen, gespeichert oder übertragen.</p>
    <p><b>Spielstände ohne Konto:</b> Name, Fortschritt und Übungszeiten liegen nur im Browser dieses Geräts. Sie verlassen das Gerät nur, wenn du selbst einen Code, QR-Code oder Link weitergibst.</p>
    ${CONFIG.beta ? $t('<p><b>Eigene Stücke:</b> Eine Noten-Datei, die du lädst, wird nur auf diesem Gerät gelesen und nirgendwohin geschickt. Die Noten des Stücks gehören danach zu deinem Spielstand. In einem Link zum Teilen stecken nur die Noten und der Name des Stücks.</p>') : ''}
    ${CONFIG.apiUrl ? $t`<p><b>Mit Konto (freiwillig):</b> Gespeichert werden Benutzername, Passwort (nur als nicht umkehrbarer Hash, also für niemanden lesbar), auf Wunsch eine E-Mail-Adresse sowie der Spielstand (Fortschritt, Übungszeiten, Einstellungen). Die Daten liegen in einer Datenbank beim Dienst Cloudflare und sind nur für den Anbieter der Notenbrücke einsehbar. Sie werden nicht weitergegeben. Auf Wunsch löschen wir das Konto jederzeit${ANB.email ? $t` – kurze E-Mail an ${esc(ANB.email)} genügt` : ''}. Es werden keine Cookies verwendet.</p>${CONFIG.shop && CONFIG.payments ? $t('<p><b>Abo (freiwillig):</b> Bezahlt wird über Stripe. Deine Zahlungsdaten gibst du nur dort ein, wir sehen sie nicht. Wir erfahren den Stand des Abos und die E-Mail-Adresse, die du beim Bezahlen angibst. An diese Adresse schicken wir zum Beispiel die Bestätigung einer Kündigung.</p>') : ''}
    <p><b>Zählung:</b> Anonym wird gezählt, was wie oft und wie lange gespielt wird, wo es hakt (zum Beispiel oft falsche Noten oder Probleme mit dem Mikrofon) und mit welchem Gerätetyp und Browser – ohne Namen, ohne Cookies, ohne Geräte-Kennung. Auf dem Server landen nur Tagessummen. Stürzt das Spiel ab, wird die technische Fehlermeldung mit Version und Gerätetyp gemeldet.</p><p><b>Feedback (freiwillig):</b> Sterne, Wünsche und dein Text kommen ohne Name und Konto an, zusammen mit Version, Gerätetyp, Instrument und grob, wie weit du im Spiel bist.</p>` : $t('<p><b>Zählung:</b> Derzeit wird nichts gezählt und nichts an Dritte gesendet.</p>')}
    <p><b>Bereitstellung:</b> Die Seite wird über GitHub Pages ausgeliefert. Dabei verarbeitet GitHub technisch notwendige Verbindungsdaten wie die IP-Adresse.</p>
    <h3>Verantwortlich</h3><p>${esc(ANB.name)}${ANB.email ? ` · ${esc(ANB.email)}` : ''}</p>${legalLinks()}
    <h3>Quellen</h3><p>Schriften: Atkinson Hyperlegible und Press Start 2P (SIL Open Font License). Notenschlüssel aus Noto Music (SIL Open Font License). QR-Code: qrcode-generator (MIT-Lizenz).${CONFIG.beta ? $t(' Vorlesestimme: mit dem Sprachmodell Kartoffel-Orpheus von Sebastian Bodza erzeugt – Built with Llama (Llama 3.2 Community License); Klang-Decoder SNAC (MIT-Lizenz).') : ''} Musik und Grafik entstanden eigens für dieses Spiel. Die Melodien in den Leveln sind überlieferte Lieder sowie Werke von Beethoven.</p></div>`, { back }, 'wide');
}
