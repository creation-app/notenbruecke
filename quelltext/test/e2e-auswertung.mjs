// Auswertung und Feedback gegen den lokalen Server: Kind spielt in der Kauf-Fassung, die Zahlen landen anonym auf dem Server,
// Feedback und Problem-Meldung kommen an, Abstürze werden gesammelt, die Auswertungsseite zeigt alles in ihren Reitern.
import { chromium } from 'playwright'; import path from 'node:path'; import fs from 'node:fs';
const API = process.env.API || 'http://localhost:8787', T = Date.now().toString(36).slice(-5), errors = []; const ok = (c, m) => { if (!c) { errors.push(m); console.log('FEHLER', m); } };
fs.mkdirSync('shots', { recursive: true }); const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const device = async (vp = { width: 1180, height: 820 }, file = 'dist/shop/index.html') => { const touch = vp.width < 1000; const ctx = await browser.newContext({ viewport: vp, isMobile: touch, hasTouch: touch }); await ctx.addInitScript(a => { window.NB_API = a; }, API); const page = await ctx.newPage();
  page.on('pageerror', e => { if (!/Testabsturz/.test(e.message)) { errors.push('pageerror: ' + e.message); console.log('pageerror', e.message); } }); await page.goto('file://' + path.resolve(file)); await page.waitForTimeout(500); return page; };
const act = (page, a) => page.click(`#screen [data-act="${a}"]`); const wait = (page, ms) => page.waitForTimeout(ms); const txt = page => page.textContent('#screen'); const shown = page => page.evaluate(() => !document.getElementById('screen').hidden);
const teacher = async () => { const t = (await (await fetch(API + '/api/teacher/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'lehrer-test-123' }) })).json()).token; return { t, o: await (await fetch(API + '/api/teacher/overview?days=7', { headers: { Authorization: 'Bearer ' + t } })).json() }; };
const midi = page => page.evaluate(() => { const t = __nb.scene.target; return 60 + Math.floor(t.step / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][((t.step % 7) + 7) % 7] + t.alt; });
async function playJump(page, wrong = 0) { for (let g = 0; g < 400 && !(await shown(page)); g++) { if (await page.evaluate(() => __nb.scene.phase === 'listen')) { const m = await midi(page); if (wrong > 0) { wrong--; await page.evaluate(m => __nb.keyTap(m + 2), m); await wait(page, 700); continue; } await page.evaluate(m => __nb.keyTap(m), m); } await wait(page, 110); } }
const before = (await teacher()).o.totals.filter(s => s.ev.startsWith('kauf/')).reduce((o, s) => (o[s.ev] = s.n, o), {});
const delta = (o, ev) => ((o.totals.find(s => s.ev === ev) || {}).n || 0) - (before[ev] || 0);

// ---------- Ein neues Kind spielt ----------
const A = await device(); await act(A, 'go'); await A.fill('#pname', 'Zähl' + T.slice(0, 3)); await act(A, 'ok'); for (let i = 0; i < 8 && await A.$('#screen .story'); i++) await act(A, 'next');
await act(A, 'new'); await wait(A, 300); for (let i = 0; i < 6 && await A.$('#screen .story'); i++) await act(A, 'next');
ok(await A.evaluate(() => { const p = __nb.profile; return !!p.created && !!p.ev['1-profil-angelegt'] && !!p.ev['2-einstieg-gewaehlt']; }), 'Meilensteine im Profil vermerkt');
await A.evaluate(() => { __nb.profile.keys = true; __nb.save(); __screens.map(__nb, 0); }); await wait(A, 200);
await A.click('#screen [data-id="h1"]'); await act(A, 'go'); await wait(A, 600); await playJump(A, 1); await wait(A, 500); ok((await txt(A)).includes('Beim ersten Versuch richtig'), 'Level 1 geschafft');
await act(A, 'map'); await A.click('#screen [data-id="h2"]'); await act(A, 'go'); await wait(A, 1500); await A.click('#pauseBtn'); await wait(A, 200); await act(A, 'map'); await wait(A, 200); // Level 2 abgebrochen
await A.click('#screen [data-id="h2"]'); await act(A, 'go'); await wait(A, 800); await A.click('#pauseBtn'); await act(A, 'again'); await wait(A, 600); await A.click('#pauseBtn');
ok((await txt(A)).includes('Problem melden'), 'Pausenmenü: Problem melden'); await act(A, 'problem'); await wait(A, 200); ok((await txt(A)).includes('Was ist passiert?'), 'Problem-Bildschirm');
await act(A, 'send'); ok((await A.textContent('#fbErr')).includes('Tippe an'), 'leere Meldung geht nicht'); await A.click('#screen [data-act="iss"][data-i="0"]'); await A.fill('#fbText', 'Mikro hört das tiefe c nicht ' + T); await A.screenshot({ path: 'shots/a1-problem.png' });
await act(A, 'send'); await A.waitForFunction(() => /Danke/.test(document.getElementById('screen').textContent), null, { timeout: 8000 }); await act(A, 'ok'); await wait(A, 200); ok((await txt(A)).includes('Pause'), 'nach der Meldung zurück ins Pausenmenü'); await act(A, 'map'); await wait(A, 200);
// Feedback über die Einstellungen
await act(A, 'set'); ok((await txt(A)).includes('Feedback und Wünsche'), 'Einstellungen: Feedback-Bereich'); await act(A, 'fb'); await A.waitForSelector('#fbText');
const wishes0 = await A.$$eval('#screen [data-act="wish"]', b => b.map(x => x.textContent)); ok(wishes0.includes('Mehr Lieder') && wishes0.length === 8, 'Standard-Wünsche: ' + wishes0.join(', '));
await A.click('#screen [data-act="star"][data-v="4"]'); await A.click('#screen [data-act="wish"][data-i="0"]'); await A.click('#screen [data-act="wish"][data-i="3"]'); await A.click('#screen [data-act="iss"][data-i="2"]'); await A.fill('#fbText', 'Super! Bitte mehr Weihnachtslieder ' + T);
ok(await A.$eval('#screen [data-act="star"][data-v="4"]', b => b.getAttribute('aria-checked') === 'true'), '4 Sterne gewählt'); ok((await A.$$('#screen .chip2.sel')).length === 3, 'drei Knöpfe gewählt'); await A.screenshot({ path: 'shots/a2-feedback.png' });
await act(A, 'send'); await A.waitForFunction(() => /Danke/.test(document.getElementById('screen').textContent), null, { timeout: 8000 }); await act(A, 'ok'); ok((await txt(A)).includes('Einstellungen'), 'nach dem Feedback zurück');
ok(await A.evaluate(() => __nb.profile.fb && __nb.profile.fb.given > 0), 'Feedback im Profil vermerkt');
// Absturz
await A.evaluate(t => setTimeout(() => { throw new Error('Testabsturz ' + t); }), T); await wait(A, 300); await A.evaluate(() => __flush()); await wait(A, 800);

// ---------- Leiste auf der Karte: erst nach ein paar Spieltagen, einmal ----------
const B = await device({ width: 393, height: 852 }); await act(B, 'go'); await B.fill('#pname', 'Leiste'); await act(B, 'ok'); await act(B, 'skip'); await act(B, 'new'); await act(B, 'skip'); await wait(B, 200);
await B.evaluate(() => { __screens.map(__nb, 0); }); await wait(B, 200); ok(!(await B.$('.fbbar')), 'neues Profil: keine Frage auf der Karte');
await B.evaluate(() => { const p = __nb.profile; p.days = { '2026-11-01': 300, '2026-11-02': 200, '2026-11-05': 90 }; for (const id of ['h1', 'h2', 'h3', 'h4']) p.levels[id] = { stars: 2 }; __nb.save(); __screens.map(__nb, 0); }); await wait(B, 200);
ok(await B.$('.fbbar'), 'nach 3 Spieltagen und 4 Leveln: Frage auf der Karte'); await B.screenshot({ path: 'shots/a3-leiste-handy.png' });
ok(await B.evaluate(() => { const r = document.querySelector('.fbbar').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }), 'Leiste passt aufs Handy');
await B.click('.fbbar [data-act="fbstar"][data-v="5"]'); await wait(B, 300); ok(await B.$eval('#screen [data-act="star"][data-v="5"]', b => b.getAttribute('aria-checked') === 'true'), 'Stern aus der Leiste ist übernommen'); await B.screenshot({ path: 'shots/a4-feedback-handy.png' });
ok(await B.evaluate(() => { const sh = document.querySelector('#screen .sheet').getBoundingClientRect(); return [...document.querySelectorAll('#screen .fbs, #screen .chip2, #fbText')].every(n => { const q = n.getBoundingClientRect(); return q.left >= sh.left - 1 && q.right <= sh.right + 1; }); }), 'Feedback auf dem Handy: nichts ragt seitlich heraus');
await act(B, 'back'); await wait(B, 200); ok(!(await B.$('.fbbar')), 'nach dem Antippen keine Frage mehr'); await B.evaluate(() => { __nb.profile.fb = {}; __screens.map(__nb, 0); }); await B.click('.fbbar [data-act="fbno"]'); await wait(B, 200); ok(!(await B.$('.fbbar')) && await B.evaluate(() => __nb.profile.fb.asked > 0), '× schließt die Frage für 45 Tage');
const Q = await device({ width: 844, height: 390 }); await act(Q, 'go'); await Q.fill('#pname', 'Quer'); await act(Q, 'ok'); await act(Q, 'skip'); await act(Q, 'new'); await act(Q, 'skip'); await Q.evaluate(() => __screens.settings(__nb)); await wait(Q, 200); await act(Q, 'fb'); await Q.waitForSelector('#fbText'); await Q.screenshot({ path: 'shots/a5-feedback-quer.png' });
ok(await Q.evaluate(() => { const sb = document.querySelector('#screen .sbody') || document.querySelector('#screen .sheet'); sb.scrollTop = 99999; const b = document.querySelector('#screen [data-act="send"]').getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.top >= 0; }), 'Handy quer: „Abschicken“ erreichbar');

// ---------- Was auf dem Server ankommt ----------
await A.evaluate(() => __flush()); await wait(A, 1500); const { t: tok, o } = await teacher();
for (const ev of ['weg/1-profil-angelegt', 'weg/2-einstieg-gewaehlt', 'weg/3-erstes-level-gestartet', 'weg/4-erstes-level-geschafft', 'levelstart/h1', 'level/h1', 'abbruch/h2', 'neustart/h2', 'tag/aktiv', 'tag/d0', 'tage-gespielt/1', 'eingabe/tasten', 'einstieg/von-vorne', 'feedback/gesendet/feedback', 'feedback/gesendet/problem', 'problem/absturz', 'note/k/c1/ok'])
  ok(delta(o, 'kauf/' + ev) >= 1, 'gezählt: ' + ev);
ok(delta(o, 'kauf/weg/1-profil-angelegt') >= 1 && delta(o, 'kauf/weg/1-profil-angelegt') <= 4, 'Profil-Meilenstein nicht mehrfach je Profil');
ok(o.totals.some(s => /^kauf\/note\/k\/[a-h]\w*\/falsch$/.test(s.ev)), 'falsche Note gezählt'); ok(o.totals.some(s => /^kauf\/sterne\/h1\/[0-3]$/.test(s.ev)) && delta(o, 'kauf/quote-anzahl/h1') >= 1 && delta(o, 'kauf/dauer/h1') >= 1, 'Sterne, Trefferquote und Dauer für Level 1');
ok(o.totals.some(s => /^kauf\/technik\/geraet\//.test(s.ev)) && o.totals.some(s => /^kauf\/technik\/version\/2\./.test(s.ev)), 'Gerät und Version');
ok(!o.totals.some(s => /Zähl|Leiste|Quer/.test(s.ev)), 'keine Namen in den Zahlen');
const crash = o.problems.find(p => p.msg.includes('Testabsturz ' + T)); ok(crash && crash.ver.startsWith('2.') && /kauf/.test(crash.info), 'Absturz gemeldet: ' + JSON.stringify(crash));
const fb = o.feedback.find(f => f.text.includes('Weihnachtslieder ' + T)); ok(fb && fb.stars === 4 && fb.wishes.includes('Mehr Lieder') && fb.wishes.includes('Rhythmus üben') && fb.issues.includes('Mikrofon hört nicht richtig'), 'Feedback angekommen: ' + JSON.stringify(fb));
ok(fb && fb.meta.fassung === 'kauf' && fb.meta.instrument === 'klavier' && fb.meta.level === '≤2' && !('name' in fb.meta), 'Feedback mit groben Angaben, ohne Namen: ' + JSON.stringify(fb && fb.meta));
const pr = o.feedback.find(f => f.text.includes('tiefe c nicht ' + T)); ok(pr && pr.kind === 'problem' && pr.issues[0] === 'Mikrofon hört nicht oder falsch' && /^jump\/h2$/.test(pr.meta.wo || ''), 'Problem-Meldung mit Ort: ' + JSON.stringify(pr));

// ---------- Auswertungsseite ----------
const L = await device({ width: 1280, height: 900 }, 'dist/lehrer/index.html'); await L.fill('#lpw', 'lehrer-test-123'); await L.click('#lf button'); await L.waitForSelector('nav.tabs'); await L.selectOption('#days', '7'); await L.waitForSelector('nav.tabs'); await L.selectOption('#scope', 'kauf'); await wait(L, 200);
const tabs = await L.$$eval('[data-tab]', b => b.map(x => x.dataset.tab)); ok(tabs.join() === 'ueberblick,weg,level,noten,technik,probleme,feedback,konten', 'acht Reiter');
for (const tb of tabs) { await L.click(`[data-tab="${tb}"]`); await wait(L, 200); await L.screenshot({ path: `shots/a6-${tb}.png`, fullPage: true }); ok(await L.evaluate(() => document.getElementById('view').textContent.length > 80), 'Reiter gefüllt: ' + tb); }
await L.click('[data-tab="weg"]'); const weg = await L.textContent('#view'); ok(weg.includes('Erstes Level geschafft') && weg.includes('Wiederkommen'), 'Weg zum Kauf und Wiederkommen');
await L.click('[data-tab="level"]'); const lv = await L.textContent('#view'); ok(lv.includes('Die ersten Töne') && lv.includes('Dreiklang'), 'Level-Tabelle');
await L.click('[data-tab="noten"]'); ok(/[a-h]¹/.test(await L.textContent('#view')), 'Noten mit Oktavstrich: ' + (await L.textContent('#view')).slice(0, 200));
await L.click('[data-tab="probleme"]'); ok((await L.textContent('#view')).includes('Testabsturz ' + T), 'Absturz in der Liste');
await L.click('[data-tab="feedback"]'); ok((await L.textContent('#view')).includes('Weihnachtslieder ' + T), 'Feedback-Text sichtbar'); ok((await L.textContent('#view')).includes('Mehr Lieder'), 'Wünsche gezählt');
const card = await L.$(`.fb:has-text("Weihnachtslieder ${T}")`); await (await card.$('[data-fbdone]')).click(); await wait(L, 400); ok(await L.$(`.fb.done:has-text("Weihnachtslieder ${T}")`), 'als erledigt markiert');
await L.click('[data-fbf="text"]'); await wait(L, 100); ok((await L.$$('.fb')).length >= 2, 'Filter mit Text');
await L.fill('#wl', 'Duett mit Eltern ' + T + '\nMehr Tiere\n'); await L.click('#wls'); await wait(L, 400); ok((await L.textContent('#wlm')).includes('Gespeichert'), 'Wunschliste gespeichert');
const C = await device(); await act(C, 'go'); await C.fill('#pname', 'Neu'); await act(C, 'ok'); await act(C, 'skip'); await act(C, 'new'); await act(C, 'skip'); await C.evaluate(() => __screens.settings(__nb)); await act(C, 'fb'); await C.waitForSelector('#fbText');
ok((await C.$$eval('#screen [data-act="wish"]', b => b.map(x => x.textContent))).join() === `Duett mit Eltern ${T},Mehr Tiere`, 'neue Wunschliste im Spiel');
await L.click('#wld'); await wait(L, 400);
const [dl] = await Promise.all([L.waitForEvent('download'), L.click('#csvf')]); const csv = fs.readFileSync(await dl.path(), 'utf8'); ok(csv.includes('Weihnachtslieder ' + T) && csv.split('\n')[0].includes('Sterne'), 'Feedback als CSV');
const L2 = await device({ width: 390, height: 800 }, 'dist/lehrer/index.html'); await L2.fill('#lpw', 'lehrer-test-123'); await L2.click('#lf button'); await L2.waitForSelector('nav.tabs');
for (const tb of tabs) { await L2.click(`[data-tab="${tb}"]`); await wait(L2, 150); ok(await L2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Handy: nichts ragt heraus im Reiter ' + tb); }
await browser.close(); console.log(errors.length ? errors.join('\n') + `\n${errors.length} FEHLER` : 'AUSWERTUNG OK'); process.exit(errors.length ? 1 : 0);
