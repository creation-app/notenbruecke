// Zeichnet Rahmen und Textkarten für Hochformat-Reels im Stil des Spiels (Schriften und Farben aus dem Spiel).
// node test/reel-rahmen.mjs <ordner> '<json>'   json: { "cards": [ { "kicker": "...", "title": "...", "sub": "..." } ] }
// Ergebnis: <ordner>/rahmen.png (1080x1920, Spielfläche ab y=480 wird vom Video überdeckt) und karte-0.png, karte-1.png … (durchsichtig).
// Karten haben immer dieselbe Größe (y 208–456, über dem Spiel) über dem Spiel und innerhalb x 96–984 (Instagram schneidet auf hohen Handys die Seiten ab).
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path';
const [out, spec] = process.argv.slice(2); const { cards } = JSON.parse(spec); fs.mkdirSync(out, { recursive: true });
const font = (pkg, file) => 'data:font/woff2;base64,' + fs.readFileSync(path.resolve(`node_modules/@fontsource/${pkg}/files/${file}`)).toString('base64');
const css = `@font-face{font-family:P;src:url(${font('press-start-2p', 'press-start-2p-latin-400-normal.woff2')})}
@font-face{font-family:A;font-weight:700;src:url(${font('atkinson-hyperlegible', 'atkinson-hyperlegible-latin-700-normal.woff2')})}
*{margin:0;box-sizing:border-box}html,body{width:1080px;height:1920px;background:transparent;overflow:hidden}
.base{position:absolute;inset:0;background:#174B83}
.base:before{content:"";position:absolute;inset:0;background-image:linear-gradient(#ffffff0a 4px,transparent 4px),linear-gradient(90deg,#ffffff0a 4px,transparent 4px);background-size:40px 40px;height:480px}
.logo{position:absolute;top:150px;left:0;right:0;text-align:center;font:32px/1 P;color:#FFD966;letter-spacing:2px;text-shadow:4px 4px 0 #26364B}
.card{position:absolute;left:96px;right:96px;top:208px;height:248px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;background:#FFF1D6;border:6px solid #26364B;box-shadow:10px 10px 0 #26364B;padding:12px 30px 14px}
.k{display:inline-block;background:#FFD966;color:#26364B;font:18px/1 P;padding:8px 10px 7px;margin-bottom:10px;border:3px solid #26364B}
.t{font:700 62px/1.08 A;color:#26364B;letter-spacing:-.3px;text-wrap:balance}.s{font:700 28px/1.2 A;color:#174B83;margin-top:6px}`;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
const shot = async (html, file) => { await page.setContent(`<style>${css}</style>${html}`); await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { const t = document.querySelector('.t'); if (!t) return; let s = 62; const c = t.parentElement, lh = () => parseFloat(getComputedStyle(t).lineHeight); while ((t.offsetHeight > lh() * 2.5 || c.scrollHeight > c.clientHeight) && s > 36) { s -= 2; t.style.fontSize = s + 'px'; } });
  if (await page.evaluate(() => { const c = document.querySelector('.card'); return c && c.scrollHeight > c.clientHeight; })) throw new Error('Text passt nicht in die Karte: ' + file);
  await page.screenshot({ path: path.join(out, file), omitBackground: true }); };
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
await shot('<div class="base"></div><div class="logo">NOTENBRÜCKE</div>', 'rahmen.png');
for (const [i, c] of cards.entries()) await shot(`<div class="card">${c.kicker ? `<div class="k">${esc(c.kicker)}</div>` : ''}<div class="t">${esc(c.title)}</div>${c.sub ? `<div class="s">${esc(c.sub)}</div>` : ''}</div>`, `karte-${i}.png`);
await b.close(); console.log('Rahmen fertig:', out);
