import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const en = process.argv[3] === 'en'; // englisches Vorschaubild: node test/og-shot.mjs static/og-en.png en
await p.goto('file://' + process.cwd() + (en ? '/dist/en/index.html' : '/dist/index.html')); await p.waitForTimeout(2500);
await p.evaluate(EN_SUB => { const s = document.getElementById('sndBtn'); if (s) s.style.display = 'none'; document.querySelectorAll('#screen .tlink, #screen .tmain, #screen .tsigned').forEach(e => e.remove()); const sub = document.querySelector('#screen .sub'); sub.innerHTML = EN_SUB; sub.style.fontSize = '40px'; sub.style.lineHeight = '1.35'; sub.style.marginTop = '18px'; }, en ? 'Learn to read sheet music<br>on piano and guitar – as a game' : 'Noten lesen lernen als Spiel<br>am Klavier und auf der Gitarre');
await p.screenshot({ path: process.argv[2] || '/tmp/og.png' }); await b.close();
