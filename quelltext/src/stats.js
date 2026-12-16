// Anonyme Nutzungszahlen: Was wird wie oft gespielt, wo hakt es? Keine Namen, keine Cookies, keine Geräte-Kennung.
// Auf dem Server landen nur Tageszähler („heute 37-mal Level h3 beendet“), nie einzelne Spieler.
// Gesendet wird gebündelt an den eigenen Server der Notenbrücke – nur wenn eine Server-Adresse eingetragen ist.
import { CONFIG } from './config.js';
import { LANG } from './lang.js';
import { hooks } from './srs.js';
import { dayKey } from './save.js';

export const sent = []; const queue = new Map(); let timer = null, ctx = { instr: 'klavier' };
const FLUSH_MS = 120000, MAX_N = 600;
export function track(name, n = 1) {
  n = Math.round(n); if (!(n > 0)) return; const ev = (CONFIG.shop ? 'kauf/' : 'test/') + name; sent.push(ev); if (!CONFIG.apiUrl) return;
  queue.set(ev, Math.min(MAX_N * 50, (queue.get(ev) || 0) + n)); if (!timer) timer = setTimeout(() => flushStats(), FLUSH_MS);
}
export function flushStats() {
  clearTimeout(timer); timer = null; if (!queue.size || !CONFIG.apiUrl) return;
  const events = []; for (const [e, n] of queue) for (let left = n; left > 0; left -= MAX_N) events.push({ e, n: Math.min(MAX_N, left) }); queue.clear();
  for (let i = 0; i < events.length; i += 40) { const chunk = events.slice(i, i + 40);
    try { fetch(CONFIG.apiUrl.replace(/\/+$/, '') + '/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events: chunk }), keepalive: true }).catch(() => {}); } catch (e) { /* Zählung darf das Spiel nie stören */ } }
}
/** Notennamen für Ereignisse: Großbuchstaben (große Oktave) werden zu „c_“, damit alles klein bleibt. */
export const evKey = k => String(k).replace(/[A-Z]/g, c => c.toLowerCase() + '_');
export function setContext(c) { ctx = { ...ctx, ...c }; }
// Jede beantwortete Note: wie oft gefragt, wie oft beim ersten Versuch falsch. So sieht man, welche Noten schwer sind.
hooks.note = (key, firstTry) => track(`note/${ctx.instr === 'gitarre' ? 'g' : 'k'}/${evKey(key)}/${firstTry ? 'ok' : 'falsch'}`);

/** Gerät, Browser, installiert? – grob, ohne Kennung. */
export function deviceInfo() {
  const ua = navigator.userAgent || '', touch = navigator.maxTouchPoints > 1, w = Math.min(screen.width || 0, screen.height || 0);
  const dev = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'ipad' : /iPhone|iPod/.test(ua) ? 'iphone' : /Android/.test(ua) ? (w >= 600 ? 'android-tablet' : 'android-handy') : /CrOS/.test(ua) ? 'chromebook' : /Macintosh/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : /Linux/.test(ua) ? 'linux' : 'anderes';
  const browser = /SamsungBrowser/.test(ua) ? 'samsung' : /Edg\//.test(ua) ? 'edge' : /Firefox|FxiOS/.test(ua) ? 'firefox' : /CriOS|Chrome/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'anderer';
  let inst = false; try { inst = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { /* alt */ }
  return { dev, browser, inst };
}

// ---------- Weg der Spieler: jeder Schritt wird pro Profil genau einmal gezählt ----------
/** Zählt einen Meilenstein, wenn dieses Profil ihn zum ersten Mal erreicht. Gibt true zurück, wenn neu. */
export function once(p, key) { if (!p) return false; const e = p.ev = p.ev && typeof p.ev === 'object' ? p.ev : {}; if (e[key]) return false; e[key] = Date.now(); track('weg/' + key); if (SRC) track(`quelle/${SRC}/${key}`); track(`sprache/${LANG}/${key}`); return true; }
// ---------- Woher kommen die Spieler? (Werbung mit ?utm_source=instagram&utm_content=reel2) ----------
// Nur die erste Herkunft des Geräts wird gemerkt (ohne Kennung), damit man sieht, welche Anzeige zu Spielern und Käufen führt.
const clean = v => String(v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
export let SRC = '';
try { const q = new URLSearchParams(location.search), s = clean(q.get('utm_source')), c = clean(q.get('utm_content') || q.get('utm_campaign'));
  const now = s ? s + (c ? '-' + c : '') : ''; SRC = localStorage.getItem('notenbruecke.quelle') || '';
  if (now && !SRC) { SRC = now; localStorage.setItem('notenbruecke.quelle', SRC); } if (now) track(`quelle/${now}/besuch`); } catch (e) { /* ohne Speicher: ohne Herkunft */ }
// ---------- Sprache: Wie viele kommen über die deutsche, wie viele über die englische Seite – und wie weit kommen sie? ----------
// Je Seitenaufruf „sprache/de|en/besuch“, die Meilensteine oben zusätzlich je Sprache. Einmal pro Gerät die Browsersprache (nur das Kürzel, z. B. „en“).
try { track(`sprache/${LANG}/besuch`); const bl = clean(((navigator.languages && navigator.languages[0]) || navigator.language || '').slice(0, 2)) || 'xx';
  if (!localStorage.getItem('notenbruecke.bsprache')) { localStorage.setItem('notenbruecke.bsprache', bl); track(`browsersprache/${bl}`); } } catch (e) { /* ohne Speicher: ohne Sprache */ }
const DAY_MS = 86400000, toDay = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1).getTime(); };
/** Wann das Profil angelegt wurde (ältere Profile: erster Übungstag). */
export function createdAt(p, now = Date.now()) { if (!p.created) { const ds = Object.keys(p.days || {}).filter(k => /^\d{4}-\d\d-\d\d$/.test(k)).sort(); p.created = ds.length ? toDay(ds[0]) : now; } return p.created; }
export function dayBucket(d) { return d <= 7 ? 'd' + d : d < 14 ? 'w2' : d < 30 ? 'w3-4' : d < 60 ? 'm2' : 'm3plus'; }
/** Einmal am Tag beim ersten Spielen: zählt, am wievielten Tag nach dem Anlegen das Profil wiederkommt. */
export function activeToday(p, now = new Date()) {
  if (!p) return; const k = dayKey(now); if (p.evDay === k) return; p.evDay = k;
  const d = Math.max(0, Math.round((toDay(k) - toDay(dayKey(new Date(createdAt(p, now.getTime()))))) / DAY_MS)), n = Object.keys(p.days || {}).filter(x => p.days[x] > 0 && x !== k).length + 1;
  track('tag/aktiv'); track('tag/' + dayBucket(d)); track('tage-gespielt/' + (n <= 7 ? n : n <= 14 ? '8-14' : n <= 30 ? '15-30' : '31plus'));
  if (d >= 1) once(p, 'wieder-am-2-tag-oder-spaeter'); if (d >= 7) once(p, 'nach-7-tagen-noch-da'); if (d >= 30) once(p, 'nach-30-tagen-noch-da');
}

// ---------- Probleme: Abstürze und Fehlermeldungen (Text der Meldung, Version, Gerät – nichts über das Kind) ----------
let problems = 0; const seenErr = new Set();
export function reportProblem(kind, msg, where, version) {
  if (!CONFIG.apiUrl || problems >= 5) return; const m = String(msg || '').replace(/\s+/g, ' ').slice(0, 300), sig = kind + '|' + m; if (seenErr.has(sig)) return; seenErr.add(sig); problems++;
  const d = deviceInfo(); track('problem/' + kind);
  try { fetch(CONFIG.apiUrl.replace(/\/+$/, '') + '/api/problem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, msg: m, where: String(where || '').slice(0, 60), ver: String(version || '').slice(0, 20), dev: d.dev + '/' + d.browser, shop: !!CONFIG.shop }), keepalive: true }).catch(() => {}); } catch (e) { /* egal */ }
}
