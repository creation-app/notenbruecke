// Lehrer-Seite: Anmeldung mit dem Lehrer-Passwort, Übersicht über Konten und anonyme Nutzung, Passwort zurücksetzen, Konto löschen.
import { ALL_LEVELS as LEVELS, SETS } from './levels.js';
import { WISHES } from './feedback.js';
import { isOld, reachable, NEW_ORIGIN } from './umzug.js';
if (isOld()) reachable().then(ok => { if (ok) location.replace(NEW_ORIGIN + '/lehrer/'); });
const API = (window.NB_API || '').replace(/\/+$/, ''), $ = id => document.getElementById(id), app = $('app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SET_OF = l => (SETS.gitarre.levels.includes(l) ? SETS.gitarre : SETS.klavier);
const LV = Object.fromEntries(LEVELS.map((l, i) => [l.id, { ...l, i, worldName: (SET_OF(l) === SETS.gitarre ? 'Gitarre · ' : '') + ((SET_OF(l).worlds[l.world] || {}).short || l.world) }]));
const TYPE = { jump: 'Springen (Klavier)', boss: 'Melodie (Klavier)', melodie: 'Melodie (Klavier)', regen: 'Notenregen (Antippen)', bau: 'Brückenbauer', train: 'Training', menue: 'Menüs, Karte, Geschichte' };
const DISC = d => { const m = /^(play|name)-(treble|bass|both|g0|g1|g2|gall)(\+v)?-(time|count)$/.exec(d); return m ? `${{ treble: 'Violinschlüssel', bass: 'Bassschlüssel', both: 'Beide Schlüssel', g0: 'Gitarre: hohe Saiten', g1: 'Gitarre: mittlere Saiten', g2: 'Gitarre: tiefe Saiten', gall: 'Gitarre: alle Saiten' }[m[2]]}${m[3] ? ' mit Vorzeichen' : ''} · ${m[1] === 'play' ? (m[2][0] === 'g' ? 'Gitarre' : 'Klavier') : 'Antippen'} · ${m[4] === 'time' ? '60 s' : '20 Noten'}` : d === 'wackelnoten' ? 'Wackelnoten' : d; };
let token = sessionStorage.getItem('nbLehrer') || '', days = 30, scope = 'alle', data = null, open = null;
async function call(path, opt = {}) {
  try { const r = await fetch(API + path, { method: opt.method || (opt.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined }); const j = await r.json().catch(() => ({})); return { ...j, ok: r.ok, status: r.status }; }
  catch (e) { return { ok: false, status: 0, error: 'Keine Verbindung zum Server.' }; }
}
function loginView(msg = '') {
  app.innerHTML = `<section class="card narrow"><h1>Notenbrücke · Auswertung</h1>${API ? '' : '<p class="warn">Es ist noch keine Server-Adresse eingetragen.</p>'}<form id="lf"><label>Passwort<input id="lpw" type="password" autocomplete="current-password" required></label><button>Anmelden</button></form><p class="warn" id="lerr">${esc(msg)}</p></section>`;
  $('lf').onsubmit = async e => { e.preventDefault(); const r = await call('/api/teacher/login', { body: { password: $('lpw').value } }); if (!r.ok) return ($('lerr').textContent = r.error || 'Das hat nicht geklappt.'); token = r.token; sessionStorage.setItem('nbLehrer', token); load(); }; $('lpw').focus();
}
async function load() {
  app.innerHTML = '<p class="muted">Lade …</p>'; const r = await call('/api/teacher/overview?days=' + days); if (r.status === 401) { token = ''; sessionStorage.removeItem('nbLehrer'); return loginView(r.error); } if (!r.ok) return loginView(r.error || 'Fehler beim Laden.'); data = r; const c = await call('/api/teacher/codes'); data.codes = c.ok ? c.codes : []; render();
}
const day = t => new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
const rel = t => { if (!t) return '–'; const d = Math.floor((Date.now() - t) / 86400000); return d <= 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`; };
function bars(rows, unit = '', max = null) { const m = max || Math.max(1, ...rows.map(r => r[1])); return `<div class="bars">${rows.map(([l, v, extra]) => `<div class="bar"><span class="bl">${l}</span><span class="bt"><i style="width:${Math.max(1, 100 * v / m)}%"></i></span><span class="bv">${v.toLocaleString('de-DE')}${unit}${extra ? ` <small>${extra}</small>` : ''}</span></div>`).join('') || '<p class="muted">Noch keine Daten.</p>'}</div>`; }
/** Gutschein-Codes: erzeugen, auflisten, löschen. Ein Code schaltet ein Konto für eine feste Zeit frei, gerechnet ab dem Einlösen. */
function codesInner() {
  const C = data.codes || [], now = Date.now(), opt = (list, sel) => list.map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${l}</option>`).join('');
  return `<h2>Zugang und Codes</h2><p class="muted">Ein Code schaltet das Konto für die gewählte Laufzeit frei, gerechnet ab dem Einlösen. Wer einen weiteren Code einlöst, bekommt die Zeit dazugerechnet. Für einzelne Kinder geht es auch direkt unten in der Kontoliste.</p>
  <form id="cf" class="ctl"><label>Laufzeit <select id="cd">${opt([[7, '1 Woche'], [30, '30 Tage'], [90, '90 Tage'], [180, '180 Tage'], [365, '1 Jahr']], 30)}</select></label>
  <label>Wie oft einlösbar <input id="cu" type="number" min="1" max="1000" value="1" style="width:5em"></label><label>Anzahl Codes <input id="cc" type="number" min="1" max="50" value="1" style="width:5em"></label>
  <label>Code einlösbar <select id="cv">${opt([[0, 'unbegrenzt'], [14, '14 Tage lang'], [60, '60 Tage lang']], 0)}</select></label><label>Notiz <input id="cn" maxlength="80" placeholder="z. B. Klasse 7b"></label><button>Codes erzeugen</button></form><p id="cmsg" role="status"></p>
  ${C.length ? `<table class="users"><thead><tr><th>Code</th><th>Laufzeit</th><th>Eingelöst</th><th>Einlösbar bis</th><th>Notiz</th><th></th></tr></thead><tbody>${C.map(c => `<tr><td><b>${esc(c.code)}</b></td><td>${c.days} Tage</td><td>${c.uses} von ${c.max_uses}</td><td>${c.valid_until ? (c.valid_until < now ? 'abgelaufen' : day(c.valid_until)) : 'unbegrenzt'}</td><td>${esc(c.note)}</td><td><button type="button" data-delcode="${esc(c.code)}">Löschen</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Noch keine Codes.</p>'}`;
}
async function refreshCodes(msg) {
  const r = await call('/api/teacher/codes'); if (r.ok) data.codes = r.codes; const el = $('codes'); if (!el) return; el.innerHTML = codesInner(); bindCodes(); if (msg) $('cmsg').textContent = msg;
}
function bindCodes() {
  $('cf').onsubmit = async e => { e.preventDefault(); const r = await call('/api/teacher/codes', { body: { days: +$('cd').value, uses: +$('cu').value, count: +$('cc').value, validDays: +$('cv').value, note: $('cn').value } }); if (!r.ok) return ($('cmsg').textContent = r.error || 'Das hat nicht geklappt.'); await refreshCodes('Neu erzeugt (bitte notieren oder kopieren): ' + r.codes.join('   ')); };
  document.querySelectorAll('[data-delcode]').forEach(b => { b.onclick = async () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Sicher?'; return; } await call('/api/teacher/codes/' + b.dataset.delcode, { method: 'DELETE' }); refreshCodes(); }; });
}
// ---------- Auswertung: Reiter ----------
const TABS = [['ueberblick', 'Überblick'], ['weg', 'Weg zum Kauf'], ['level', 'Level'], ['noten', 'Noten'], ['technik', 'Technik und Mikrofon'], ['probleme', 'Probleme'], ['feedback', 'Feedback'], ['konten', 'Konten und Codes']];
let tab = sessionStorage.getItem('nbTab') || 'ueberblick', fbFilter = 'alle';
const pct = (a, b) => (b ? Math.round(100 * a / b) : null), pf = (a, b) => { const q = pct(a, b); return q == null ? '–' : q + ' %'; }, nf = n => Math.round(n).toLocaleString('de-DE');
const sup = k => String(k).replace(/_/g, '').replace(/(\d)/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
const noteName = k => sup(k.replace(/([a-z])_/g, (m, c) => c.toUpperCase()));
/** Alle Zähler im Zeitraum, ohne „test/“ bzw. „kauf/“ davor (je nach gewählter Fassung). */
function totalsOf() { const T = {}; for (const s of data.totals || []) { if (scope !== 'alle' && !s.ev.startsWith(scope + '/')) continue; const k = s.ev.replace(/^(test|kauf)\//, ''); T[k] = (T[k] || 0) + s.n; } return T; }
const pick = (T, re) => { const o = {}; for (const [k, v] of Object.entries(T)) { const m = re.exec(k); if (m) o[m[1]] = (o[m[1]] || 0) + v; } return o; };
function series(re, f = 1) { const o = {}; for (const s of data.daily || []) { if (scope !== 'alle' && !s.ev.startsWith(scope + '/')) continue; if (re.test(s.ev.replace(/^(test|kauf)\//, ''))) o[s.day] = (o[s.day] || 0) + s.n * f; } return o; }
function dayChart(title, vals, unit) { const dk = []; for (let i = days - 1; i >= 0; i--) dk.push(new Date(Date.now() + 3600000 - i * 864e5).toISOString().slice(0, 10)); const pm = Math.max(1, ...dk.map(d => vals[d] || 0)), sum = dk.reduce((a, d) => a + (vals[d] || 0), 0);
  return `<section class="card"><h2>${title} <small class="muted">zusammen ${nf(sum)}${unit}</small></h2><div class="days">${dk.map(d => `<i title="${day(d)}: ${nf(vals[d] || 0)}${unit}" style="height:${Math.max(2, 100 * (vals[d] || 0) / pm)}%"></i>`).join('')}</div><div class="dlab"><span>${day(dk[0])}</span><span>heute</span></div></section>`; }
const FUNNEL = [['1-profil-angelegt', 'Profil angelegt'], ['2-einstieg-gewaehlt', 'Einstieg gewählt (von vorne oder Einstufung)'], ['3-erstes-level-gestartet', 'Erstes Level gestartet'], ['4-erstes-level-geschafft', 'Erstes Level geschafft'], ['5-drei-level-geschafft', '3 Level geschafft'], ['6-fuenf-level-geschafft', '5 Level geschafft'], ['7-kaufseite-gesehen', 'Kaufseite gesehen'], ['8-kaufknopf-gedrueckt', '„Abo starten“ gedrückt'], ['8b-zur-bezahlseite', 'Zur Bezahlseite weitergeleitet'], ['9-abo-bezahlt', 'Abo bezahlt (zurück im Spiel)']];
function levelRows(T) {
  const st = pick(T, /^levelstart\/(.+)$/), dn = pick(T, /^level\/(.+)$/), ab = pick(T, /^abbruch\/(.+)$/), abz = pick(T, /^abbruchzeit\/(.+)$/), ns = pick(T, /^neustart\/(.+)$/), du = pick(T, /^dauer\/(.+)$/), qs = pick(T, /^quote\/(.+)$/), qn = pick(T, /^quote-anzahl\/(.+)$/), sterne = {};
  for (const [k, v] of Object.entries(T)) { const m = /^sterne\/(.+)\/(\d)$/.exec(k); if (m) (sterne[m[1]] = sterne[m[1]] || [0, 0, 0, 0])[+m[2]] += v; }
  return Object.keys({ ...st, ...dn }).filter(k => LV[k]).sort((a, b) => LV[a].i - LV[b].i).map(k => { const s = st[k] || 0, d = dn[k] || 0, sv = sterne[k] || [0, 0, 0, 0], sn = sv.reduce((a, b) => a + b, 0);
    return { k, st: s, dn: d, ab: ab[k] || 0, ns: ns[k] || 0, q: s ? Math.round(100 * Math.min(d, s) / s) : null, avgSt: sn ? (sv[1] + 2 * sv[2] + 3 * sv[3]) / sn : null, sv, hit: qn[k] ? qs[k] / qn[k] : null, dur: d && du[k] ? du[k] / d : null, abT: ab[k] && abz[k] ? abz[k] / ab[k] : null }; });
}
function noteRows(T, instr) { const o = {}; for (const [k, v] of Object.entries(T)) { const m = /^note\/([kg])\/(.+)\/(ok|falsch)$/.exec(k); if (!m || m[1] !== instr) continue; const r = o[m[2]] = o[m[2]] || { k: m[2], ok: 0, f: 0 }; r[m[3] === 'ok' ? 'ok' : 'f'] += v; }
  return Object.values(o).map(r => ({ ...r, n: r.ok + r.f, rate: r.f / Math.max(1, r.ok + r.f) })); }
function tipsOf(T) {
  const tips = [], mins = pick(T, /^zeit\/(.+)$/), totalMin = Object.values(mins).reduce((a, b) => a + b, 0) / 60;
  const f = FUNNEL.map(([k, l]) => [l, T['weg/' + k] || 0]); let worst = null; for (let i = 1; i < f.length; i++) if (f[i - 1][1] >= 10) { const q = f[i][1] / f[i - 1][1]; if (!worst || q < worst.q) worst = { q, from: f[i - 1][0], to: f[i][0] }; }
  if (worst) tips.push(`Größter Verlust auf dem Weg zum Kauf: von „${esc(worst.from)}“ zu „${esc(worst.to)}“ kommen nur <b>${Math.round(100 * worst.q)} %</b> weiter.`);
  const d1 = pct(T['tag/d1'] || 0, T['weg/1-profil-angelegt'] || 0); if ((T['weg/1-profil-angelegt'] || 0) >= 10) tips.push(`Am Tag nach dem Anlegen spielen etwa <b>${d1} %</b> der neuen Profile wieder (Näherung).`);
  for (const r of levelRows(T)) { if (r.st < 5) continue; const name = `<b>${esc(LV[r.k].title)}</b> (${esc(LV[r.k].worldName)})`;
    if (r.q < 50 || r.ab / r.st >= 0.3) tips.push(`${name} wird oft abgebrochen: nur ${r.q} % von ${r.st} Starts enden mit Ergebnis${r.ab ? `, ${r.ab}-mal über „Zur Karte“ verlassen` : ''}. Zu schwer, zu lang oder unklar?`);
    else if (r.st >= 10 && r.hit != null && r.hit < 60) tips.push(`${name}: nur ${Math.round(r.hit)} % der Noten beim ersten Versuch richtig.`); }
  for (const [ins, lab] of [['k', 'Klavier'], ['g', 'Gitarre']]) { const hard = noteRows(T, ins).filter(r => r.n >= 30).sort((a, b) => b.rate - a.rate)[0]; if (hard && hard.rate >= 0.2) tips.push(`Schwierigste Note (${lab}): <b>${esc(noteName(hard.k))}</b> – ${Math.round(100 * hard.rate)} % beim ersten Versuch falsch.`); }
  const mOk = T['mikro/erlaubt'] || 0, mNo = (T['mikro/abgelehnt-oder-fehler'] || 0) + (T['mikro/nicht-verfuegbar'] || 0); if (mOk + mNo >= 10 && mNo / (mOk + mNo) >= 0.2) tips.push(`Bei ${pf(mNo, mOk + mNo)} klappt das Mikrofon nicht (abgelehnt, Fehler oder nicht verfügbar).`);
  const silent = Object.values(pick(T, /^mikro\/30s-nichts-gehoert\/(.+)$/)).reduce((a, b) => a + b, 0), micStarts = T['eingabe/mikrofon'] || 0; if (micStarts >= 20 && silent / micStarts >= 0.1) tips.push(`In ${pf(silent, micStarts)} der Level mit Mikrofon hört das Spiel 30 Sekunden lang nichts. Pegel zu leise oder Kinder ratlos?`);
  const crashes = (T['problem/absturz'] || 0) + (T['problem/versprechen'] || 0); if (crashes) tips.push(`${nf(crashes)} Abstürze gemeldet – Details im Reiter „Probleme“.`);
  const fb = (data.feedback || []).filter(x => x.kind === 'feedback' && x.stars); if (fb.length >= 3) tips.push(`Feedback: Ø <b>${(fb.reduce((a, x) => a + x.stars, 0) / fb.length).toFixed(1).replace('.', ',')} Sterne</b> aus ${fb.length} Bewertungen.`);
  const wc = {}; for (const x of data.feedback || []) for (const w of x.wishes || []) wc[w] = (wc[w] || 0) + 1; const tw = Object.entries(wc).sort((a, b) => b[1] - a[1])[0]; if (tw && tw[1] >= 3) tips.push(`Meistgewünscht: <b>${esc(tw[0])}</b> (${tw[1]}-mal).`);
  if (mins.menue && totalMin && mins.menue / 60 > totalMin * 0.35) tips.push(`Auffällig viel Zeit in Menüs und Geschichte (${nf(mins.menue / 60)} von ${nf(totalMin)} Minuten).`);
  return tips;
}
function viewUeberblick(T) {
  const U = data.users, active7 = U.filter(u => Date.now() - u.seen < 7 * 864e5).length, mins = pick(T, /^zeit\/(.+)$/), totalMin = Object.values(mins).reduce((a, b) => a + b, 0) / 60, act = T['tag/aktiv'] || 0, tips = tipsOf(T);
  const extra = { 'Tagesaufgabe': (T.tagesaufgabe || 0) + (T['tagesaufgabe/nochmal'] || 0), 'Endlos-Modus': Object.values(pick(T, /^endlos\/(.+)$/)).reduce((a, b) => a + b, 0), 'Meisterprüfungen': Object.values(pick(T, /^meister\/(.+)$/)).reduce((a, b) => a + b, 0), 'Lieder': Object.values(pick(T, /^lied\/(.+)$/)).reduce((a, b) => a + b, 0), 'Eigene Stücke': Object.values(pick(T, /^stueck\/(.+)$/)).reduce((a, b) => a + b, 0), 'Freies Training': Object.values(pick(T, /^training\/(.+)$/)).reduce((a, b) => a + b, 0), 'Eier geschlüpft': Object.values(pick(T, /^ei\/(.+)$/)).reduce((a, b) => a + b, 0) };
  return `<section class="tiles"><div><b>${nf(T['weg/1-profil-angelegt'] || 0)}</b>neue Profile</div><div><b>${nf(act)}</b>Spieltage (Profil × Tag)</div><div><b>${nf(totalMin)}</b>Spielminuten</div><div><b>${act ? nf(totalMin / act) : '–'}</b>Minuten pro Spieltag</div><div><b>${nf(T.start || 0)}</b>Aufrufe des Spiels</div><div><b>${U.length}</b>Konten · ${active7} aktiv (7 Tage)</div><div><b>${nf(T['weg/9-abo-bezahlt'] || 0)}</b>Abos abgeschlossen</div><div><b>${(data.feedback || []).length}</b>Rückmeldungen</div></section>
  <p class="muted">Alles anonym gezählt, mit und ohne Konto, im gewählten Zeitraum. „Spieltag“ = ein Profil hat an einem Tag gespielt.</p>
  ${tips.length ? `<section class="card"><h2>Was auffällt</h2><ul>${tips.map(t => `<li>${t}</li>`).join('')}</ul><p class="muted">Automatisch aus den Zahlen abgeleitet – Hinweise, keine Urteile. Erst ab ein paar Dutzend Spielern belastbar.</p></section>` : ''}
  ${dayChart('Spielminuten pro Tag', series(/^zeit\//, 1 / 60), ' min')}
  <div class="two">${dayChart('Aktive Profile pro Tag', series(/^tag\/aktiv$/), '')}${dayChart('Neue Profile pro Tag', series(/^weg\/1-profil-angelegt$/), '')}</div>
  <div class="two"><section class="card"><h2>Zeit nach Spielart</h2>${bars(Object.entries(mins).sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(TYPE[k] || k), Math.round(v / 60)]), ' min')}</section>
  <section class="card"><h2>Außerhalb der Level</h2>${bars(Object.entries(extra).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v]), '-mal')}</section></div>
  <section class="card"><h2>Freies Training</h2>${bars(Object.entries(pick(T, /^training\/(.+)$/)).sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(DISC(k)), v]), ' Runden')}</section>`;
}
function viewWeg(T) {
  const base = T['weg/1-profil-angelegt'] || 0, rows = FUNNEL.map(([k, l], i) => { const v = T['weg/' + k] || 0, prev = i ? T['weg/' + FUNNEL[i - 1][0]] || 0 : v; return `<tr><td>${i + 1}</td><td>${l}</td><td><b>${nf(v)}</b></td><td>${i ? pf(v, prev) : ''}</td><td><span class="bt mini"><i style="width:${base ? Math.min(100, 100 * v / base) : 0}%"></i></span> ${pf(v, base)}</td></tr>`; }).join('');
  const ret = [['d1', 'Tag 1'], ['d2', 'Tag 2'], ['d3', 'Tag 3'], ['d7', 'Tag 7'], ['w2', 'Woche 2'], ['w3-4', 'Woche 3–4'], ['m2', 'Monat 2'], ['m3plus', 'ab Monat 3']].map(([k, l]) => [l, T['tag/' + k] || 0, base ? pf(T['tag/' + k] || 0, base) + ' der neuen Profile' : '']);
  const tg = pick(T, /^tage-gespielt\/(.+)$/), tgk = ['1', '2', '3', '4', '5', '6', '7', '8-14', '15-30', '31plus'];
  return `${scope === 'alle' ? '<p class="warn">Tipp: Oben „Kauf-Link“ wählen – dann zählt nur die Fassung mit Schranke.</p>' : ''}
  <section class="card"><h2>Weg vom ersten Start bis zum Abo</h2><table><thead><tr><th></th><th>Schritt</th><th>Profile</th><th>vom vorigen Schritt</th><th>von allen neuen Profilen</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="muted">Jeder Schritt zählt pro Profil nur einmal, und zwar an dem Tag, an dem er erreicht wird. Profile, die vor dieser Zählung (Version 2.19) angelegt wurden, tauchen erst ab ihrem nächsten Meilenstein auf.</p>
  <div class="two"><div><h3>Nebenwege</h3>${bars([['Konto angelegt', T['weg/konto-angelegt'] || 0], ['Mit Konto angemeldet', T['weg/konto-angemeldet'] || 0], ['Gutschein-Code eingelöst', T['weg/code-eingeloest'] || 0], ['10 Level geschafft', T['weg/a-zehn-level-geschafft'] || 0], ['20 Level geschafft', T['weg/b-zwanzig-level-geschafft'] || 0]])}</div>
  <div><h3>Einstieg</h3>${bars([['Von vorne', T['einstieg/von-vorne'] || 0], ['Einstufung gemacht', T['einstieg/test'] || 0], ...Object.entries(pick(T, /^einstufung-(.+)$/)).map(([k, v]) => ['Einstufung: ' + esc(k), v])])}</div></div></section>
  <section class="card"><h2>Wiederkommen</h2><p class="muted">Wie oft spielen Profile an einem bestimmten Tag nach dem Anlegen wieder? Ohne Geräte-Kennung gezählt, darum eine Näherung: Profile, die in diesem Zeitraum am Tag 1 wieder spielen, geteilt durch die neuen Profile im Zeitraum.</p>${bars(ret)}
  <h3>Wie viele Tage haben aktive Profile schon gespielt?</h3>${bars(tgk.map(k => [k === '31plus' ? 'über 30' : k, tg[k] || 0]), ' Spieltage')}
  <p class="muted">Profile über die Zeit: ${bars([['am 2. Tag oder später wieder da', T['weg/wieder-am-2-tag-oder-spaeter'] || 0], ['nach 7 Tagen noch da', T['weg/nach-7-tagen-noch-da'] || 0], ['nach 30 Tagen noch da', T['weg/nach-30-tagen-noch-da'] || 0]])}</p></section>
  <section class="card"><h2>Kaufseite</h2>${bars([['Kaufseite aufgerufen', T.kaufseite || 0], ['Kaufknopf ohne Konto', T['kaufknopf/ohne-konto'] || 0], ['Kaufknopf mit Konto', T['kaufknopf/mit-konto'] || 0], ['Weiter zu Stripe: Monat', T['kaufklick-monat'] || 0], ['Weiter zu Stripe: Jahr', T['kaufklick-jahr'] || 0]])}</section>`;
}
function viewLevel(T) {
  const rows = levelRows(T), flag = r => (r.st >= 5 && r.q < 50) || r.st >= 10 && (r.ab / r.st >= 0.3 || (r.hit != null && r.hit < 60) || (r.avgSt != null && r.avgSt < 1.5));
  const m = pick(T, /^meister\/(.+)$/), en = pick(T, /^endlos\/(.+)$/), li = pick(T, /^lied\/(.+)$/);
  return `<section class="card"><h2>Level im Detail</h2><p class="muted">Rot: weniger als die Hälfte der Starts endet mit Ergebnis, oder (ab 10 Starts) viele Abbrüche (ab 30 %), wenig Treffer (unter 60 %) oder wenige Sterne (unter 1,5). Trefferquote = Noten beim ersten Versuch richtig. Dauer gemessen vom Start bis zum Ergebnis, Pausen eingeschlossen.</p>
  <div class="scroll"><table class="lvt"><thead><tr><th>Welt</th><th>Level</th><th>Starts</th><th>Beendet</th><th>Abbrüche</th><th>Neustarts</th><th>Ø Sterne</th><th>Sterne 0/1/2/3</th><th>Ø Treffer</th><th>Ø Dauer</th><th>Abbruch nach</th></tr></thead><tbody>${rows.map(r => `<tr class="${flag(r) ? 'low' : ''}"><td>${esc(LV[r.k].worldName)}</td><td>${esc(LV[r.k].title)} <small class="muted">${esc(r.k)}</small></td><td>${r.st}</td><td>${r.dn}</td><td>${r.ab ? `${r.ab} <small>(${pf(r.ab, r.st)})</small>` : 0}</td><td>${r.ns}</td><td>${r.avgSt == null ? '–' : r.avgSt.toFixed(1).replace('.', ',')}</td><td>${r.sv.join(' / ')}</td><td>${r.hit == null ? '–' : Math.round(r.hit) + ' %'}</td><td>${r.dur == null ? '–' : Math.round(r.dur) + ' s'}</td><td>${r.abT == null ? '–' : Math.round(r.abT) + ' s'}</td></tr>`).join('') || '<tr><td colspan="11" class="muted">Noch keine Daten.</td></tr>'}</tbody></table></div></section>
  <div class="two"><section class="card"><h2>Meisterprüfungen</h2>${bars(Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(k.replace(/\//, ' · Krone ')), v]))}</section><section class="card"><h2>Endlos-Modus</h2>${bars(Object.entries(en).map(([k, v]) => [esc(TYPE[k] || k), v]), ' Runden')}</section></div>
  <section class="card"><h2>Lieder</h2>${bars(Object.entries(li).sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(k.replace('/', ' · ')), v]))}</section>`;
}
function viewNoten(T) {
  const tbl = (ins, lab) => { const rows = noteRows(T, ins).filter(r => r.n >= 5).sort((a, b) => b.rate - a.rate); if (!rows.length) return `<section class="card"><h2>${lab}</h2><p class="muted">Noch keine Daten.</p></section>`;
    return `<section class="card"><h2>${lab}: welche Noten am schwersten sind</h2><p class="muted">Sortiert nach dem Anteil falscher Antworten beim ersten Versuch (ab 5 Abfragen). Gilt für alle Spielarten zusammen.</p>${bars(rows.map(r => [`<b>${esc(noteName(r.k))}</b> <small>${nf(r.n)}-mal gefragt</small>`, Math.round(100 * r.rate)]), ' % falsch', 100)}</section>`; };
  return tbl('k', 'Klavier') + tbl('g', 'Gitarre');
}
function viewTechnik(T) {
  const g = re => Object.entries(pick(T, re)).sort((a, b) => b[1] - a[1]);
  const mic = [['Mikrofon erlaubt', T['mikro/erlaubt'] || 0], ['Abgelehnt oder Fehler', T['mikro/abgelehnt-oder-fehler'] || 0], ['Nicht verfügbar (Browser)', T['mikro/nicht-verfuegbar'] || 0], ['Eingestimmt', T['mikro/eingestimmt'] || 0], ['Einstimmen übersprungen', T['mikro/einstimmen-uebersprungen'] || 0], ['Level ohne Mikrofon gestartet', T['mikro/ohne-mikrofon-gestartet'] || 0], ...g(/^mikro\/30s-nichts-gehoert\/(.+)$/).map(([k, v]) => ['30 s nichts gehört: ' + esc(TYPE[k] || k), v])];
  return `<div class="two"><section class="card"><h2>Geräte</h2>${bars(g(/^technik\/geraet\/(.+)$/))}</section><section class="card"><h2>Browser</h2>${bars(g(/^technik\/browser\/(.+)$/))}</section></div>
  <div class="two"><section class="card"><h2>Als App installiert?</h2>${bars(g(/^technik\/installiert\/(.+)$/))}<h3>Hochkant gestartet?</h3>${bars(g(/^technik\/hochkant\/(.+)$/))}</section><section class="card"><h2>Versionen</h2>${bars(g(/^technik\/version\/(.+)$/))}<p class="muted">Ältere Versionen bedeuten: Das Gerät hat das Spiel noch nicht neu geladen.</p></section></div>
  <div class="two"><section class="card"><h2>Mikrofon</h2>${bars(mic)}</section><section class="card"><h2>Eingabe beim Spielen</h2>${bars([['Mit Mikrofon', T['eingabe/mikrofon'] || 0], ['Mit Bildschirm-Tasten', T['eingabe/tasten'] || 0]], ' Level')}<h3>Instrument</h3>${bars(g(/^kontext\/instrument\/(.+)$/))}<h3>Spielart</h3>${bars(g(/^kontext\/spielart\/(.+)$/))}<h3>Mit Konto?</h3>${bars(g(/^kontext\/konto\/(.+)$/))}</section></div>`;
}
function viewProbleme(T) {
  const P = data.problems || [], rep = (data.feedback || []).filter(f => f.kind === 'problem');
  return `<section class="card"><h2>Abstürze im Spiel</h2><p class="muted">Technische Fehlermeldungen, automatisch gemeldet (höchstens 5 pro Aufruf). Gleiche Meldungen werden zusammengezählt.</p>
  ${P.length ? `<div class="scroll"><table><thead><tr><th>Anzahl</th><th>Meldung</th><th>Version</th><th>Gerät · Ort · Fassung</th><th>Zeitraum</th></tr></thead><tbody>${P.map(p => `<tr><td><b>${p.n}</b></td><td><code>${esc(p.msg)}</code></td><td>${esc(p.ver)}</td><td>${esc(p.info)}</td><td>${day(p.first)}${p.last !== p.first ? ' – ' + day(p.last) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="ok">Keine Abstürze gemeldet.</p>'}</section>
  ${dayChart('Abstürze pro Tag', series(/^problem\//), '')}
  <section class="card"><h2>Von Kindern gemeldete Probleme (${rep.length})</h2>${bars(countList(rep, 'issues'))}<p class="muted">Die Texte stehen im Reiter „Feedback“ (Filter „Probleme“).</p></section>`;
}
const countList = (list, key) => { const c = {}; for (const x of list) for (const w of x[key] || []) c[w] = (c[w] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => [esc(k), v]); };
function viewFeedback() {
  const F = data.feedback || [], rated = F.filter(f => f.kind === 'feedback' && f.stars), avg = rated.length ? rated.reduce((a, f) => a + f.stars, 0) / rated.length : 0, dist = [5, 4, 3, 2, 1].map(s => [s + ' ★', rated.filter(f => f.stars === s).length]);
  const shown = F.filter(f => fbFilter === 'alle' || (fbFilter === 'text' && f.text) || (fbFilter === 'problem' && f.kind === 'problem') || (fbFilter === 'offen' && !f.done) || (fbFilter === 'schlecht' && f.stars && f.stars <= 2));
  const wl = data.wishes || WISHES, M = m => [m.version, m.fassung, m.geraet, m.browser, m.instrument, m.level ? 'Level ' + m.level : '', m.tage ? 'Tage ' + m.tage : '', m.konto ? 'mit Konto' : '', m.vollversion ? 'Vollversion' : '', m.eingabe, m.installiert ? 'installiert' : '', m.wo ? 'bei ' + m.wo : ''].filter(Boolean).map(esc).join(' · ');
  return `<section class="tiles"><div><b>${rated.length ? avg.toFixed(1).replace('.', ',') : '–'}</b>Ø Sterne (${rated.length} Bewertungen)</div><div><b>${F.filter(f => f.text).length}</b>mit Text</div><div><b>${F.filter(f => f.kind === 'problem').length}</b>Problem-Meldungen</div><div><b>${F.filter(f => !f.done).length}</b>noch offen</div></section>
  <div class="two"><section class="card"><h2>Sterne</h2>${bars(dist, '', Math.max(1, ...dist.map(d => d[1])))}</section><section class="card"><h2>Wünsche</h2>${bars(countList(F, 'wishes'))}</section></div>
  <div class="two"><section class="card"><h2>Was stört</h2>${bars(countList(F.filter(f => f.kind === 'feedback'), 'issues'))}</section>
  <section class="card"><h2>Wunschliste im Spiel</h2><p class="muted">Diese Wünsche können Kinder im Spiel antippen – eine Zeile pro Wunsch, höchstens 12. So kannst du gezielt abfragen, was als Nächstes gebaut werden soll.</p><textarea id="wl" rows="8">${esc(wl.join('\n'))}</textarea><p><button id="wls">Speichern</button> <button id="wld" class="quiet">Standard wiederherstellen</button> <span id="wlm" class="ok"></span></p></section></div>
  <section class="card"><h2>Alle Rückmeldungen</h2><div class="ctl">${[['alle', 'Alle'], ['offen', 'Offen'], ['text', 'Mit Text'], ['problem', 'Probleme'], ['schlecht', '1–2 Sterne']].map(([k, l]) => `<button class="${fbFilter === k ? '' : 'quiet'}" data-fbf="${k}">${l}</button>`).join('')}</div>
  ${shown.length ? shown.map(f => `<div class="fb ${f.done ? 'done' : ''}"><div class="fbh"><b>${f.kind === 'problem' ? '⚠ Problem' : f.stars ? '★'.repeat(f.stars) + '<span class="off">' + '★'.repeat(5 - f.stars) + '</span>' : 'ohne Sterne'}</b><span class="muted">${new Date(f.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</span><span><button class="quiet sm" data-fbdone="${f.id}" data-v="${f.done ? 0 : 1}">${f.done ? 'wieder öffnen' : 'erledigt'}</button> <button class="danger sm" data-fbdel="${f.id}">löschen</button></span></div>
    ${(f.wishes || []).length ? `<p><small>Wünscht sich:</small> ${f.wishes.map(w => `<span class="tag">${esc(w)}</span>`).join(' ')}</p>` : ''}${(f.issues || []).length ? `<p><small>${f.kind === 'problem' ? 'Problem:' : 'Stört:'}</small> ${f.issues.map(w => `<span class="tag red">${esc(w)}</span>`).join(' ')}</p>` : ''}${f.text ? `<p class="fbt">${esc(f.text)}</p>` : ''}<p class="muted">${M(f.meta || {})}</p></div>`).join('') : '<p class="muted">Keine Rückmeldungen in diesem Zeitraum.</p>'}</section>`;
}
function viewKonten() {
  const U = data.users;
  return `<section class="card" id="codes">${codesInner()}</section>
  <section class="card"><h2>Schülerinnen und Schüler mit Konto</h2><input id="find" placeholder="Suchen …" autocomplete="off"><table class="users"><thead><tr><th>Name</th><th>Zuletzt</th><th>Min. (7 Tage)</th><th>Min. gesamt</th><th>Sterne</th><th>Level</th><th>Sichere Noten</th><th>Training</th></tr></thead><tbody id="ub"></tbody></table>${U.length ? '' : '<p class="muted">Noch hat niemand ein Konto angelegt.</p>'}</section>`;
}
function csv(rows) { return '﻿' + rows.map(r => r.map(c => { const s = String(c == null ? '' : c); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\n'); }
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function render() {
  const T = totalsOf(), views = { ueberblick: () => viewUeberblick(T), weg: () => viewWeg(T), level: () => viewLevel(T), noten: () => viewNoten(T), technik: () => viewTechnik(T), probleme: () => viewProbleme(T), feedback: viewFeedback, konten: viewKonten };
  if (!views[tab]) tab = 'ueberblick';
  app.innerHTML = `<header><h1>Notenbrücke · Auswertung</h1><div class="ctl"><label>Zeitraum <select id="days">${[7, 30, 90, 365].map(d => `<option value="${d}" ${d === days ? 'selected' : ''}>${d === 365 ? '1 Jahr' : d + ' Tage'}</option>`).join('')}</select></label>
    <label>Fassung <select id="scope"><option value="alle">beide</option><option value="test" ${scope === 'test' ? 'selected' : ''}>Test-Link</option><option value="kauf" ${scope === 'kauf' ? 'selected' : ''}>Kauf-Link</option></select></label><button id="reload">Aktualisieren</button><button id="csv" class="quiet">Zahlen als CSV</button><button id="csvf" class="quiet">Feedback als CSV</button><button id="out" class="quiet">Abmelden</button></div></header>
  <nav class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}${k === 'feedback' && (data.feedback || []).some(f => !f.done) ? ` <span class="badge">${(data.feedback || []).filter(f => !f.done).length}</span>` : ''}${k === 'probleme' && (data.problems || []).length ? ` <span class="badge">${(data.problems || []).length}</span>` : ''}</button>`).join('')}</nav>
  <div id="view">${views[tab]()}</div>`;
  $('days').onchange = e => { days = +e.target.value; load(); }; $('scope').onchange = e => { scope = e.target.value; render(); }; $('reload').onclick = load; $('out').onclick = () => { token = ''; sessionStorage.removeItem('nbLehrer'); loginView(); };
  document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; sessionStorage.setItem('nbTab', tab); render(); window.scrollTo(0, 0); }; });
  $('csv').onclick = () => download(`notenbruecke-zahlen-${days}-tage.csv`, csv([['Fassung', 'Ereignis', 'Anzahl'], ...(data.totals || []).map(s => [s.ev.split('/')[0], s.ev.replace(/^(test|kauf)\//, ''), s.n]).sort((a, b) => a[1].localeCompare(b[1]))]));
  $('csvf').onclick = () => download(`notenbruecke-feedback-${days}-tage.csv`, csv([['Zeit', 'Art', 'Sterne', 'Wünsche', 'Stört / Problem', 'Text', 'Version', 'Fassung', 'Gerät', 'Browser', 'Instrument', 'Level', 'Tage', 'Konto', 'Vollversion', 'Ort', 'erledigt'], ...(data.feedback || []).map(f => { const m = f.meta || {}; return [new Date(f.at).toLocaleString('de-DE'), f.kind, f.stars || '', (f.wishes || []).join(', '), (f.issues || []).join(', '), f.text, m.version, m.fassung, m.geraet, m.browser, m.instrument, m.level, m.tage, m.konto ? 'ja' : '', m.vollversion ? 'ja' : '', m.wo, f.done ? 'ja' : '']; })]));
  if (tab === 'konten') { $('find').oninput = () => userRows($('find').value); userRows(''); bindCodes(); }
  if (tab === 'feedback') {
    document.querySelectorAll('[data-fbf]').forEach(b => { b.onclick = () => { fbFilter = b.dataset.fbf; render(); }; });
    document.querySelectorAll('[data-fbdone]').forEach(b => { b.onclick = async () => { const r = await call('/api/teacher/feedback/' + b.dataset.fbdone, { body: { done: b.dataset.v === '1' } }); if (r.ok) { const f = data.feedback.find(x => x.id === +b.dataset.fbdone); if (f) f.done = b.dataset.v === '1' ? 1 : 0; render(); } }; });
    document.querySelectorAll('[data-fbdel]').forEach(b => { b.onclick = async () => { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'sicher?'; return; } const r = await call('/api/teacher/feedback/' + b.dataset.fbdel, { method: 'DELETE' }); if (r.ok) { data.feedback = data.feedback.filter(x => x.id !== +b.dataset.fbdel); render(); } }; });
    const saveW = async list => { const r = await call('/api/teacher/wishes', { body: { wishes: list } }); $('wlm').textContent = r.ok ? 'Gespeichert – gilt ab dem nächsten Öffnen im Spiel.' : r.error || 'Fehler.'; if (r.ok) data.wishes = r.wishes; };
    $('wls').onclick = () => saveW($('wl').value.split('\n').map(x => x.trim()).filter(Boolean)); $('wld').onclick = async () => { await saveW([]); render(); };
  }
}
function userRows(q) {
  const ql = q.trim().toLowerCase(), U = data.users.filter(u => !ql || u.name.toLowerCase().includes(ql) || (u.email || '').toLowerCase().includes(ql));
  $('ub').innerHTML = U.map(u => { const s = u.summary || {}; return `<tr class="urow" data-id="${u.id}" tabindex="0"><td><b>${esc(u.name)}</b>${u.access > Date.now() ? ` <small title="Zugang zur Vollversion">🔓 bis ${day(u.access)}</small>` : ''}${u.email ? `<br><small>${esc(u.email)}</small>` : ''}</td><td>${rel(u.seen)}</td><td>${s.minutesWeek || 0}</td><td>${s.minutesTotal || 0}</td><td>${s.stars || 0}</td><td>${s.levels || 0}</td><td>${s.sure || 0} / ${s.seenNotes || 0}</td><td>${s.trainBest ? s.trainBest + ' /min' : '–'}</td></tr>${open === u.id ? `<tr class="detail"><td colspan="8">${detail(u)}</td></tr>` : ''}`; }).join('');
  document.querySelectorAll('.urow').forEach(r => { const f = () => { open = open === +r.dataset.id ? null : +r.dataset.id; userRows($('find').value); }; r.onclick = f; r.onkeydown = e => { if (e.key === 'Enter') f(); }; });
  const u = data.users.find(x => x.id === open); if (!u || !$('rp')) return;
  document.querySelectorAll('.acc').forEach(b => { b.onclick = async e => { e.stopPropagation(); const r = await call(`/api/teacher/user/${u.id}/access`, { body: { days: +b.dataset.d } }); if (!r.ok) return ($('amsg').textContent = r.error || 'Das hat nicht geklappt.'); u.access = r.until; userRows($('find').value); }; });
  $('rp').onsubmit = async e => { e.preventDefault(); const pw = $('rpw').value; const r = await call(`/api/teacher/user/${u.id}/password`, { body: { password: pw } }); $('rmsg').textContent = r.ok ? `Neues Passwort für ${u.name}: „${pw}“ – bitte weitergeben. Andere Geräte müssen sich neu anmelden.` : r.error || 'Fehler.'; $('rmsg').className = r.ok ? 'ok' : 'warn'; };
  $('del').onclick = async () => { if ($('del').dataset.sure !== '1') { $('del').dataset.sure = '1'; $('del').textContent = `Wirklich „${u.name}“ endgültig löschen? Nochmal klicken`; return; } const r = await call(`/api/teacher/user/${u.id}`, { method: 'DELETE' }); if (r.ok) { open = null; load(); } };
}
function detail(u) {
  const s = u.summary || {}, ls = s.levelStars || {};
  return `<div class="det"><div><h3>Fortschritt</h3><p>Angelegt am ${day(u.created)} · an ${s.daysPlayed || 0} Tagen gespielt · zuletzt ${s.lastDay ? day(s.lastDay) : '–'} · ${s.creatures || 0} Notenwesen · Spielart: ${s.mode === 'profi' ? 'Profi' : 'Abenteuer'}${s.instr === 'gitarre' ? ' · Instrument: Gitarre' : ''}</p>
    ${[SETS.klavier, SETS.gitarre].filter((set, si) => si === 0 ? set.levels.some(l => ls[l.id]) || !SETS.gitarre.levels.some(l => ls[l.id]) : set.levels.some(l => ls[l.id])).map(set => set.worlds.map((w, wi) => `<p class="wl"><b>${set === SETS.gitarre ? 'Gitarre · ' : ''}${esc(w.short)}</b> ${set.levels.filter(l => l.world === wi).map(l => `<span class="lv s${ls[l.id] || 0}" title="${esc(l.title)}: ${ls[l.id] || 0} Sterne">${'★'.repeat(ls[l.id] || 0) || '·'}</span>`).join('')}</p>`).join('')).join('')}</div>
    <div><h3>Zugang zur Vollversion</h3><p>${u.access > Date.now() ? `Frei bis ${day(u.access)}` : 'Kein Zugang: nur die freien Level'}</p><p><button class="acc" data-d="30">+30 Tage</button> <button class="acc" data-d="90">+90 Tage</button> <button class="acc" data-d="365">+1 Jahr</button> <button class="acc" data-d="0">Entziehen</button></p><p id="amsg"></p></div>
    <div><h3>Passwort zurücksetzen</h3><form id="rp"><input id="rpw" minlength="6" maxlength="100" required placeholder="Neues Passwort (mind. 6 Zeichen)" autocomplete="off"><button>Setzen</button></form><p id="rmsg"></p><h3>Konto löschen</h3><button id="del" class="danger">Konto löschen</button></div></div>`;
}
token ? load() : loginView();
