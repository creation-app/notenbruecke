// Offizielles Spiel (/) und Beta-Fassung (/beta/): gleicher Spielstand, im offiziellen Spiel keine eigenen Stücke und kein Vorlesen,
// in /beta/ beides, dazu Beta-Schild und „nicht indexieren“. Geteilte Stück-Links (#p=) landen in /beta/.
// Vorher: node build.mjs. Startet einen kleinen Server auf dist/ (wie notenbruecke.de: / und /beta/ auf derselben Adresse).
import { chromium } from 'playwright'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
let fails = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let f = path.join('dist', decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const base = `http://127.0.0.1:${srv.address().port}/`;
const b = await chromium.launch({ ...(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}), headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const errors = [];
await ctx.route('**/notenbruecke-api.**/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const page = await ctx.newPage(); page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const act = async a => { await page.click(`#screen [data-act="${a}"]`); await page.waitForTimeout(100); };
const full = () => page.evaluate(() => { __nb.full = true; __nb.license = { until: null }; __nb.profile.unlockAll = true; __nb.profile.levels.h1 = __nb.profile.levels.h1 || { stars: 2 }; __nb.applyProfile(); });
const html = f => fs.readFileSync('dist/' + f, 'utf8');

// Statisch: Schild und noindex nur in /beta/
ok(html('beta/index.html').includes('id="betaTag"') && html('beta/index.html').includes('noindex'), '/beta/: Beta-Schild und noindex');
ok(!html('index.html').includes('betaTag') && !html('index.html').includes('noindex') && !html('shop/index.html').includes('betaTag'), '/ und /shop/: kein Beta-Schild, kein noindex');
ok(JSON.parse(html('beta/manifest.webmanifest')).name.includes('Beta'), '/beta/: eigenes Manifest „Beta“');

// Offizielles Spiel: Profil anlegen
await page.goto(base); await page.waitForTimeout(400); await act('go'); await page.fill('#pname', 'Mia'); await act('ok'); await act('skip'); await page.waitForTimeout(200); await full();
ok(await page.evaluate(() => !__config.beta), 'offiziell: CONFIG.beta aus');
await page.evaluate(() => __screens.levelCard(__nb, __levels[0])); await page.waitForTimeout(150);
ok(!(await page.$('#screen .readbtn')), 'offiziell: kein Vorlese-Knopf auf der Level-Karte');
await page.evaluate(() => __screens.settings(__nb)); await page.waitForTimeout(100);
ok(!(await page.textContent('#screen')).includes('vorlesen') && !(await page.$('.betatag')), 'offiziell: keine Vorlese-Einstellung, kein Beta-Zeichen');
await page.evaluate(() => __screens.about(__nb, () => {})); await page.waitForTimeout(100);
{ const t = await page.textContent('#screen'); ok(!t.includes('Llama') && !t.includes('Eigene Stücke') && !t.includes('Beta'), 'offiziell: Info ohne Vorlesestimme, eigene Stücke und Beta'); }
await page.evaluate(() => { __screens.map(__nb); if (!document.querySelector('#screen [data-act="songs"]')) __screens.map(__nb); }); await page.waitForTimeout(100); await act('songs'); await page.waitForTimeout(150);
{ const t = await page.textContent('#screen'); ok(t.includes('Echte Lieder vom Blatt') && !(await page.$('#screen [data-act="newpiece"]')) && !t.includes('Meine Stücke'), 'offiziell: Liederbuch ohne „Eigenes Stück“'); }
ok(await page.$('#betaTag') === null && await page.$('.betatag') === null, 'offiziell: kein Beta-Schild sichtbar');
// Ein Stück im Spielstand (z. B. aus der Beta) bleibt erhalten, wird aber nicht gezeigt
const piece = await page.evaluate(() => { const s = __pc.savePiece(__nb.profile, { title: 'Testlied', clef: 'treble', notes: __pc.textToNotes('c1 d1 e1'), num: 4, den: 4, bpm: 90 }); __nb.save(); return s && s.id; });
ok(!!piece, 'Stück im Spielstand angelegt');
await page.evaluate(() => { __screens.map(__nb); if (!document.querySelector('#screen [data-act="songs"]')) __screens.map(__nb); }); await page.waitForTimeout(100); await act('songs'); await page.waitForTimeout(150);
ok(!(await page.textContent('#screen')).includes('Testlied'), 'offiziell: eigenes Stück wird nicht gezeigt');

// Beta: gleicher Spielstand, alles da
await page.goto(base + 'beta/'); await page.waitForTimeout(500);
ok(await page.evaluate(() => __config.beta && __config.shop), '/beta/: CONFIG.beta und Kauf-Fassung an');
ok(await page.isVisible('#betaTag'), '/beta/: Beta-Schild sichtbar'); await page.screenshot({ path: 'shots/beta-start.png' });
ok(await page.isVisible('#betaBox') && (await page.textContent('#betaBox')).includes('Liederbuch') && (await page.textContent('#betaBox')).includes('Vorlesen'), '/beta/: Startbildschirm erklärt, wo die Beta-Funktionen sind');
ok(await page.evaluate(() => __nb.state.profiles.some(p => p.name === 'Mia')), '/beta/: Profil „Mia“ aus dem offiziellen Spiel ist da (gleicher Spielstand)');
if (!(await page.evaluate(() => !!__nb.profile))) { await page.evaluate(() => { __nb.state.current = __nb.state.profiles[0].id; __nb.applyProfile(); }); }
await full();
await page.evaluate(() => __screens.levelCard(__nb, __levels[0])); await page.waitForTimeout(150);
ok(!!(await page.$('#screen .readbtn .betatag')), '/beta/: Vorlese-Knopf auf der Level-Karte, mit Beta-Zeichen'); await page.screenshot({ path: 'shots/beta-level.png' });
await page.evaluate(() => __screens.about(__nb, () => {})); await page.waitForTimeout(100);
{ const t = await page.textContent('#screen'); ok(t.includes('Built with Llama') && t.includes('Eigene Stücke') && t.includes('Beta-Fassung'), '/beta/: Info mit Vorlesestimme (Built with Llama), eigene Stücke, Beta-Hinweis'); }
await page.evaluate(() => { __screens.map(__nb); if (!document.querySelector('#screen [data-act="songs"]')) __screens.map(__nb); }); await page.waitForTimeout(100); await act('songs'); await page.waitForTimeout(150);
ok(!!(await page.$('#screen [data-act="newpiece"] .betatag')) && !!(await page.$('#screen .shelf h3 .betatag')) && (await page.textContent('#screen')).includes('Testlied'), '/beta/: Liederbuch mit „Eigenes Stück“ und dem gespeicherten Stück');
await page.screenshot({ path: 'shots/beta-liederbuch.png' });
ok(await page.evaluate(() => { return fetch(window.NB_ROOT + 'vorlesen/' + '017fdba4.mp3').then(r => r.ok, () => false); }), '/beta/: Aufnahmen unter ../vorlesen/ erreichbar');

// Geteilter Stück-Link im offiziellen Spiel springt nach /beta/
const code = await page.evaluate(() => __pc.encodePiece ? __pc.encodePiece(__pc.pieces(__nb.profile)[0]) : null);
if (code) { await page.goto(base + '#p=' + code); await page.waitForTimeout(800); ok(new URL(page.url()).pathname === '/beta/' && page.url().includes('#p=') || new URL(page.url()).pathname === '/beta/', 'offiziell: #p=-Link geht nach /beta/'); }
else ok(false, 'encodePiece fehlt');

ok(!errors.length, 'keine Fehler im Browser' + (errors.length ? ': ' + errors.join(' | ') : ''));
await b.close(); srv.close(); console.log(fails ? `${fails} FEHLER` : 'alles ok'); process.exit(fails ? 1 : 0);
