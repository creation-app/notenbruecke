// Notentest, Arbeitsblätter und Ratgeberseiten: spielt eine Runde auf Deutsch und Englisch, prüft Teilen-Link, Punkte, Überbreite und Links.
import { chromium } from 'playwright'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import assert from 'node:assert/strict';
const root = path.resolve('dist'), srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.woff2': 'font/woff2', '.png': 'image/png' }[path.extname(p)] || 'text/plain' }); r.end(e ? '' : d); }); }).listen(0);
const base = `http://localhost:${srv.address().port}`, b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), errs = [], events = [];
const page = await b.newPage({ viewport: { width: 360, height: 740 } }); page.on('pageerror', e => errs.push(e.message));
await page.route(/workers\.dev/, r => { for (const e of JSON.parse(r.request().postData() || '{"events":[]}').events) events.push(e.e); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{}' }); });
await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: async d => { window.shared = d; } }); }); await page.clock.install();
const urls = [...fs.readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/notenbruecke\.de(\/[^<]*)<\/loc>/g)].map(m => m[1]);
for (const u of urls) assert.ok(fs.existsSync(path.join(root, u, 'index.html')), 'Sitemap zeigt auf fehlende Seite ' + u);
const seiten = urls.filter(u => /note|lesen|esels|arbeits|how/.test(u)); assert.equal(seiten.length, 7);
for (const u of seiten) { await page.goto(base + u); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'zu breit: ' + u); assert.equal(await page.locator('h1').count(), 1);
  for (const h of await page.$$eval('a[href^="/"]', a => a.map(x => x.getAttribute('href').split('?')[0]))) assert.ok(fs.existsSync(path.join(root, h, 'index.html')), `${u}: toter Link ${h}`); }
// Richtige Antwort aus dem Bild ablesen: Höhe des Notenkopfs -> Ton.
const right = () => page.evaluate(() => { const cy = +document.querySelector('.stave.big ellipse').getAttribute('cy'), bass = document.querySelector('.stave.big path').getAttribute('d').startsWith('M17 40'); return ((bass ? 18 : 30) + (80 - cy) / 5) % 7; });
for (const [u, zum] of [['/notentest/?ziel=5&s=treble', '/'], ['/en/note-test/?s=bass', '/en/']]) { await page.goto(base + u); await page.click('#ntStart');
  for (let i = 0; i < 8; i++) await page.click(`.keys [data-n="${await right()}"]`);
  assert.equal(await page.textContent('#ntOk'), '8'); const r = await right(); await page.click(`.keys [data-n="${(r + 1) % 7}"]`); assert.equal(await page.locator('.say.no').count(), 1); await page.click(`.keys [data-n="${r}"]`); assert.equal(await page.textContent('#ntOk'), '8', 'nach einem Fehler gibt es für diese Note keinen Punkt');
  await page.clock.runFor(61000); assert.match(await page.textContent('.score'), /^8 /); assert.ok((await page.getAttribute('#ntGo', 'href')).startsWith(zum + '?utm_source=notentest')); await page.click('#ntShare'); assert.match(await page.evaluate(() => window.shared.url), /ziel=8&s=(treble|bass)&utm_source=teilen/); }
await page.goto(base + '/arbeitsblatt-noten/'); assert.equal(await page.locator('.abrow').count(), 6); const vor = await page.textContent('.absol'); await page.click('#abNew'); assert.notEqual(await page.textContent('.absol'), vor); await page.selectOption('#abClef', 'both'); assert.equal(await page.locator('.abrow svg').count(), 6);
assert.ok(events.includes('kauf/notentest/beendet') && events.includes('kauf/notentest/geteilt')); assert.ok(events.every(e => /^[a-z0-9][a-z0-9/_.+-]{0,63}$/.test(e))); assert.deepEqual(errs, []);
console.log('Notentest, Arbeitsblätter, Ratgeberseiten: alles in Ordnung'); await b.close(); srv.close();
