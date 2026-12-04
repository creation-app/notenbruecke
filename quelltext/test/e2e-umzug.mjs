// Umzug creation-app.github.io/notenbruecke → notenbruecke.de: Weiterleitung erst, wenn die neue Adresse erreichbar ist; Spielstand kommt mit,
// Freischaltungen reisen nicht im Link; neue Schranken (Training, Tagesaufgabe … nur mit Vollversion); Konto-Freischaltung nur mit gültiger Anmeldung.
import { chromium } from 'playwright'; import path from 'node:path'; import fs from 'node:fs';
const errors = []; let fails = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const DIST = path.resolve('dist'), types = { html: 'text/html', js: 'text/javascript', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', css: 'text/css', svg: 'image/svg+xml' };
const serve = (route, rel) => { let f = path.join(DIST, rel); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'nix' });
  return route.fulfill({ status: 200, contentType: types[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); };
const ctxFor = async (newUp) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url());
    if (u.pathname.startsWith('/api/')) { const j = o => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }); if (u.pathname === '/api/access') return j({ until: 0 }); if (u.pathname === '/api/state') return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"x"}' }); return j({ ok: true }); }
    if (u.hostname === 'creation-app.github.io') return serve(route, u.pathname.replace(/^\/notenbruecke/, '') || '/');
    if (u.hostname === 'notenbruecke.de') return newUp ? serve(route, u.pathname) : route.abort('namenotresolved');
    return route.abort(); });
  return ctx; };
const watch = p => { p.on('pageerror', e => errors.push('pageerror: ' + e.message)); };

// 1) Neue Adresse noch nicht da: alte Adresse bleibt, Spiel läuft normal.
{ const ctx = await ctxFor(false), page = await ctx.newPage(); watch(page);
  await page.goto('https://creation-app.github.io/notenbruecke/'); await page.waitForTimeout(6500);
  ok(page.url().startsWith('https://creation-app.github.io/notenbruecke/'), 'Neue Adresse nicht erreichbar: bleibt auf der alten'); await ctx.close(); }

// 2) Neue Adresse da: Weiterleitung mit Spielstand; Freischaltung aus dem Konto reist nicht mit; Gratis-Zähler bleibt.
{ const ctx = await ctxFor(true), page = await ctx.newPage(); watch(page);
  await page.addInitScript(() => { if (location.hostname !== 'creation-app.github.io') return;
    localStorage.setItem('notenbruecke.v1', JSON.stringify({ v: 1, current: 'abc12345', freeUsed: ['h1', 'h2', 'h3'], profiles: [{ id: 'abc12345', name: 'Lena', hero: 1, mode: 'abenteuer', levels: { h1: { stars: 3 }, h2: { stars: 2 }, h3: { stars: 1 } }, notes: {}, conf: {}, creatures: [], days: {}, a4: 440, keys: false, unlockAll: false, regenBest: 0, seenIntro: true,
      acct: { name: 'lena', token: 'tok', rev: 1, until: Date.now() + 99 * 864e5 } }] })); });
  await page.goto('https://creation-app.github.io/notenbruecke/shop/'); await page.waitForURL(/notenbruecke\.de/, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(1500);
  const u = new URL(page.url()); ok(u.hostname === 'notenbruecke.de' && u.pathname === '/' && !u.hash, 'Weiterleitung auf notenbruecke.de/ (Anhang danach entfernt)');
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('notenbruecke.v1') || 'null'));
  ok(st && st.profiles.length === 1 && st.profiles[0].name === 'Lena' && st.profiles[0].levels.h2.stars === 2, 'Spielstand ist mitgekommen');
  ok(st && st.freeUsed && st.freeUsed.length >= 3, 'Gratis-Zähler ist mitgekommen (kein Neustart mit 5 freien Leveln)');
  ok(st && !(st.profiles[0].acct.until > Date.now()), 'Konto-Freischaltung reist nicht im Link mit');
  ok(!(await page.evaluate(() => __nb.licensed)), 'Ohne Bestätigung vom Server keine Vollversion');
  ok((await page.textContent('#screen')).includes('notenbruecke.de'), 'Hinweis „neue Adresse“ wird gezeigt');
  await ctx.close(); }

// 3) Gebastelter Umzugs-Link mit Freischaltung im Konto öffnet nichts.
{ const ctx = await ctxFor(true), page = await ctx.newPage(); watch(page);
  await page.goto('https://notenbruecke.de/'); await page.waitForTimeout(800);
  const link = await page.evaluate(async () => { const { pack } = window.__umzug; return '#umzug=' + await pack(JSON.stringify({ v: 1, current: 'x1234567', freeUsed: [], profiles: [{ id: 'x1234567', name: 'Trick', levels: {}, notes: {}, conf: {}, creatures: [], days: {}, acct: { name: 't', token: 'fake', until: Date.now() + 1e12 } }] })); });
  await page.goto('about:blank'); await page.goto('https://notenbruecke.de/' + link); await page.waitForTimeout(1500); ok(await page.evaluate(() => !!__nb.profile && __nb.profile.name === 'Trick'), 'Link wurde übernommen (Profil da)');
  ok(!(await page.evaluate(() => __nb.licensed)), 'Gebastelter Link schaltet die Vollversion nicht frei');
  // Konto-Ablauf lokal hochgesetzt, aber die Anmeldung ist ungültig: Server sagt 401 → keine Vollversion.
  await page.evaluate(() => { __nb.profile.acct.until = Date.now() + 1e12; __nb.profile.acct.expired = true; }); ok(!(await page.evaluate(() => __nb.licensed)), 'Abgelaufene Anmeldung zählt nicht als Vollversion');
  await page.evaluate(() => { delete __nb.profile.acct.token; delete __nb.profile.acct.expired; }); ok(!(await page.evaluate(() => __nb.licensed)), 'Konto ohne Anmeldung zählt nicht als Vollversion');
  // Ohne Vollversion: Training, Tagesaufgabe, Endlos, Lieder führen zur Kaufseite.
  for (const what of ['training', 'daily', 'endless', 'songs']) { await page.evaluate(w => { __nb.needFull(w); }, what); await page.waitForTimeout(120); ok(!!(await page.$('#screen .offers')), `Ohne Vollversion: ${what} → Kaufseite`); }
  await ctx.close(); }

// 4) Pakete: packen/entpacken ist verlustfrei; Pfade werden richtig umgeschrieben.
{ const ctx = await ctxFor(true), page = await ctx.newPage(); await page.goto('https://notenbruecke.de/'); await page.waitForTimeout(500);
  const r = await page.evaluate(async () => { const U = window.__umzug, big = { v: 1, profiles: [{ id: 'a', name: 'Ä ♯ ü', notes: Object.fromEntries(Array.from({ length: 300 }, (_, i) => ['n' + i, { seen: i, ok: i % 7 }])) }] }, s = JSON.stringify(big), p = await U.pack(s);
    return { same: JSON.stringify(await U.unpack(p)) === s, len: p.length, raw: s.length, paths: ['/notenbruecke/', '/notenbruecke/shop/', '/notenbruecke/lehrer/', '/notenbruecke/kuendigen/'].map(x => U.targetPath(x)) }; });
  ok(r.same, 'Packen und Entpacken verlustfrei'); ok(r.len < r.raw, `Gepackt kleiner (${r.len} statt ${r.raw} Zeichen)`); ok(JSON.stringify(r.paths) === JSON.stringify(['/', '/', '/lehrer/', '/kuendigen/']), 'Pfade: ' + r.paths.join(' '));
  await ctx.close(); }

await browser.close(); ok(!errors.length, 'keine Seitenfehler ' + errors.join(' | ')); process.exit(fails ? 1 : 0);
