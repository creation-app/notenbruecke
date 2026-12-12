import { build } from 'esbuild'; import fs from 'node:fs';
// Vorlesen: fertige Aufnahmen (static/vorlesen/<schlüssel>.mp3, siehe tools/vorlesetexte.mjs). Das Spiel kennt nur die Schlüssel, die es wirklich gibt.
const CLIPS = fs.existsSync('static/vorlesen') ? fs.readdirSync('static/vorlesen').filter(f => /^[0-9a-f]{8}\.mp3$/.test(f)).map(f => f.slice(0, 8)).sort() : [];
const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: process.argv.includes('--min'), write: false, target: 'es2019', define: { NB_CLIPS: JSON.stringify(CLIPS) } });
const font = (pkg, file, fam, w) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/@fontsource/${pkg}/files/${file}`).toString('base64')}) format("woff2")}`;
const fonts = [font('atkinson-hyperlegible', 'atkinson-hyperlegible-latin-400-normal.woff2', 'Atkinson Hyperlegible', 400), font('atkinson-hyperlegible', 'atkinson-hyperlegible-latin-700-normal.woff2', 'Atkinson Hyperlegible', 700), font('press-start-2p', 'press-start-2p-latin-400-normal.woff2', 'Press Start 2P', 400)].join('\n');
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
// Zwei Adressen, ein Spiel: die Test-Fassung (alles frei) und die Kauf-Fassung (Schranke nach den ersten Leveln).
// Ausgeliefert wird nur die Kauf-Fassung (Hauptadresse und /shop/ für alte Links). notenbruecke.html ist die freie Fassung für die Tests und wird nicht veröffentlicht.
// Beta-Fassung (/beta/): dasselbe Spiel mit Konto, Abo und Spielständen der Hauptadresse (gleicher Browser-Speicher, gleicher Service Worker),
// dazu Funktionen zum Ausprobieren (window.NB_BETA): eigene Stücke mit Foto, Vorlesen. Mit Beta-Schild, nicht für Suchmaschinen.
// Die Test-Datei notenbruecke.html hat ebenfalls alles an, damit die Tests auch die Beta-Funktionen prüfen.
const BETA_HEAD = '<meta name="robots" content="noindex, nofollow">\n<style>#betaTag{position:fixed;left:6px;bottom:6px;z-index:9999;pointer-events:none;font:700 13px/1 "Atkinson Hyperlegible",system-ui,sans-serif;letter-spacing:.06em;color:#26364B;background:#FFC94D;border:2px solid #26364B;border-radius:999px;padding:5px 10px;box-shadow:0 1px 4px rgba(0,0,0,.35);opacity:.92}@media (max-width:520px){#betaTag{font-size:11px;padding:3px 7px;left:4px;bottom:4px}}</style>\n';
const page = (shop, root = shop ? '../' : '', beta = false) => { let h = fs.readFileSync('src/index.template.html', 'utf8').replace(/__ROOT__/g, root).replace('/*FONTS*/', () => fonts).replace('/*BUNDLE*/', () => (shop ? 'window.NB_SHOP=true;\n' : '') + (beta ? 'window.NB_BETA=true;\n' : '') + `window.NB_ROOT=${JSON.stringify(root)};\n` + js);
  if (beta && shop) { h = h.replace(/<title>[^<]*<\/title>/, () => '<title>Die Notenbrücke · Beta</title>\n' + BETA_HEAD).replace(/<link rel="canonical"[^>]*>\n/, '').replace('<body>', '<body>\n<div id="betaTag" aria-hidden="true">BETA · Testversion</div>'); if (!h.includes('id="betaTag"')) throw new Error('Beta-Schild nicht eingesetzt'); }
  return h; };
fs.mkdirSync('dist/shop', { recursive: true }); fs.mkdirSync('dist/beta', { recursive: true }); fs.writeFileSync('dist/notenbruecke.html', page(false, '', true)); fs.writeFileSync('dist/index.html', page(true, '')); fs.writeFileSync('dist/shop/index.html', page(true)); fs.writeFileSync('dist/beta/index.html', page(true, '../', true));
// Installierbar: Manifest, Symbole und Service Worker liegen neben der Seite.
fs.mkdirSync('dist/icons', { recursive: true }); for (const f of fs.readdirSync('static/icons')) fs.copyFileSync('static/icons/' + f, 'dist/icons/' + f);
fs.mkdirSync('dist/vorlesen', { recursive: true }); for (const k of CLIPS) fs.copyFileSync(`static/vorlesen/${k}.mp3`, `dist/vorlesen/${k}.mp3`);
// Für Suchmaschinen und geteilte Links: robots.txt, sitemap.xml, Vorschaubild (og.png).
for (const f of ['robots.txt', 'sitemap.xml', 'og.png', 'google2da601cf9f3e12bc.html']) fs.copyFileSync('static/' + f, 'dist/' + f);
fs.copyFileSync('static/sw.js', 'dist/sw.js'); fs.copyFileSync('static/manifest.webmanifest', 'dist/manifest.webmanifest'); fs.copyFileSync('static/manifest.shop.webmanifest', 'dist/shop/manifest.webmanifest');
{ const m = JSON.parse(fs.readFileSync('static/manifest.shop.webmanifest', 'utf8')); m.name = 'Die Notenbrücke Beta'; m.short_name = 'Notenbrücke β'; fs.writeFileSync('dist/beta/manifest.webmanifest', JSON.stringify(m, null, 1)); }
// Lehrer-Seite (eigene kleine Seite, gleiche Server-Adresse wie das Spiel)
const api = (fs.readFileSync('src/config.js', 'utf8').match(/API_URL = '([^']*)'/) || [])[1] || '';
const lr = await build({ entryPoints: ['src/lehrer.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2019' });
fs.mkdirSync('dist/lehrer', { recursive: true }); fs.writeFileSync('dist/lehrer/index.html', fs.readFileSync('src/lehrer.template.html', 'utf8').replace("/*API*/''", () => JSON.stringify(api)).replace('/*BUNDLE*/', () => lr.outputFiles[0].text.replace(/<\/script/g, '<\\/script')));
// Pflichtseiten (Impressum, Datenschutz, Widerruf, AGB) und Kündigungsseite
import { pages, missing } from './src/recht.mjs'; import { GEPRUEFT } from './src/anbieter.mjs';
for (const [dir, html] of Object.entries(pages(api))) { fs.mkdirSync('dist/' + dir, { recursive: true }); fs.writeFileSync(`dist/${dir}/index.html`, html); }
if (missing().length || !GEPRUEFT) console.log('HINWEIS Pflichtseiten sind noch Entwürfe: ' + (missing().length ? 'es fehlen Angaben in src/anbieter.mjs (' + missing().join(', ') + '); ' : '') + (GEPRUEFT ? '' : 'rechtliche Prüfung steht aus.'));
console.log('Vorlesen:', CLIPS.length, 'Aufnahmen');
console.log('gebaut:', (page(false).length / 1024).toFixed(0), 'KB (Kauf-Fassung unter / und /shop/, Beta-Fassung unter /beta/, Test-Datei notenbruecke.html)');
