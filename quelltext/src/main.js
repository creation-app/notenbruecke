import { $t, EN, longDate } from './lang.js';
// Einstieg: Spielschleife, Szenenwechsel, Speicher, HUD.
import { petName, owns } from './pets.js';
import * as LV from './levels.js';
import * as DU from './dailyui.js';
import * as PU from './pieceui.js';
import { pieceById, decodePiece } from './piece.js';
import * as PC from './piece.js';
import * as EU from './endlessui.js';
import * as SU from './songui.js';
import { SongScene } from './song.js';
import { recordSong, songRec } from './songs.js';
import { recordEndless } from './endless.js';
import * as MU from './music.js';
import { load, persist, addPractice, dayKey, importPayload } from './save.js';
import { CONFIG } from './config.js';
import { verifyKey, isActive } from './license.js';
import { track, flushStats, once, activeToday, deviceInfo, setContext, reportProblem } from './stats.js';
import { speak, stopSpeak, canSpeak, speaking, hasClip } from './speak.js';
import * as UZ from './umzug.js';
import * as ACC from './account.js';
import { setInstr, INSTR, isGuitar } from './instrument.js';
import { N as NN, staffPos as SP } from './music.js';
import { GameAudio , GAIN_TARGET } from './audio.js';
import { Panel } from './panel.js';
import * as G from './gfx.js';
import { starsFor, LEVELS, totalStars, masterCrown, ALL_LEVELS } from './levels.js';
const STORY_IDS = new Set(ALL_LEVELS.map(l => l.id)), isStory = l => STORY_IDS.has(l.id) && !l.master && !l.endless && !l.daily;
import { JumpScene } from './jump.js';
import { RegenScene } from './regen.js';
import { BauScene } from './bau.js';
import { TrainScene } from './train.js';
import * as T from './training.js';
import * as TU from './trainui.js';
import * as S from './screens.js';
import { N } from './music.js';

class Backdrop {
  constructor(app, theme) { this.app = app; this.theme = theme; this.bg = app.background(theme); this.t = 0; }
  update(dt) { this.t += dt; }
  draw(ctx) { G.drawBackground(ctx, this.bg, this.t * 7, this.t); const H = this.app.heroFrames; if (!H) return;
    const cyc = this.t % 24, walking = cyc < 9 || (cyc >= 12 && cyc < 21), back = cyc >= 12, far = Math.max(60, Math.min(228, G.VIEW_W - 92)), v = (far - 30) / 9, x = cyc < 9 ? 30 + cyc * v : cyc < 12 ? far : cyc < 21 ? far - (cyc - 12) * v : 30;
    const f = walking ? (Math.floor(this.t * 7) % 2 ? H.run1 : H.run0) : cyc < 12 ? (Math.floor(this.t * 4) % 2 ? H.wave0 : H.wave1) : (Math.floor(this.t * 1.6) % 2 ? H.idle1 : H.idle0);
    this.app.drawBuddy(ctx, this, back && walking ? x + 30 : x - 12, 108, this.t, walking ? 0 : Math.abs(Math.sin(this.t * 4)) * 3);
    if (back && walking) { ctx.save(); ctx.translate(G.q(x) + 18, 113); ctx.scale(-1, 1); ctx.drawImage(f, 0, 0); ctx.restore(); } else ctx.drawImage(f, G.q(x), 113); }
}
/** Nach so langer Pause ohne Ton oder Tipp zählt die Zeit nicht mehr als Üben. */
const IDLE_MS = 60000;
class App {
  constructor() {
    const $ = id => document.getElementById(id); this.$ = $;
    this.world = $('world'); this.ctx = this.world.getContext('2d'); this.ctx.setTransform(4, 0, 0, 4, 0, 0); this.ctx.imageSmoothingEnabled = false; this.tx = $('text').getContext('2d');
    this.store = (() => { try { const s = window.localStorage; s.getItem('x'); return s; } catch (e) { return null; } })();
    this.state = load(this.store); this.audio = new GameAudio(); this.panel = new Panel($('panel'), this); this.bgCache = {}; this.sec = 0; this.playTotal = 0; this.license = null; this.keysSession = false; this.paused = false;
    this.hud = { show: (t) => { $('hud').hidden = false; $('panel').hidden = false; $('sndBtn').hidden = true; $('hudTitle').textContent = t; this.hudCr(); }, hide: () => { $('hud').hidden = true; $('panel').hidden = true; $('sndBtn').hidden = false; },
      extra: h => { $('hudExtra').innerHTML = h; $('hudExtra').hidden = !h; },
      progress: (i, n) => { const e = $('hudProg'); e.hidden = !n; if (n) { e.innerHTML = n <= 16 ? Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'on' : ''}"></i>`).join('') : `${i} / ${n}`; e.setAttribute('aria-label', $t`${i} von ${n}`); } } };
    const SPK = on => `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 10 10" shape-rendering="crispEdges"><g fill="#26364B"><rect x="1" y="4" width="2" height="2"/><rect x="3" y="3" width="1" height="4"/><rect x="4" y="2" width="1" height="6"/>${on ? '<rect x="6" y="3" width="1" height="1"/><rect x="7" y="4" width="1" height="2"/><rect x="6" y="6" width="1" height="1"/><rect x="8" y="2" width="1" height="1"/><rect x="9" y="3" width="1" height="4"/><rect x="8" y="7" width="1" height="1"/>' : '<rect x="6" y="3" width="1" height="1"/><rect x="7" y="4" width="1" height="1"/><rect x="8" y="5" width="1" height="1"/><rect x="9" y="6" width="1" height="1"/><rect x="9" y="3" width="1" height="1"/><rect x="8" y="4" width="1" height="1"/><rect x="7" y="5" width="1" height="1"/><rect x="6" y="6" width="1" height="1"/>'}</g></svg>`;
    this.paintSound = () => { for (const id of ['sndHud', 'sndBtn']) { const b = $(id), m = this.audio.muted; b.innerHTML = SPK(!m); b.classList.toggle('off', m); b.setAttribute('aria-label', m ? $t('Ton einschalten') : $t('Ton ausschalten')); b.setAttribute('aria-pressed', String(m)); } };
    for (const id of ['sndHud', 'sndBtn']) $(id).addEventListener('click', () => this.setMuted(!this.audio.muted));
    // Gerät zugeklappt, Tab gewechselt oder App verlassen: sofort alles stumm schalten
    const quiet = () => { this.audio.stopMusic(); try { if (this.audio.bus) this.audio.bus.gain.value = 0; if (this.audio.ctx && this.audio.ctx.state === 'running') this.audio.ctx.suspend(); } catch (e) { /* egal */ } };
    window.addEventListener('pagehide', quiet); window.addEventListener('freeze', quiet); this.quiet = quiet;
    $('panel').addEventListener('click', e => { if (e.target.closest('#lvlBtn') && this.scene && this.scene.isLevel && !this.paused) { this.paused = true; S.levelCheck(this, () => { this.paused = false; this.closeScreen(); }); } });
    // Sprachwechsel (Link mit data-lang): Wahl fürs Gerät merken, damit notenbruecke.de künftig gleich in dieser Sprache öffnet.
    document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[data-lang]'); if (a) { try { localStorage.setItem('nb-lang', a.dataset.lang); } catch (x) { /* ohne Speicher */ } track('sprache/wechsel-' + a.dataset.lang); } }, true);
    $('pauseBtn').addEventListener('click', () => { if (this.scene && this.scene.isLevel) S.pause(this); });
    const pt = e => { if (!this.scene || !this.scene.pointer || this.paused) return; const r = this.world.getBoundingClientRect(); const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height; this.scene.pointer(u * G.VIEW_W, (v * this.H - this.top) / 4); };
    $('stage').addEventListener('pointerdown', e => { if (e.target.closest('#panel,#screen,#hud')) return; pt(e); }); $('stage').addEventListener('pointermove', e => { if (e.buttons && !e.target.closest('#panel,#screen,#hud')) pt(e); });
    for (const t of ['pointerdown', 'keydown']) document.addEventListener(t, () => { this.lastAct = performance.now(); }, true);
    document.addEventListener('keydown', e => { const sc = this.scene; if (!sc || !sc.isLevel || this.paused || !$('screen').hidden) return;
      if (e.key === 'Escape') S.pause(this); else if (sc.move && e.key === 'ArrowUp') { sc.move(1); e.preventDefault(); } else if (sc.move && e.key === 'ArrowDown') { sc.move(-1); e.preventDefault(); } else if (sc.place && e.key === 'Enter') sc.place(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.quiet(); if (this.sec >= 1) this.flush(); flushStats(); const p = this.profile; if (p && p.acct && p.acct.dirty) ACC.sync(this, p, true); } else { this.audio.ensure(); if (this.scene && this.scene.isLevel) this.audio.keepAwake(true); else if (this.musicReady && this.scene instanceof Backdrop && !this.calib) this.audio.startMusic(); }
      if (document.hidden && this.scene && this.scene.isLevel && !this.paused && $('screen').hidden) S.pause(this); });
    const where = () => (this.scene && this.scene.level ? this.scene.level.type + '/' + this.scene.level.id : $('screen').hidden ? 'szene' : 'menue');
    // Fehlerort mitschicken: Zeile/Spalte und die obersten Stack-Zeilen (Adressen gekürzt), damit eine Meldung zu finden ist.
    const trace = err => { const st = err && err.stack ? String(err.stack) : ''; return st ? ' | ' + st.split('\n').map(l => l.trim().replace(/https?:\/\/[^\s)]*?\/(?=[^/\s)]*:\d)/g, '')).filter(Boolean).slice(0, 3).join(' < ') : ''; };
    window.addEventListener('error', e => { const msg = (e && e.message) || 'Fehler';
      // „Script error.“ ohne Datei und Zeile kommt nicht aus unserem Code (der steht im Seitenquelltext), sondern aus fremden Skripten,
      // die der Browser einschleust (Safari-Erweiterungen, Inhaltsblocker, Übersetzen, Passwort-Ausfüllen …). Nur zählen, nicht als Absturz melden, keinen Hinweis zeigen.
      if (/^script error\.?$/i.test(msg.trim()) && !(e && (e.filename || e.lineno))) { track('fremdfehler'); return; }
      reportProblem('absturz', msg + (e && e.lineno ? ' @' + e.lineno + ':' + (e.colno || 0) : '') + trace(e && e.error), where(), S.VERSION.split(' ')[0]);
      if (!this._err) { this._err = true; this.toast($t('Etwas ist schiefgegangen. Bitte lade die Seite neu – dein Spielstand bleibt erhalten.')); } });
    window.addEventListener('unhandledrejection', e => { const r = e && e.reason; reportProblem('versprechen', ((r && (r.message || String(r))) || 'abgelehnt') + trace(r), where(), S.VERSION.split(' ')[0]); });
    // Hochkant (z. B. Handy mit Drehsperre): Das Spiel wird um 90° gedreht und füllt den Bildschirm, statt den Weg zu versperren.
    // Bühne passt sich dem Seitenverhältnis an: breite Bildschirme bekommen mehr Welt, hohe (iPad) ein höheres Bedienfeld – der Bildschirm ist immer ganz gefüllt.
    // Bühne passt sich dem Bildschirm an. Quer: breite Bildschirme bekommen mehr Welt, hohe (iPad) ein höheres Bedienfeld.
    // Hochkant: oben ein Streifen für die Anzeigen, darunter die Welt, darunter ein großes Bedienfeld – nichts wird gedreht.
    const fit = () => { const w = window.innerWidth, h = window.innerHeight, port = w < h, st = $('stage'); let W, H, top = 0;
      if (port) { const a = h / w; W = Math.round(Math.min(960, Math.max(720, 1170 / a)) / 4) * 4; top = W >= 860 ? 84 : 152; H = Math.max(top + 840, Math.min(1720, Math.round(W * a))); }
      else { const a = w / h; W = a >= 1.6 ? Math.round(Math.min(1920, Math.max(1280, 800 * a)) / 4) * 4 : 1280; H = a >= 1.6 ? 800 : Math.min(1000, Math.round(1280 / a)); }
      if (W !== this.W || H !== this.H || top !== this.top) this.resizeStage(W, H, top, port);
      const s = Math.min(w / W, h / H); this.rot = false; this.port = port; st.classList.toggle('phone', s < 0.62); st.style.transform = `translate(-50%,-50%) scale(${s})`; };
    window.addEventListener('orientationchange', () => setTimeout(fit, 250)); window.addEventListener('resize', fit); fit();
    this.applyProfile(); this.hud.hide(); S.title(this); this.last = performance.now(); this.version = S.VERSION; requestAnimationFrame(t => this.loop(t)); track('start'); { const d = deviceInfo(); track('technik/geraet/' + d.dev); track('technik/browser/' + d.browser); track('technik/installiert/' + (d.inst ? 'ja' : 'nein')); track('technik/version/' + S.VERSION.split(' ')[0]); track('technik/hochkant/' + (window.innerWidth < window.innerHeight ? 'ja' : 'nein')); } track('geraet/' + (/iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'tablet' : /Mobi|Android|iPhone/.test(navigator.userAgent) ? (Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'handy') : 'computer')); if (this.profile) ACC.pull(this, this.profile); this.ready = this.boot();
  }
  /** Gespeicherten Schlüssel prüfen und Adress-Anhänge auswerten: #k=Schlüssel schaltet frei, #s=Spielstand lädt einen Spielstand. */
  async boot() {
    if (this.state.licenseKey) { try { this.license = await verifyKey(this.state.licenseKey); } catch (e) { this.license = null; } }
    // Alte Adresse: sobald notenbruecke.de erreichbar ist, mit Spielstand dorthin umziehen (nicht mitten in einem Level).
    if (UZ.isOld()) UZ.moveIfReady(() => { this.save(); flushStats(); try { return this.store ? this.store.getItem('notenbruecke.v1') : JSON.stringify(this.state); } catch (e) { return null; } }, () => !(this.scene && this.scene.isLevel), url => {
      if (!S.standalone()) { track('umzug/weitergeleitet'); flushStats(); location.replace(url); return; }
      const d = new Date().toISOString().slice(0, 10); if (this.state.umzugHint === d) return; this.state.umzugHint = d; this.save(); track('umzug/app-hinweis'); S.movedNotice(this, url); });
    const h = decodeURIComponent(location.hash || ''); const clear = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* egal */ } };
    if (h.startsWith('#k=')) { clear(); try { await this.activate(h.slice(3)); S.notice(this, $t('Vollversion freigeschaltet'), this.license.until ? $t`Dein Abo läuft bis zum ${EN ? longDate(this.license.until) : this.license.until.toLocaleDateString('de-DE')}. Viel Spaß!` : $t('Alle Welten sind jetzt offen. Viel Spaß!')); } catch (e) { S.notice(this, $t('Das hat nicht geklappt'), e.message); } }
    else if (h === '#bezahlt') { clear(); once(this.profile, '9-abo-bezahlt'); S.notice(this, $t('Danke!'), $t('Dein Abo wird gerade freigeschaltet. Das dauert meist nur wenige Sekunden.')); (async () => { const done = () => this.licensed && (!CONFIG.payments || ACC.subState(this.profile)); for (let i = 0; i < 8 && !done(); i++) { await new Promise(r => setTimeout(r, 2500)); await ACC.refreshAccess(this, this.profile); } if (done()) this.toast($t('Abo aktiv – alle Welten sind offen. Viel Spaß!')); else if (this.licensed) this.toast($t('Vollversion freigeschaltet. Viel Spaß!')); })(); }
    else if (h.startsWith('#p=') && !CONFIG.beta) { track('stueck/zur-beta'); flushStats(); location.replace(CONFIG.root + 'beta/' + location.hash); } // geteilte Stücke gibt es vorerst nur in der Beta-Fassung
    else if (h.startsWith('#p=')) { clear(); try { this.pendingPiece = decodePiece(h.slice(3)); PU.pendingNotice(this); } catch (e) { S.notice(this, $t('Das hat nicht geklappt'), e.message); } }
    else if (h.startsWith('#umzug=')) { clear(); try { const moved = await UZ.unpack(h.slice(7)); this.state = UZ.mergeMoved(this.state, moved); this.save(); this.applyProfile(); S.title(this); if (this.profile) ACC.pull(this, this.profile); track('umzug/angekommen'); const n = moved.profiles.length; if (n) S.notice(this, $t('Willkommen auf notenbruecke.de!'), $t`Die Notenbrücke hat eine neue Adresse. ${n === 1 ? $t('Dein Spielstand ist') : $t`Deine ${n} Spielstände sind`} mit umgezogen – es geht genau da weiter, wo du warst.`); } catch (e) { track('umzug/fehler'); S.notice(this, $t('Umzug hat nicht geklappt'), $t('Dein Spielstand konnte nicht übernommen werden. Öffne bitte nochmal die alte Adresse – oder melde dich mit deinem Konto an.')); } }
    else if (h.startsWith('#s=')) { clear(); try { const p = await importPayload(h.slice(3)); S.confirmImport(this, p); } catch (e) { S.notice(this, $t('Das hat nicht geklappt'), e.message); } }
  }
  async activate(key) { const lic = await verifyKey(key); if (!isActive(lic)) throw new Error($t('Dieser Schlüssel ist abgelaufen.')); this.license = lic; this.state.licenseKey = String(key).replace(/\s+/g, ''); this.save(); track('freigeschaltet-' + lic.type); return lic; }
  /** Zugang bis (ms): das spätere Ende aus Schlüssel und Konto-Zugang (Code, Lehrer-Freischaltung, Abo). 0 = keiner. */
  get accessUntil() { const p = this.profile, k = this.license ? (this.license.until ? this.license.until.getTime() + 864e5 : Infinity) : 0; return Math.max(k, (p && p.acct && p.acct.token && !p.acct.expired && p.acct.until) || 0); } // Konto-Freischaltung nur mit gültiger Anmeldung; der Server bestätigt sie beim Start
  get licensed() { return this.accessUntil > Date.now(); }
  /** Kauf-Fassung ohne Vollversion: Frei sind genau die ersten fünf Level der ersten Welt (je Instrument) – immer dieselben. Wer die Browserdaten löscht
   *  oder ein neues Profil anlegt, bekommt also nichts Neues. Training, Tagesaufgabe, Endlos, Lieder, eigene Stücke und Meisterprüfungen gehören zur Vollversion. */
  freeLevels() { return LV.levelsOf(0).filter(isStory).slice(0, CONFIG.freeCount); }
  locked(level) { if (!CONFIG.shop || this.licensed) return false; if (!level || !isStory(level)) return true; return !this.freeLevels().some(l => l.id === level.id); }
  /** Gespielte Story-Level merken (für Umzug und Auswertung; entscheidet nicht mehr über die Sperre). */
  freeIds() { const s = this.state, own = this.profile ? Object.keys(this.profile.levels || {}).filter(k => STORY_IDS.has(k)) : []; s.freeUsed = Array.isArray(s.freeUsed) ? s.freeUsed : []; for (const k of own) if (!s.freeUsed.includes(k)) s.freeUsed.push(k); return s.freeUsed; }
  get freeLeft() { const p = this.profile; return this.freeLevels().filter(l => !(p && p.levels[l.id])).length; }
  /** Teile, die nur mit Vollversion gehen: zeigt die Kaufseite und gibt true zurück. */
  needFull(what) { if (!CONFIG.shop || this.licensed) return false; S.paywall(this, null, '', what); return true; }
  get profile() { return this.state.profiles.find(p => p.id === this.state.current) || null; }
  get keysOn() { const p = this.profile; return this.keysSession || !!(p && p.keys); }
  get listening() { return this.audio.micState === 'on' && !this.keysOn; }
  /** Begleiter: ein gesammeltes Notenwesen schwebt der Figur hinterher (weich nachgezogen, wippt, hüpft bei Erfolg). o merkt sich die Position. */
  drawBuddy(ctx, o, tx, ty, t, hop = 0) { const bb = this.buddy; if (!bb) return; const b = Array.isArray(bb) ? bb[((Math.floor((t || 0) * 5) % bb.length) + bb.length) % bb.length] : bb; /* Tiere schlagen mit den Flügeln */ if (o.bx === undefined || Math.abs(o.bx - tx) > 140) { o.bx = tx; o.by = ty; o.bt = t; }
    const dt = Math.min(0.1, Math.max(0, t - o.bt)), k = 1 - Math.exp(-dt * 5); o.bt = t; o.bx += (tx - o.bx) * k; o.by += (ty - o.by) * k;
    const y = o.by + Math.sin(t * 3) * 2 - hop; if (this.buddySure && Math.floor(t * 6) % 3 === 0) { ctx.fillStyle = '#FFF1D6'; ctx.fillRect(G.q(o.bx - 11 + (Math.floor(t * 6) % 5)), G.q(y + 4 - (Math.floor(t * 4) % 7)), 1, 1); }
    ctx.drawImage(b, Math.max(1, G.q(o.bx - b.width / 2)), Math.max(1, G.q(y + 8 - b.height))); } /* große Tiere bleiben im Bild */
  /** Figur (mit Hut) und Begleiter (mit Stufe) neu zeichnen – nach Profilwechsel und immer, wenn die Karte erscheint. */
  refreshLook() { const p = this.profile; this.heroFrames = G.makeHero(p ? p.hero : 0, p ? G.hatOf(p, totalStars(p)) : 0); this.buddy = null; this.buddySure = false;
    if (p && petName(p.buddy)) { if (owns(p, p.buddy)) { this.buddy = G.makePet(p.buddy); this.buddySure = true; } }
    else if (p && p.buddy && p.creatures.includes(p.buddy)) { const n = N(p.buddy), st = G.buddyStage(p.notes[p.buddy]); this.buddy = G.makeBuddy(((n.step % 7) + 7) % 7, n.alt, st); this.buddySure = st === 2; } }
  resizeStage(W, H, top = 0, port = false) { this.W = W; this.H = H; this.top = top; const st = this.$('stage'), ph = H - 600 - top; st.style.width = W + 'px'; st.style.height = H + 'px';
    st.style.setProperty('--wy', top + 'px'); st.style.setProperty('--H', H); st.style.setProperty('--ksy', Math.max(1, Math.min(2.8, (ph - 290) / 150)).toFixed(2)); st.classList.toggle('port', port); st.classList.toggle('pbig', port && ph >= 700); st.classList.toggle('hud2', port && top > 100);
    for (const c of [this.world, this.$('text')]) { c.width = W; c.height = H; c.style.width = W + 'px'; c.style.height = H + 'px'; }
    this.ctx.setTransform(4, 0, 0, 4, 0, 0); this.ctx.imageSmoothingEnabled = false; G.setViewW(W / 4); this.$('panel').style.top = (600 + top) + 'px'; this.$('panel').style.height = ph + 'px'; if (this.panel) this.panel.fitAnswers(); st.classList.toggle('tall', !port && ph >= 300); }
  applyProfile() { const p = this.profile; setInstr(p ? p.instr : 'klavier'); this.audio.shift = INSTR.shift; this.refreshLook(); this.audio.muted = !!this.state.muted; this.audio.setRef(this.state.micRef || (this.state.micGain ? GAIN_TARGET / this.state.micGain : 0)); /* ältere Einstellungen ohne Bezugspegel: aus der Verstärkung zurückrechnen */ this.audio.setGain(this.state.micGain || 1); this.audio.song = this.state.song || 'tanz'; if (p) { this.audio.setA4(p.a4); this.audio.musicOff = p.music === false; } if (this.audio.muted || this.audio.musicOff) this.audio.stopMusic(); if (this.paintSound) this.paintSound(); }
  /** Ton für das ganze Gerät an oder aus (Musik, Spielklänge, Erfolgsmelodie). */
  setMuted(m) { this.state.muted = !!m; this.audio.muted = !!m; this.save(); if (m) { this.audio.stopMusic(); if (this.audio.bus) this.audio.bus.gain.value = 0; } else { this.audio.ensure(); if (this.musicReady && this.scene instanceof Backdrop && !this.calib) this.audio.startMusic(); } this.paintSound(); }
  save() { const ok = persist(this.store, this.state); if (!this._quiet) ACC.touch(this); return ok; }
  flush() {
    const p = this.profile;
    if (p && this.sec >= 1) { const k = dayKey(), before = p.days[k] || 0, goal = (p.goal || 5) * 60; addPractice(p, this.sec); this.playTotal += this.sec; this.sec = 0;
      if (before < goal && p.days[k] >= goal) { this.toast($t`Tagesziel geschafft: <b>${p.goal || 5} Minuten</b> geübt!`); this.audio.sfx('star'); track('tagesziel'); }
      track('zeit/' + (this.scene && this.scene.level ? (this.scene.level.type === 'boss' ? 'melodie' : this.scene.level.type) : 'menue'), Math.round(this.playTotal)); this.playTotal = 0; }
    this.save();
  }
  background(theme) { return this.bgCache[theme] || (this.bgCache[theme] = G.makeBackground(theme)); }
  backdrop(theme) { this.$('toast').hidden = true; if (this.musicReady) this.audio.startMusic(); if (this.scene && this.scene.isLevel) this.flush(); if (!(this.scene instanceof Backdrop) || this.scene.theme !== theme) this.scene = new Backdrop(this, theme); this.hud.hide(); this.bubble(null); this.calib = null; this.audio.keepAwake(false); }
  levelNoteKeys(level) { return level.notes; }
  keyTap(midi) { const sc = this.scene; if (sc && sc.onNote && this.keysOn && !this.paused && this.$('screen').hidden) { this.audio.ensure(); sc.onNote(midi); } }
  hudCr() { const p = this.profile; this.$('hudCr').innerHTML = $t`Notenwesen <b>${p ? p.creatures.length : 0}</b>`; }

  screen(html, handlers = {}, cls = '') {
    const sc = this.$('screen'); sc.hidden = false; sc.className = cls; sc.innerHTML = `<div class="sheet">${html}</div>`; stopSpeak();
    // Feste Fußleiste (Karten-Leiste, „Los!“-Knopf): Der Inhalt darüber scrollt in einem eigenen Bereich. Kein „sticky“ – das schwebt in Safari bei vergrößerten Menüs an der falschen Stelle.
    { const sheet = sc.firstElementChild, foot = sheet.querySelector(':scope > .mapnav, :scope > .stick'); if (foot) { const body = document.createElement('div'); body.className = 'sbody'; while (sheet.firstChild && sheet.firstChild !== foot) body.appendChild(sheet.firstChild); sheet.insertBefore(body, foot); sheet.classList.add('split'); } }
    S.fill(sc);
    // Vorlesen: Bildschirme mit [data-read] bekommen einen Knopf; mit „automatisch vorlesen“ geht es gleich los.
    { const parts = canSpeak() ? [...sc.querySelectorAll('[data-read]')].filter(x => hasClip(x.innerText)) : []; if (parts.length) { const sheet = sc.firstElementChild, text = () => parts.map(x => x.innerText);
        const btn = c => `<button class="readbtn ${c}" data-act="__read" aria-label="Text vorlesen"><span aria-hidden="true">🔊</span> Vorlesen<span class="betatag">Beta</span></button>`, row = sheet.querySelector('.story') && sheet.querySelector('.row');
        if (row) row.insertAdjacentHTML('afterbegin', btn('inrow')); else sheet.insertAdjacentHTML('afterbegin', btn('')); const rb = sheet.querySelector('.readbtn');
        const go = () => { if (speaking()) { stopSpeak(); rb.classList.remove('on'); return; } rb.classList.add('on'); speak(text(), () => rb.classList.remove('on')); track('vorlesen/' + (this.profile && this.profile.read ? 'automatisch' : 'knopf')); };
        handlers = { ...handlers, __read: go }; if (this.profile && this.profile.read) setTimeout(() => { if (sc.contains(rb)) go(); }, 250); } }
    sc.onclick = e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled && handlers[b.dataset.act]) handlers[b.dataset.act](b); };
    const f = sc.querySelector('.go,[data-act]'); if (f && document.activeElement && document.activeElement.tagName !== 'INPUT') f.focus({ preventScroll: true });
  }
  closeScreen() { const sc = this.$('screen'); sc.hidden = true; sc.innerHTML = ''; stopSpeak(); }
  bubble(html, secs = 0) { const b = this.$('bubble'); clearTimeout(this._bt); if (!html) { b.hidden = true; return; } b.innerHTML = html; b.hidden = false; if (secs) this._bt = setTimeout(() => { b.hidden = true; }, secs * 1000); }
  toast(html, note) { const t = this.$('toast'); t.innerHTML = `<span>${html}</span>`; if (note) { const c = G.makeCreature(((note.step % 7) + 7) % 7, note.alt); c.className = 'pix'; t.prepend(c); } t.hidden = false; clearTimeout(this._tt); this._tt = setTimeout(() => { t.hidden = true; }, 2400); this.hudCr(); }

  /** Hinweis-Blase oben statt unten zeigen (wenn unten tiefe Noten stehen, z. B. auf den tiefen Gitarrensaiten). */
  bubbleSide(top) { this.$('bubble').classList.toggle('top', !!top); }
  runLevel(level) {
    this.closeScreen(); this.paused = false; this.calib = null; this.bubble(null); this.hud.extra('');
    this.bubbleSide((level.notes || []).some(k => SP(NN(k), level.clef === 'grand' ? 'treble' : level.clef) <= -5));
    this.audio.keepAwake(true); this.audio.stopMusic();
    track('levelstart/' + level.id); this.lvT0 = performance.now(); this.lvHeard = this.lvT0; this.lvSilent = false; this.lvMic = ['jump', 'boss', 'song'].includes(level.type) || (level.type === 'train' && level.cfg && level.cfg.input === 'play');
    { const p = this.profile; if (p) { activeToday(p); if (!this._ctxDone) { this._ctxDone = true; track('kontext/instrument/' + (isGuitar() ? 'gitarre' : 'klavier')); track('kontext/konto/' + (p.acct ? 'ja' : 'nein')); track('kontext/spielart/' + (p.mode === 'profi' ? 'profi' : 'abenteuer')); if (CONFIG.shop) track('kontext/vollversion/' + (this.licensed ? 'ja' : 'nein')); }
      if (this.lvMic) track('eingabe/' + (this.listening ? 'mikrofon' : 'tasten')); once(p, '3-erstes-level-gestartet'); this.save(); } }
    const Cls = { jump: JumpScene, boss: JumpScene, regen: RegenScene, bau: BauScene, train: TrainScene, song: SongScene }[level.type]; this.scene = new Cls(this, level); this.scene.enter();
  }
  finishLevel(level, res) {
    if (level.master) return this.finishMaster(level, res);
    if (level.endless) { const r = recordEndless(this.profile, level.type, res.score); this.$('sndBtn').hidden = false; this.scene.isLevel = false; track('endlos/' + level.type); this.flush(); this.bubble(null); this.$('hud').hidden = true; return EU.endlessResult(this, level, { ...r, freed: res.freed || [] }); }
    const p = this.profile, stars = res.stars != null ? res.stars : starsFor(res.ratio), prev = p.levels[level.id], rec = prev || { stars: 0 };
    const out = { ...res, stars, firstClear: !prev }; rec.stars = Math.max(rec.stars, stars);
    if (res.time != null) { const nb = !rec.time || res.time < rec.time; if (nb) rec.time = Math.round(res.time * 10) / 10; if (p.mode === 'profi') { out.newBest = nb; out.bestTime = rec.time; } }
    if (res.score != null) { out.newBest = !rec.score || res.score > rec.score; rec.score = Math.max(rec.score || 0, res.score); out.bestScore = rec.score; p.regenBest = Math.max(p.regenBest || 0, res.score); }
    p.levels[level.id] = rec; if (CONFIG.shop && !this.licensed) this.freeIds(); this.save(); this.$('sndBtn').hidden = false; this.scene.isLevel = false; track('level/' + level.id); this.levelStats(level, stars, res); this.flush(); this.bubble(null); this.$('hud').hidden = true; S.result(this, level, out);
  }
  /** Anonyme Level-Zahlen: Sterne, Trefferquote, Dauer; dazu die Meilensteine auf dem Weg bis zum Kauf. */
  levelStats(level, stars, res) {
    const id = level.id, sec = Math.min(600, Math.round((performance.now() - (this.lvT0 || performance.now())) / 1000)), p = this.profile; track('sterne/' + id + '/' + stars); if (sec > 0) track('dauer/' + id, sec);
    if (res && typeof res.ratio === 'number') { track('quote/' + id, Math.round(100 * Math.max(0, Math.min(1, res.ratio)))); track('quote-anzahl/' + id); }
    const done = Object.values(p.levels || {}).filter(r => r && r.stars > 0).length; once(p, '4-erstes-level-geschafft'); if (done >= 3) once(p, '5-drei-level-geschafft'); if (done >= 5) once(p, '6-fuenf-level-geschafft'); if (done >= 10) once(p, 'a-zehn-level-geschafft'); if (done >= 20) once(p, 'b-zwanzig-level-geschafft');
  }
  /** Ende eines Lieds: beim Anhören zurück zur Lied-Karte, sonst Sterne eintragen und Ergebnis zeigen. */
  finishSong(level, res) {
    this.$('sndBtn').hidden = false; this.scene.isLevel = false; this.flush(); this.bubble(null); this.$('hud').hidden = true;
    const own = level.piece ? pieceById(this.profile, level.piece) : null; if (!res) return own ? PU.pieceCard(this, own) : level.piece ? SU.songBook(this) : SU.songCard(this, level.song);
    const before = songRec(this.profile, level.song.id).step, rec = recordSong(this.profile, level.song.id, level.mode, res.ratio, level.bpm); track(level.piece ? 'stueck/' + level.mode : 'lied/' + level.song.id + '/' + level.mode); this.save();
    (level.piece ? PU.pieceResult : SU.songResult)(this, level, { ...res, ...rec, first: level.mode === 'step' && !before });
  }
  /** Ende einer Meisterprüfung: Krone ausrechnen, die beste behalten. Zählt nicht zu den Level-Sternen. */
  finishMaster(level, res) {
    const p = this.profile, crown = masterCrown(level.type, res), all = p.master = p.master || {}, prev = all[level.id] || { crown: 0, runs: 0 };
    all[level.id] = { crown: Math.max(prev.crown || 0, crown), runs: (prev.runs || 0) + 1 };
    this.$('sndBtn').hidden = false; this.scene.isLevel = false; track('meister/' + level.id + '/' + crown); this.flush(); this.bubble(null); this.$('hud').hidden = true;
    S.masterResult(this, level, { ...res, crown, best: all[level.id].crown, better: crown > (prev.crown || 0) });
  }
  /** Ende einer Trainingsrunde: rechnen, Rekord eintragen, Ergebnis zeigen. */
  finishTraining(level, raw) {
    if (level.daily) { this.$('sndBtn').hidden = false; this.scene.isLevel = false; this.flush(); this.bubble(null); this.$('hud').hidden = true; return DU.dailyDone(this, level, raw); }
    if (level.piece) { this.$('sndBtn').hidden = false; this.scene.isLevel = false; track('stueck/quiz'); this.flush(); this.bubble(null); this.$('hud').hidden = true; return PU.pieceQuizResult(this, level, raw); }
    const p = this.profile, rec = T.record(p, level.cfg, raw); this.$('sndBtn').hidden = false; this.scene.isLevel = false; track('training/' + (rec.disc || 'wackelnoten')); this.flush(); this.bubble(null); this.$('hud').hidden = true;
    TU.trainResult(this, level, { ...raw, ...rec });
  }
  loop(ts) {
    const dt = Math.min(0.05, (ts - this.last) / 1000); this.last = ts; const sc = this.scene;
    if (!this.paused || this.calib) {
      const ev = this.audio.poll(ts), sink = this.calib || (this.$('screen').hidden ? sc : null);
      if (ev && sink && sink.onNote && (this.calib || this.listening)) sink.onNote(ev.midi + INSTR.shift, ev); // Gitarre klingt eine Oktave tiefer als notiert
      if (this.calib) this.calib.level(this.audio.level);
      else if (sc && sc.isLevel && sc.onNote) { const h = this.listening ? this.audio.heard : null; this.panel.setLevel(this.listening ? this.audio.level : 0); this.panel.setHeard(h ? h.midi + INSTR.shift : null); }
      if (ev) { this.lastAct = ts; this.lvHeard = ts; }
      if (sc && sc.isLevel && this.lvMic && this.listening && !this.paused && !this.lvSilent && ts - Math.max(this.lvHeard || 0, this.lvT0 || 0) > 30000) { this.lvSilent = true; track('mikro/30s-nichts-gehoert/' + (sc.level ? sc.level.type : '')); } if (sc && !this.paused) { sc.update(dt); if (sc.isLevel && ts - (this.lastAct || 0) < IDLE_MS) { this.sec += dt; if (this.sec > 20) this.flush(); } } // Übungszeit zählt nur, solange gespielt wird – nicht, wenn das Gerät offen herumliegt
    }
    if (sc) { this.ctx.fillStyle = (G.THEMES[sc.theme] || G.THEMES.himmel).hill[4]; this.ctx.fillRect(0, 0, G.VIEW_W, this.H / 4); this.tx.clearRect(0, 0, this.W, this.H);
      const ty = this.top / 4; if (ty) { this.ctx.fillStyle = (G.THEMES[sc.theme] || G.THEMES.himmel).bands[0]; this.ctx.fillRect(0, 0, G.VIEW_W, ty); this.ctx.save(); this.ctx.translate(0, ty); this.tx.save(); this.tx.translate(0, this.top); } // hochkant: Welt beginnt unter dem Anzeigen-Streifen
      sc.draw(this.ctx, this.tx); if (ty) { this.ctx.restore(); this.tx.restore(); } }
    requestAnimationFrame(t => this.loop(t));
  }
}
// Installierbar: Der Service Worker hält die zuletzt geladene Fassung für den Betrieb ohne Netz bereit (nur über https oder lokal).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) window.addEventListener('load', () => { navigator.serviceWorker.register((CONFIG.root || './') + 'sw.js').catch(() => {}); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__install = e; });
window.addEventListener('appinstalled', () => { window.__install = null; });
const start = () => { window.__flush = flushStats; window.__umzug = UZ; window.__nb = new App(); window.__levels = LEVELS; window.__lv = LV; window.__mu = MU; window.__gfx = G; window.__screens = S; window.__config = CONFIG; window.__train = TU; window.__acc = ACC; window.__pc = PC; window.__pu = PU; window.__setInstr = setInstr; window.__flushStats = flushStats; };
if (document.fonts && document.fonts.ready) document.fonts.ready.then(start, start); else start();
