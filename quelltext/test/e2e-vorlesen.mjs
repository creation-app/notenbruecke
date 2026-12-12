// Vorlesen mit fertigen Aufnahmen: Jeder [data-read]-Text auf den Level-Karten (Klavier und Gitarre, mit und ohne Bildschirm-Tasten)
// steht in tools/vorlesetexte.json, hat also eine Aufnahme; der Knopf lädt die Aufnahmen und spielt sie nacheinander ab.
// Vorher: node tools/vorlesetexte.mjs && node build.mjs. Ohne Aufnahmen in static/vorlesen legt der Test kurze Probe-Töne an (nur in dist/).
import { chromium } from 'playwright'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const errors = [], ok = (c, m) => { if (!c) { errors.push(m); console.log('FEHLER', m); } };
const list = JSON.parse(fs.readFileSync('tools/vorlesetexte.json', 'utf8')), known = new Set(list.map(e => e.key));
const clips = fs.readdirSync('dist/vorlesen').filter(f => f.endsWith('.mp3'));
ok(clips.length === list.length, `Aufnahmen im Build: ${clips.length} von ${list.length}`);
const srv = http.createServer((q, s) => { const f = path.join('dist', decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': f.endsWith('.mp3') ? 'audio/mpeg' : 'text/html' }); fs.createReadStream(f).pipe(s); }).listen(0);
const base = `http://127.0.0.1:${srv.address().port}/`;
const b = await chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '/opt/pw-browsers/chromium', headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }), page = await (await b.newContext()).newPage(); page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const asked = []; page.on('request', r => { if (r.url().includes('/vorlesen/')) asked.push(r.url().split('/').pop()); });
await page.goto(base + 'notenbruecke.html'); await page.waitForTimeout(300);
const act = a => page.click(`#screen [data-act="${a}"]`); await act('go'); await page.fill('#pname', 'Mia'); await act('ok'); await act('skip'); await act('new'); await act('skip'); await page.waitForTimeout(200);
const key = t => page.evaluate(t => { const s = t.replace(/\s+/g, ' ').trim(); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }, t);
let seen = 0;
for (const instr of ['klavier', 'gitarre']) for (const keys of [false, true]) {
  const ids = await page.evaluate(([instr, keys]) => { const p = __nb.profile; p.unlockAll = true; __nb.full = true; p.instr = instr; p.keys = keys; __nb.applyProfile(); return [...__lv.LEVELS.map(l => l.id), ...__lv.WORLDS.flatMap((w, i) => __lv.masterLevels(i)).map(l => l.id)]; }, [instr, keys]);
  for (const id of ids) {
    const texts = await page.evaluate(id => { __screens.levelCard(__nb, __lv.findLevel(id)); return [...document.querySelectorAll('#screen [data-read]')].map(x => x.innerText).filter(t => t.trim()); }, id);
    for (const t of texts) { seen++; ok(known.has(await key(t)), `${instr}${keys ? ' (Tasten)' : ''} ${id}: Text ohne Aufnahme: „${t}“`); }
    ok(await page.$('#screen .readbtn') !== null, `${instr} ${id}: Vorlese-Knopf fehlt`);
  }
}
// Abspielen: Knopf an Level 1 lädt Geschichte und Anleitung nacheinander und geht am Ende wieder aus
await page.evaluate(() => { const p = __nb.profile; p.instr = 'klavier'; p.keys = false; __nb.applyProfile(); __screens.levelCard(__nb, __lv.LEVELS[0]); });
const want = await page.evaluate(() => [...document.querySelectorAll('#screen [data-read]')].length); asked.length = 0;
await page.click('#screen .readbtn'); await page.waitForTimeout(150); ok(await page.$eval('#screen .readbtn', n => n.classList.contains('on')), 'Knopf leuchtet beim Vorlesen');
for (let i = 0; i < 100 && await page.$eval('#screen .readbtn', n => n.classList.contains('on')); i++) await page.waitForTimeout(100);
ok(!(await page.$eval('#screen .readbtn', n => n.classList.contains('on'))), 'Knopf geht am Ende aus');
ok(asked.length === want, `alle ${want} Teile geladen (${asked.join(', ')})`);
// Einstellungen: keine Stimmenwahl mehr, Schalter fürs automatische Vorlesen bleibt
await page.evaluate(() => __screens.settings(__nb)); ok(await page.$('#screen [data-act="read"]') !== null && await page.$('#screen [data-act="voice"]') === null, 'Einstellungen: Schalter ja, Stimmenwahl nein');
await b.close(); srv.close(); console.log(errors.length ? errors.join('\n') : `VORLESEN OK (${seen} Texte geprüft, ${list.length} Aufnahmen)`); process.exit(errors.length ? 1 : 0);
