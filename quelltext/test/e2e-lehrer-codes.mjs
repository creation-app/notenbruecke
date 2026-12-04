// Lehrer-Seite: Codes erzeugen und löschen, Zugang für ein Konto setzen. Braucht den lokalen Server (siehe server/README.md).
import { chromium } from 'playwright'; import path from 'node:path';
const API = process.env.API || 'http://localhost:8787', T = Date.now().toString(36).slice(-5); let fails = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
const errors = []; const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', e => errors.push(e.message)); await page.addInitScript(a => { window.NB_API = a; }, API);
const reg = await (await fetch(API + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Codetest ' + T, password: 'geheim1', state: {} }) })).json(); const wait = ms => page.waitForTimeout(ms);
await page.goto('file://' + path.resolve('dist/lehrer/index.html')); await wait(300); await page.fill('#lpw', 'lehrer-test-123'); await page.click('#lf button'); await wait(900); await page.click('[data-tab="konten"]'); await wait(200);
ok(!!(await page.$('#cf')), 'Code-Bereich sichtbar');
await page.selectOption('#cd', '90'); await page.fill('#cu', '3'); await page.fill('#cn', 'Klasse 7b ' + T); await page.click('#cf button'); await wait(700);
const msg = await page.textContent('#cmsg'); const code = (/([A-Z2-9]{4}-[A-Z2-9]{4})/.exec(msg) || [])[1]; ok(!!code, 'Neuer Code wird angezeigt: ' + code);
const row = (await page.textContent('#codes tbody')); ok(row.includes(code) && row.includes('90 Tage') && row.includes('0 von 3') && row.includes('Klasse 7b ' + T), 'Code steht mit Laufzeit, Einlösungen und Notiz in der Liste');
const r = await (await fetch(API + '/api/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + reg.token }, body: JSON.stringify({ code }) })).json(); ok(r.days === 90, 'Code ist wirklich einlösbar');
await page.click('#cf button'); await wait(600); await page.click(`[data-delcode="${code}"]`); await page.click(`[data-delcode="${code}"]`); await wait(600); ok(!(await page.textContent('#codes')).includes(code), 'Löschen entfernt den Code');
await page.click('#reload'); await wait(900); await page.fill('#find', 'Codetest ' + T); await wait(200); ok((await page.textContent('#ub')).includes('🔓'), 'Konto mit Zugang ist in der Liste markiert');
await page.click('.urow'); await wait(200); ok((await page.textContent('.det')).includes('Frei bis'), 'Detail zeigt den Zugang'); await page.screenshot({ path: 'shots/s3-lehrer-codes.png', fullPage: false });
await page.click('.acc[data-d="0"]'); await wait(500); ok((await page.textContent('.det')).includes('Kein Zugang'), 'Entziehen funktioniert'); await page.click('.acc[data-d="30"]'); await wait(500); ok((await page.textContent('.det')).includes('Frei bis'), '+30 Tage funktioniert');
ok(errors.length === 0, 'keine Fehler ' + errors.join('|')); await browser.close(); console.log(fails ? fails + ' Fehler' : 'alles gut'); process.exit(fails ? 1 : 0);
