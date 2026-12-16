// Englische Fassung (dist/en/index.html): Spiel durchspielbar, englische Notennamen, keine deutschen Texte auf den Bildschirmen.
// Sammelt alle Texte ohne englischen Eintrag (window.NB_MISSING) und sucht im sichtbaren Text nach deutschen Wörtern.
import { chromium } from 'playwright'; import path from 'node:path'; const errors = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, locale: 'en-US' }); page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
const wait = ms => page.waitForTimeout(ms); const ok = (c, m) => { if (!c) { errors.push('ASSERT: ' + m); console.log('FEHLER', m); } };
const act = async a => { try { await page.click(`#screen [data-act="${a}"]`, { timeout: 4000 }); } catch (e) { console.log("KLICK FEHLT", a, (await page.evaluate(() => document.getElementById("screen").innerText)).slice(0, 400)); throw e; } await wait(60); while (await page.$('#screen:not([hidden]) .petcard [data-act="ok"]')) { await page.click('#screen .petcard [data-act="ok"]'); await wait(60); } };
const midi = () => page.evaluate(() => { const t = __nb.scene.target; return 60 + Math.floor(t.step / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][((t.step % 7) + 7) % 7] + t.alt; });
const shown = () => page.evaluate(() => !document.getElementById('screen').hidden);
// Deutsche Wörter, die im englischen Spiel nicht vorkommen dürfen (Marken- und Eigennamen ausgenommen)
const ALLOW = /NOTEN\s*BRÜCKE|BRÜCKE|Notenbrücke|Die Notenbrücke|Für Elise|Frère Jacques|Deutsch|Holzgerlingen|Sonnenrainweg|Wegler|Baden-Württemberg|Kartoffel-Orpheus|Atkinson|Au clair de la lune|UStG|DDG|Ludwig van Beethoven/g;
const GERMAN = /[äöüÄÖÜß]|\b(und|der|die|das|nicht|noch|ist|du|dein|deine|mit|für|auf|Noten|Zurück|Weiter|Spiel|Spielen|Konto|Einstellungen|Abo|Sterne|Stern|Tippe|Spiele|Taste|Saite|Bund|Linie|Zwischenraum|Hilfslinie|Schlüssel|Vollversion|Geschafft|Nochmal|Karte|Sammlung|Übungspass|Lied|Lieder|Ei|Tag|Tage|Level geschafft|Neu|Abbrechen|Fertig|Gespeichert|Anmelden|Benutzername|Passwort)\b/;
const seen = new Set();
async function scan(where) {
  const txt = await page.evaluate(() => { const out = []; for (const id of ['screen', 'panel', 'hud', 'bubble', 'toast']) { const e = document.getElementById(id); if (e && !e.hidden) out.push(e.innerText); for (const el of (e ? e.querySelectorAll('[aria-label]') : [])) out.push(el.getAttribute('aria-label')); } return out.join('\n'); });
  for (const line of txt.split('\n')) { const l = line.replace(ALLOW, ''); if (GERMAN.test(l) && !seen.has(line)) { seen.add(line); errors.push(`DEUTSCH (${where}): ${line.trim().slice(0, 140)}`); } }
}
const EN_NAME = g => { const L = { c: 'C', d: 'D', e: 'E', f: 'F', g: 'G', a: 'A', h: 'B' }; if (g === 'b') return 'B♭'; if (g === 'es') return 'E♭'; if (g === 'as') return 'A♭'; const b = L[g[0]]; return b + (g.endsWith('is') ? '♯' : g.length > 1 ? '♭' : ''); };
async function play(type) {
  if (type === 'jump' || type === 'boss') { for (let g = 0; g < 400 && !(await shown()); g++) { if (await page.evaluate(() => __nb.scene.phase === 'listen')) await page.evaluate(m => __nb.keyTap(m), await midi()); if (g === 3) await scan('Level ' + type); await wait(120); } }
  else if (type === 'regen') { for (let i = 0; i < 22 && !(await shown()); i++) { const l = await page.evaluate(() => { const n = __nb.scene.active.n, L = 'cdefgah'[((n.step % 7) + 7) % 7]; return n.alt > 0 ? L + 'is' : n.alt < 0 ? (L === 'h' ? 'b' : L === 'e' || L === 'a' ? L + 's' : L + 'es') : L; }); if (i === 1) await scan('Notenregen'); await page.click(`.ans:text-is("${EN_NAME(l)}")`); await wait(60); }
    await page.evaluate(() => { __nb.scene.left = 0.1; }); await wait(500); }
  else { for (let g = 0; g < 60 && !(await shown()); g++) { if (g === 1) await scan('Brückenbauer'); await page.evaluate(() => { const s = __nb.scene; if (s.locked) return; const tk = s.tasks[s.ti]; if (tk.word) { let st = 'cdefgab'.indexOf(tk.word[s.slot].toLowerCase()); let pos = st - (s.clef === 'bass' ? -10 : 2); while (pos < s.minPos) pos += 7; while (pos > s.maxPos) pos -= 7; s.pos = pos; s.setAcc(0); } else { s.pos = tk.notes[0].step - (s.clef === 'bass' ? -10 : 2); s.setAcc(tk.notes[0].alt); } s.place(); }); await wait(150); } }
}
await page.goto('file://' + path.resolve('dist/en/index.html')); await wait(600);
ok(await page.evaluate(() => document.documentElement.lang === 'en' && /Learn to Read Sheet Music/.test(document.title)), 'englischer Titel und lang="en"');
ok(await page.evaluate(() => !!document.querySelector('link[rel="alternate"][hreflang="de"]') && document.querySelector('link[rel="canonical"]').href === 'https://notenbruecke.de/en/'), 'hreflang und canonical');
await scan('Titel'); ok(await page.$('#screen a.tlang[data-lang="de"]'), 'Link zur deutschen Fassung');
await act('go'); await scan('Neues Profil'); await page.fill('#pname', 'Lea'); await act('ok'); await wait(100);
for (let i = 0; i < 6 && await page.$('#screen [data-act="next"]'); i++) { await scan('Geschichte'); await act('next'); }
if (await page.$('#screen [data-act="new"]')) { await scan('Einstieg'); await act('new'); }
for (let i = 0; i < 4 && await page.$('#screen [data-act="next"]'); i++) await act('next');
await wait(200); await scan('Karte');
// Level spielen: Springen, Notenregen, Brückenbauer (mit Wort), Melodie
await page.evaluate(() => { __nb.profile.keys = true; __nb.profile.unlockAll = true; __nb.license = { until: null }; __nb.save(); }); await __screensMap();
async function __screensMap() { await page.evaluate(() => __screens.map(__nb)); await wait(150); }
for (const id of ['h1', 'h3', 'h5', 'h8', 'h10']) {
  await page.evaluate(id => __screens.levelCard(__nb, __levels.find(l => l.id === id)), id); await wait(150); await scan('Levelkarte ' + id);
  const type = await page.evaluate(id => __levels.find(l => l.id === id).type, id); await act('go'); await wait(300); await play(type); await wait(400); await scan('Ergebnis ' + id);
  const rec = await page.evaluate(id => __nb.profile.levels[id], id); ok(rec && rec.stars >= 1, `${id} geschafft: ${JSON.stringify(rec)}`); await __screensMap();
}
// Englische Notennamen in den Antwortknöpfen und im Text
await page.evaluate(() => __screens.levelCard(__nb, __levels.find(l => l.id === 'h3'))); await wait(100); await act('go'); await wait(400);
const ans = await page.$$eval('.ans', bs => bs.map(b => b.textContent)); ok(ans.length && ans.every(a => /^[A-G][♯♭]?$/.test(a)), 'englische Antwortknöpfe: ' + ans.join(' ')); ok(!ans.includes('H'), 'kein H');
await page.evaluate(() => { __nb.scene.left = 0.1; }); await wait(600); await __screensMap();
const mu = await page.evaluate(() => [__mu.nameStr(__mu.N('h1')), __mu.nameStr(__mu.N('b1')), __mu.nameStr(__mu.N('c1')), __mu.nameStr(__mu.N('fis2')), __mu.nameStr(__mu.N('C')), __mu.nameHtml(__mu.N('es1')), __mu.describePos(-2, 'treble')]);
ok(JSON.stringify(mu) === JSON.stringify(['B4', 'B♭4', 'C4', 'F♯5', 'C2', 'E♭<sub>4</sub>', '1st ledger line below the staff']), 'Notennamen englisch: ' + JSON.stringify(mu));
// Übrige Bildschirme
const screens = [['Sammlung', 'collection(__nb)'], ['Übungspass', 'pass(__nb)'], ['Bestenliste', 'board(__nb)'], ['Einstellungen', 'settings(__nb)'], ['Kaufseite', 'paywall(__nb, __levels.find(l => l.id === "t3"))'], ['Info', 'info ? __screens.info(__nb) : null'], ['Profile', 'profiles(__nb)']];
for (const [n, f] of screens) { try { await page.evaluate(`(() => { const S = __screens; ${f.startsWith('info') ? 'if (S.info) S.info(__nb);' : 'S.' + f + ';'} })()`); await wait(150); await scan(n); } catch (e) { errors.push(`Bildschirm ${n}: ${e.message.split('\n')[0]}`); } }
await __screensMap(); for (const a of ['train', 'coll', 'pass', 'book', 'set']) { if (await page.$(`#screen [data-act="${a}"]`)) { await act(a); await wait(150); await scan('Karte → ' + a); await __screensMap(); } }
for (const a of ['daily', 'endless', 'songs']) { if (await page.$(`#screen [data-act="${a}"]`)) { await act(a); await wait(150); await scan('Karte → ' + a); if (await page.$('#screen [data-act="pick"]')) { await page.click('#screen [data-act="pick"]'); await wait(150); await scan(a + ' Karte'); } await __screensMap(); } }
await page.evaluate(() => __screens.settings(__nb)); await wait(100); ok(await page.$('#screen a.btn[data-lang="de"]'), 'Sprachwechsel in den Einstellungen');
const fb = await page.evaluate(() => typeof __screens.feedbackScreen); if (fb === 'function') { await page.evaluate(() => __screens.feedbackScreen(__nb, { back: () => __screens.map(__nb) })); await wait(200); await scan('Feedback'); }
// Training spielen (Namen antippen)
await __screensMap(); await act('train'); await wait(150); await scan('Training'); if (await page.$('#screen [data-act="go"]')) { await page.click('#screen [data-act="in"][data-v="name"]').catch(() => {}); }
const missing = await page.evaluate(() => [...(window.NB_MISSING || [])]); for (const m of missing) errors.push('OHNE ÜBERSETZUNG: ' + m.slice(0, 160));
await page.screenshot({ path: '/tmp/en-last.png' });
console.log(errors.length ? errors.join('\n') : 'ENGLISCH OK'); await browser.close(); process.exit(errors.length ? 1 : 0);
