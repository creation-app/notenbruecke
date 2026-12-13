// Eigenes Stück vom Foto: Notenblatt fotografieren (hier: Testfotos mit Schatten, Schräglage, Unschärfe), Noten erkennen – mit
// Generalvorzeichen und Versetzungszeichen –, Stimme wählen (Klaviersystem), im Editor prüfen, speichern. Dazu: gedrehtes Foto, Foto ohne Noten.
import { chromium } from 'playwright'; import path from 'node:path'; import fs from 'node:fs';
import { N, staffPos } from '../src/music.js';
const __mu_pos = (k, clef) => staffPos(N(k), clef);
const errors = []; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FEHLER', m); if (!c) errors.push(m); };
fs.mkdirSync('shots', { recursive: true }); const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const URL = 'file://' + path.resolve('dist/notenbruecke.html');
const FIX = f => path.resolve('test/fixtures', f), SOL = JSON.parse(fs.readFileSync(FIX('foto-loesung.json'), 'utf8'));
const start = async vp => { const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: vp.width < 900, hasTouch: vp.width < 900 }), page = await ctx.newPage(); page.on('pageerror', e => { errors.push('pageerror: ' + e.message); console.log('pageerror', e.message); });
  await page.goto(URL); await page.waitForTimeout(300); const act = a => page.click(`#screen [data-act="${a}"]`);
  await act('go'); await page.fill('#pname', 'Foto'); await act('ok'); await act('skip'); await act('new'); await act('skip'); await page.waitForTimeout(200);
  await page.evaluate(() => { __nb.profile.keys = true; __nb.profile.levels._t = { stars: 0 }; __nb.save(); __screens.map(__nb, 0); }); await act('songs'); await act('newpiece'); return { page, act, ctx }; };
const txt = page => page.textContent('#screen');
const upload = async (page, f) => { await page.setInputFiles('#pcPhoto', FIX(f)); await page.waitForFunction(() => !/Ich lese die Noten/.test(document.getElementById('screen').textContent), null, { timeout: 30000 }); await page.waitForTimeout(150); };
// Übereinstimmung: Stufe+Vorzeichen in richtiger Reihenfolge (Levenshtein-Ausrichtung)
const score = (got, want) => { const n = want.length, m = got.length, D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0)), eq = (a, b) => a[0] === b[0] && a[1] === b[1];
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (eq(want[i - 1], got[j - 1]) ? 0 : 1)); return 1 - D[n][m] / n; };
const savedNotes = async page => { const ps = await page.evaluate(() => JSON.parse(JSON.stringify(__nb.profile.pieces || []))); const p = ps[ps.length - 1]; return p.n.split(/\s+/).map(t => t.split(':')[0]).filter(k => k !== '-').map(k => { const n = N(k); return [n.step, n.alt]; }); };
const want = (s, k = 0) => s.staves[k].notes.filter(n => n[0] !== null).map(n => [n[0], n[1]]);

{ // ---------- Einstimmig, Violinschlüssel, ein Be vorgezeichnet, mit Versetzungszeichen ----------
  const { page, act, ctx } = await start({ width: 1366, height: 768 });
  const t = await txt(page); ok(t.includes('Foto vom Notenblatt') && t.includes('Noten-Datei laden') && t.includes('Selbst eintippen'), 'Drei Wege: Foto, Datei, eintippen'); await page.screenshot({ path: 'shots/foto1-neu.png' });
  const t0 = Date.now(); await upload(page, 'foto-violin.jpg'); const ms = Date.now() - t0;
  ok((await txt(page)).includes('Vom Foto gelesen') && (await txt(page)).includes('Stimmen die Noten?'), 'Nach dem Foto: Editor mit Hinweis zum Prüfen (' + ms + ' ms)'); ok(ms < 15000, 'Erkennung dauert nicht zu lange: ' + ms + ' ms');
  await page.click('#screen .pcphoto summary'); await page.waitForTimeout(150); ok(await page.evaluate(() => { const i = document.querySelector('#screen .pcphoto img'); return i && i.naturalWidth > 100; }), 'Foto zum Vergleichen lässt sich aufklappen'); await page.screenshot({ path: 'shots/foto2-editor.png' });
  await act('ok'); await page.waitForTimeout(200); const got = await savedNotes(page), q = score(got, want(SOL.violin));
  ok(q >= 0.9, `Tonhöhen samt Vorzeichen zu ${(100 * q).toFixed(0)} % richtig (${got.length} Noten erkannt, ${want(SOL.violin).length} auf dem Blatt)`);
  const bes = got.filter(n => n[1] === -1).length; ok(bes >= 5, `Generalvorzeichen (b) wird angewendet: ${bes} erniedrigte Noten`); await ctx.close(); }

{ // ---------- Klaviersystem (zwei Zeilen, 2 Kreuze, Akkorde): keine Stimmen-Frage, alle Noten kreuz und quer, jede in ihrem Schlüssel ----------
  const { page, ctx } = await start({ width: 1024, height: 768 });
  await upload(page, 'foto-klavier.jpg'); const t = await txt(page); ok(!t.includes('Welche Stimme?') && t.includes('Stimmen die Noten?') && t.includes('alle Noten'), 'Klaviersystem: keine Frage nach der Stimme, gleich alle Noten prüfen'); await page.screenshot({ path: 'shots/foto3-vorrat.png' });
  ok(await page.$('#pcRow-treble canvas') && await page.$('#pcRow-bass canvas'), 'Zwei Zeilen: Violin- und Bassschlüssel');
  await page.click('#screen [data-act="ok"]'); await page.waitForTimeout(200);
  const p = await page.evaluate(() => JSON.parse(JSON.stringify(__nb.profile.pieces.at(-1)))), set = p.s.split(' ').map(t => { const [k, c] = t.split('@'); const n = N(k); return { st: n.step, alt: n.alt, clef: c === 'b' ? 'bass' : 'treble' }; });
  const lh = [...new Set(want(SOL.klavier, 1).map(n => n.join()))], rh = [...new Set(want(SOL.klavier, 0).map(n => n.join()))], has = (l, clef) => l.filter(k => set.some(e => e.clef === clef && [e.st, e.alt].join() === k)).length / l.length;
  ok(has(lh, 'bass') >= 0.8, `Linke Hand im Bassschlüssel: ${(100 * has(lh, 'bass')).toFixed(0)} % der Noten dabei`); ok(has(rh, 'treble') >= 0.8, `Rechte Hand im Violinschlüssel: ${(100 * has(rh, 'treble')).toFixed(0)} % der Noten dabei`);
  ok(p.fifths === 2, 'Zwei Kreuze als Vorzeichen gespeichert'); ok(set.filter(e => e.alt === 1).length >= 3, 'Kreuze werden angewendet');
  const tc = await txt(page); ok(tc.includes('Noten-Quiz') && !(await page.$('#screen [data-act="step"], #screen [data-act="stepkeys"]')), 'Karte: nur kreuz und quer (kein „Der Reihe nach“)');
  await page.click('#screen [data-act="quizname"]'); await page.waitForTimeout(3600); const q = await page.evaluate(() => { const s = __nb.scene, seen = []; for (let i = 0; i < 60; i++) { const c = s.pick(null); seen.push([c.clef, c.pos]); } return { fifths: s.level.fifths, clefs: [...new Set(seen.map(x => x[0]))], lo: Math.min(...seen.map(x => x[1])), hi: Math.max(...seen.map(x => x[1])) }; });
  ok(q.fifths === 2 && q.clefs.length === 2, 'Quiz fragt in beiden Schlüsseln, mit Vorzeichen vorn ' + JSON.stringify(q)); ok(q.lo >= -6 && q.hi <= 14, 'Keine Note mit mehr als drei Hilfslinien ' + JSON.stringify(q)); await page.screenshot({ path: 'shots/foto4-quiz.png' }); await ctx.close(); }

{ // ---------- Foto endet mitten im Klaviersystem (3 Zeilen): Bass-Zeile nie in den Violinschlüssel mischen ----------
  const { page, ctx } = await start({ width: 1024, height: 768 }); await upload(page, 'foto-klavier-3zeilen.jpg'); await page.click('#screen [data-act="ok"]'); await page.waitForTimeout(200);
  const p = await page.evaluate(() => JSON.parse(JSON.stringify(__nb.profile.pieces.at(-1)))), set = p.s.split(' ').map(t => { const [k, c] = t.split('@'); return { pos: __mu_pos(k, c === 'b' ? 'bass' : 'treble') }; });
  ok(set.length > 10 && set.every(e => e.pos >= -6 && e.pos <= 14), 'Drei Zeilen: alle Noten gut lesbar im passenden Schlüssel ' + JSON.stringify(set.map(e => e.pos))); await ctx.close(); }

{ // ---------- Handy hochkant, Foto quer gedreht; Foto ohne Noten ----------
  const { page, act, ctx } = await start({ width: 390, height: 844 });
  ok(await page.evaluate(() => { const c = document.querySelector('#screen [data-act="photo"]').getBoundingClientRect(); return c.width > 100 && c.bottom <= innerHeight + 400; }), 'Handy: Foto-Knopf sichtbar');
  await upload(page, 'foto-gedreht.jpg'); ok((await txt(page)).includes('Stimmen die Noten?'), 'Quer fotografiertes Blatt wird trotzdem gelesen'); await page.screenshot({ path: 'shots/foto4-handy.png' });
  await page.click('#screen [data-act="ok"]'); await page.waitForTimeout(200); const q = score(await savedNotes(page), want(SOL.violin)); ok(q >= 0.85, `Gedreht: ${(100 * q).toFixed(0)} % richtig`);
  await page.evaluate(() => __screens.map(__nb, 0)); await act('songs'); await act('newpiece'); await upload(page, 'foto-rauschen.jpg');
  const t = await txt(page); ok(t.includes('Neues Stück') && /Notenlinien|Notenzeilen|keine Noten/.test(t), 'Foto ohne Noten: verständliche Meldung statt Absturz'); await page.screenshot({ path: 'shots/foto5-fehler.png' }); await ctx.close(); }

await b.close(); console.log(errors.length ? 'FEHLER: ' + errors.length : 'FOTO OK'); process.exit(errors.length ? 1 : 0);
