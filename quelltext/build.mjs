import { build } from 'esbuild'; import fs from 'node:fs';
// Vorlesen: fertige Aufnahmen (static/vorlesen/<schlüssel>.mp3, siehe tools/vorlesetexte.mjs). Das Spiel kennt nur die Schlüssel, die es wirklich gibt.
const CLIPS = fs.existsSync('static/vorlesen') ? fs.readdirSync('static/vorlesen').filter(f => /^[0-9a-f]{8}\.mp3$/.test(f)).map(f => f.slice(0, 8)).sort() : [];
// Zwei Bündel: Deutsch ohne englisches Wörterbuch (en.js wird durch en-leer.js ersetzt), Englisch mit Wörterbuch. Sonst identisch.
const noEn = { name: 'ohne-en', setup(b) { b.onResolve({ filter: /^\.\/en\.js$/ }, a => ({ path: new URL('./src/en-leer.js', import.meta.url).pathname })); } };
const bundle = async de => (await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: process.argv.includes('--min'), write: false, target: 'es2019', define: { NB_CLIPS: JSON.stringify(CLIPS) }, plugins: de ? [noEn] : [] })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const r = { de: await bundle(true), en: await bundle(false) };
const font = (pkg, file, fam, w) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/@fontsource/${pkg}/files/${file}`).toString('base64')}) format("woff2")}`;
const fonts = [font('atkinson-hyperlegible', 'atkinson-hyperlegible-latin-400-normal.woff2', 'Atkinson Hyperlegible', 400), font('atkinson-hyperlegible', 'atkinson-hyperlegible-latin-700-normal.woff2', 'Atkinson Hyperlegible', 700), font('press-start-2p', 'press-start-2p-latin-400-normal.woff2', 'Press Start 2P', 400)].join('\n');
// Zwei Adressen, ein Spiel: die Test-Fassung (alles frei) und die Kauf-Fassung (Schranke nach den ersten Leveln).
// Ausgeliefert wird nur die Kauf-Fassung (Hauptadresse und /shop/ für alte Links). notenbruecke.html ist die freie Fassung für die Tests und wird nicht veröffentlicht.
// Beta-Fassung (/beta/): dasselbe Spiel mit Konto, Abo und Spielständen der Hauptadresse (gleicher Browser-Speicher, gleicher Service Worker),
// dazu Funktionen zum Ausprobieren (window.NB_BETA): eigene Stücke mit Foto, Vorlesen. Mit Beta-Schild, nicht für Suchmaschinen.
// Die Test-Datei notenbruecke.html hat ebenfalls alles an, damit die Tests auch die Beta-Funktionen prüfen.
const BETA_HEAD = '<meta name="robots" content="noindex, nofollow">\n<style>#betaTag{position:fixed;left:6px;bottom:6px;z-index:9999;pointer-events:none;font:700 13px/1 "Atkinson Hyperlegible",system-ui,sans-serif;letter-spacing:.06em;color:#26364B;background:#FFC94D;border:2px solid #26364B;border-radius:999px;padding:5px 10px;box-shadow:0 1px 4px rgba(0,0,0,.35);opacity:.92}@media (max-width:520px){#betaTag{font-size:11px;padding:3px 7px;left:4px;bottom:4px}}</style>\n';
// Sprache: notenbruecke.de/ öffnet bei gespeicherter Wahl „en“ oder (ohne Wahl) bei nicht-deutscher Browsersprache die englische Seite /en/.
// Nicht für Suchmaschinen (sonst fände Google die deutsche Seite nicht) und nicht in automatischen Tests (navigator.webdriver). /en/ geht nur bei ausdrücklicher Wahl „de“ zurück.
const LANG_DE = root => `<script>(function(){try{var s=localStorage.getItem('nb-lang'),n=((navigator.languages&&navigator.languages[0])||navigator.language||'').toLowerCase(),bot=navigator.webdriver||/bot|crawl|spider|slurp|preview|lighthouse|headless|inspection|mediapartners/i.test(navigator.userAgent||'');if(s==='en'||(!s&&!bot&&n&&n.slice(0,2)!=='de'))location.replace(${JSON.stringify(root)}+'en/'+location.search+location.hash)}catch(e){}})();</script>\n`;
const LANG_EN = root => `<script>(function(){try{if(localStorage.getItem('nb-lang')==='de')location.replace(${JSON.stringify(root || './')}+location.search+location.hash)}catch(e){}})();</script>\n`;
import { EN_HEAD_REPLACE, EN_BODY_REPLACE, EN_JSONLD, EN_ARTICLE } from './src/en.template.mjs';
const once = (h, a, b) => { const n = h.split(a).length - 1; if (n !== 1) throw new Error(`Englische Seite: „${a.slice(0, 60)}“ kommt ${n}-mal vor`); return h.replace(a, () => b); };
const page = (shop, root = shop ? '../' : '', beta = false, lang = 'de') => { const en = lang === 'en'; let h = fs.readFileSync('src/index.template.html', 'utf8').replace(/__ROOT__/g, root).replace('/*FONTS*/', () => fonts).replace('/*BUNDLE*/', () => (shop ? 'window.NB_SHOP=true;\n' : '') + (beta ? 'window.NB_BETA=true;\n' : '') + (en ? 'window.NB_LANG="en";\n' : '') + `window.NB_ROOT=${JSON.stringify(root)};\n` + r[en ? 'en' : 'de']);
  if (beta && shop) { h = h.replace(/<title>[^<]*<\/title>/, () => '<title>Die Notenbrücke · Beta</title>\n' + BETA_HEAD).replace(/<link rel="canonical"[^>]*>\n/, '').replace(/<link rel="alternate" hreflang[^>]*>\n/g, '').replace('<body>', '<body>\n<div id="betaTag" aria-hidden="true">BETA · Testversion</div>'); if (!h.includes('id="betaTag"')) throw new Error('Beta-Schild nicht eingesetzt'); }
  if (en) { for (const [a, b] of [...EN_HEAD_REPLACE, ...EN_BODY_REPLACE]) h = once(h, a, b); h = h.replace(/<script type="application\/ld\+json">[^<]*<\/script>/, () => `<script type="application/ld+json">${JSON.stringify(EN_JSONLD)}</script>`).replace(/<article id="ueber" hidden>[\s\S]*?<\/article>/, () => EN_ARTICLE); }
  if (shop && !beta) h = h.replace('<head>\n', () => '<head>\n' + (en ? LANG_EN(root) : LANG_DE(root)));
  return h; };
fs.mkdirSync('dist/shop', { recursive: true }); fs.mkdirSync('dist/beta', { recursive: true }); fs.writeFileSync('dist/notenbruecke.html', page(false, '', true)); fs.writeFileSync('dist/index.html', page(true, '')); fs.writeFileSync('dist/shop/index.html', page(true)); fs.writeFileSync('dist/beta/index.html', page(true, '../', true));
fs.mkdirSync('dist/en', { recursive: true }); fs.writeFileSync('dist/en/index.html', page(true, '../', false, 'en'));
// Installierbar: Manifest, Symbole und Service Worker liegen neben der Seite.
fs.mkdirSync('dist/icons', { recursive: true }); for (const f of fs.readdirSync('static/icons')) fs.copyFileSync('static/icons/' + f, 'dist/icons/' + f);
fs.mkdirSync('dist/vorlesen', { recursive: true }); for (const k of CLIPS) fs.copyFileSync(`static/vorlesen/${k}.mp3`, `dist/vorlesen/${k}.mp3`);
// Für Suchmaschinen und geteilte Links: robots.txt, sitemap.xml, Vorschaubild (og.png).
for (const f of ['robots.txt', 'sitemap.xml', 'og.png', 'og-en.png', 'google2da601cf9f3e12bc.html']) fs.copyFileSync('static/' + f, 'dist/' + f);
fs.copyFileSync('static/sw.js', 'dist/sw.js'); fs.copyFileSync('static/manifest.webmanifest', 'dist/manifest.webmanifest'); fs.copyFileSync('static/manifest.shop.webmanifest', 'dist/shop/manifest.webmanifest');
{ const m = JSON.parse(fs.readFileSync('static/manifest.shop.webmanifest', 'utf8')); Object.assign(m, { name: 'Notenbrücke', description: 'Learn to read sheet music on the piano and guitar.', lang: 'en' }); fs.writeFileSync('dist/en/manifest.webmanifest', JSON.stringify(m, null, 1)); }
{ const m = JSON.parse(fs.readFileSync('static/manifest.shop.webmanifest', 'utf8')); m.name = 'Die Notenbrücke Beta'; m.short_name = 'Notenbrücke β'; fs.writeFileSync('dist/beta/manifest.webmanifest', JSON.stringify(m, null, 1)); }
// Lehrer-Seite (eigene kleine Seite, gleiche Server-Adresse wie das Spiel)
const api = (fs.readFileSync('src/config.js', 'utf8').match(/API_URL = '([^']*)'/) || [])[1] || '';
const lr = await build({ entryPoints: ['src/lehrer.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2019' });
fs.mkdirSync('dist/lehrer', { recursive: true }); fs.writeFileSync('dist/lehrer/index.html', fs.readFileSync('src/lehrer.template.html', 'utf8').replace("/*API*/''", () => JSON.stringify(api)).replace('/*BUNDLE*/', () => lr.outputFiles[0].text.replace(/<\/script/g, '<\\/script')));
// Pflichtseiten (Impressum, Datenschutz, Widerruf, AGB) und Kündigungsseite
import { pages, missing } from './src/recht.mjs'; import { GEPRUEFT } from './src/anbieter.mjs';
for (const [dir, html] of Object.entries(pages(api))) { fs.mkdirSync('dist/' + dir, { recursive: true }); fs.writeFileSync(`dist/${dir}/index.html`, html); }
import { pagesEn } from './src/recht-en.mjs';
for (const [dir, html] of Object.entries(pagesEn(api))) { fs.mkdirSync('dist/en/' + dir, { recursive: true }); fs.writeFileSync(`dist/en/${dir}/index.html`, html); }
// Ratgeberseiten (Notentest, Anleitungen, Arbeitsblätter): eigene kleine Seiten, eigene Schriftdateien, Einträge in der Sitemap.
import { ratgeber, sitemapEntries } from './src/ratgeber.mjs';
const nt = (await build({ entryPoints: ['src/notentest.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2019' })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
for (const [dir, html] of Object.entries(ratgeber(nt))) { fs.mkdirSync('dist/' + dir, { recursive: true }); fs.writeFileSync(`dist/${dir}/index.html`, html); }
fs.mkdirSync('dist/schrift', { recursive: true }); for (const [n, f] of [['a400', 'atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal'], ['a700', 'atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal'], ['p400', 'press-start-2p/files/press-start-2p-latin-400-normal']]) fs.copyFileSync(`node_modules/@fontsource/${f}.woff2`, `dist/schrift/${n}.woff2`);
fs.writeFileSync('dist/sitemap.xml', fs.readFileSync('static/sitemap.xml', 'utf8').replace('</urlset>', () => sitemapEntries() + '\n</urlset>'));
if (missing().length || !GEPRUEFT) console.log('HINWEIS Pflichtseiten sind noch Entwürfe: ' + (missing().length ? 'es fehlen Angaben in src/anbieter.mjs (' + missing().join(', ') + '); ' : '') + (GEPRUEFT ? '' : 'rechtliche Prüfung steht aus.'));
console.log('Vorlesen:', CLIPS.length, 'Aufnahmen');
console.log('gebaut:', (page(false).length / 1024).toFixed(0), 'KB deutsch,', (page(true, '../', false, 'en').length / 1024).toFixed(0), 'KB englisch (Kauf-Fassung unter / und /shop/, englisch unter /en/, Beta-Fassung unter /beta/, Test-Datei notenbruecke.html)');
