// Kauf-Fassung: Schranke nach 5 gespielten Leveln (egal auf welcher Stufe), nur Abo, Zugang per Konto-Code (Server wird nachgestellt).
import { chromium } from 'playwright'; import path from 'node:path'; const errors = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
const wait = ms => page.waitForTimeout(ms), act = async a => { await page.click(`#screen [data-act="${a}"]`); await wait(80); };
let fails = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
// Server nachstellen: Code ABCD-2345 gibt 30 Tage, alles andere ist falsch.
const server = { until: 0 }; await page.route('**/api/**', async route => { const u = new URL(route.request().url()), body = route.request().postData() ? JSON.parse(route.request().postData()) : {}, j = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
  if (u.pathname === '/api/access') return j({ until: server.until }); if (u.pathname === '/api/event') return j({ ok: true });
  if (u.pathname === '/api/redeem') { if (String(body.code).replace(/\W/g, '').toUpperCase() !== 'ABCD2345') return j({ error: 'Diesen Code gibt es nicht. Bitte prüfe die Schreibweise.' }, 400); server.until = Date.now() + 30 * 864e5; return j({ until: server.until, days: 30 }); }
  return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); });
await page.goto('file://' + path.resolve('dist/shop/index.html')); await wait(500); await act('go'); await page.fill('#pname', 'Lena'); await act('ok'); await act('skip'); await wait(150);
const st = () => page.evaluate(() => ({ lic: __nb.licensed, free: __nb.freeLeft, l1: __nb.locked(__levels[0]), l9: __nb.locked(__levels.find(l => l.id === 'h9')) }));
let s = await st(); ok(!s.lic && s.free === 5 && !s.l1 && s.l9, 'Neues Profil: 5 freie Level (h1–h5), h9 gesperrt');
const lk = id => page.evaluate(id => __nb.locked(__levels.find(l => l.id === id)), id);
ok(!(await lk('h5')) && (await lk('h6')), 'Frei sind genau h1–h5, h6 ist gesperrt');
// Einstieg auf hoher Stufe (Einstufung übersprungen) öffnet nichts zusätzlich
await page.evaluate(() => { for (const id of ['h6', 'h7', 'h8']) __nb.profile.levels[id] = { stars: 2 }; }); ok(await lk('h9') && await lk('h7'), 'Übersprungene/gespielte höhere Level öffnen nichts');
await page.evaluate(() => { for (const id of ['h6', 'h7', 'h8']) delete __nb.profile.levels[id]; for (const id of ['h1', 'h2', 'h3', 'h4', 'h5']) __nb.profile.levels[id] = { stars: 2 }; __nb.save(); }); await wait(100);
ok(await lk('h10') && !(await lk('h5')) && (await st()).free === 0, 'Nach den 5 Probe-Leveln: neues Level gesperrt, gespielte bleiben offen');
await page.evaluate(() => __screens.levelCard(__nb, __levels.find(l => l.id === 'h10'))); await wait(150);
const txt = await page.textContent('#screen'); ok(!!(await page.$('.offers')) && txt.includes('Monat') && txt.includes('Jahr') && !txt.includes('Einmalkauf') && txt.includes('4,99'), 'Kaufseite: Monat und Jahr, kein Einmalkauf'); await page.screenshot({ path: 'shots/s1-kaufseite.png' });
// Code ohne Konto
await page.evaluate(() => { const b = document.getElementById('codeBox'); if (b) b.hidden = false; }); await page.fill('#keyIn', ''); await act('key'); await wait(100); ok((await page.textContent('#kerr')).includes('Code'), 'Leere Eingabe wird abgefangen');
await page.fill('#keyIn', 'ABCD-2345'); await act('key'); await wait(200); ok((await page.textContent('#screen')).includes('Ein Code gehört zu einem Konto'), 'Code ohne Konto: führt zum Konto anlegen/anmelden');
// Mit Konto: falscher und richtiger Code
await page.evaluate(() => { __nb.profile.acct = { name: 'Lena', token: 'tok', rev: 1, dirty: false, at: Date.now() }; __nb.save(); __screens.paywall(__nb, null); }); await wait(150);
await page.evaluate(() => { const b = document.getElementById('codeBox'); if (b) b.hidden = false; }); await page.fill('#keyIn', 'ZZZZ-ZZZZ'); await act('key'); await wait(200); ok((await page.textContent('#kerr')).includes('gibt es nicht') && !(await st()).lic, 'Falscher Code abgelehnt, weiter gesperrt');
await page.evaluate(() => { const b = document.getElementById('codeBox'); if (b) b.hidden = false; }); await page.fill('#keyIn', ' abcd 2345 '); await act('key'); await wait(300); s = await st(); ok(s.lic, 'Richtiger Code (Schreibweise egal) schaltet frei'); ok((await page.textContent('#screen')).includes('Dein Zugang gilt bis'), 'Meldung nennt das Enddatum'); await page.screenshot({ path: 'shots/s2-freigeschaltet.png' });
ok(!(await page.evaluate(() => __nb.locked(__levels.find(l => l.id === 'h10')))), 'Mit Zugang ist h10 offen');
// Zugang bleibt nach Neuladen, läuft ab, wird beim Start vom Server aufgefrischt
await page.reload(); await wait(700); ok(await page.evaluate(() => __nb.licensed), 'Zugang bleibt nach Neuladen');
await page.evaluate(() => { __nb.profile.acct.until = Date.now() - 1000; __nb.save(); }); ok(!(await st()).lic && await page.evaluate(() => __nb.locked(__levels.find(l => l.id === 'h10'))), 'Abgelaufener Zugang sperrt wieder');
await page.evaluate(() => __screens.settings(__nb)); await wait(150); ok((await page.textContent('#screen')).includes('Noch nicht freigeschaltet'), 'Einstellungen zeigen den Stand');
// Ein neues Profil (oder gelöschte Browserdaten) bekommt keine anderen Level frei.
{ const r = await page.evaluate(() => { const st = __nb.state, old = st.current; st.profiles.push({ id: 'neu12345', name: 'Max', hero: 0, mode: 'abenteuer', levels: {}, notes: {}, conf: {}, creatures: [], days: {}, a4: 440, keys: false, unlockAll: false, regenBest: 0, seenIntro: true }); st.current = 'neu12345';
    const res = { free: __nb.freeLeft, h6: __nb.locked(__levels.find(l => l.id === 'h6')), h1: __nb.locked(__levels.find(l => l.id === 'h1')), h5: __nb.locked(__levels.find(l => l.id === 'h5')) }; st.current = old; return res; });
  ok(r.free === 5 && !r.h1 && !r.h5 && (await lk('h6')), 'Neues Profil: wieder nur dieselben 5 Level (Browserdaten löschen bringt nichts Neues)'); }
ok(errors.length === 0, 'keine Konsolenfehler ' + errors.join(' | ')); await browser.close(); console.log(fails ? fails + ' Fehler' : 'alles gut'); process.exit(fails ? 1 : 0);
