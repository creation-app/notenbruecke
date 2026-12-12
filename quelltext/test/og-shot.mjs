import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await p.goto('file://' + process.cwd() + '/dist/index.html'); await p.waitForTimeout(2500);
await p.evaluate(() => { const s = document.getElementById('sndBtn'); if (s) s.style.display = 'none'; document.querySelectorAll('#screen .tlink, #screen .tmain, #screen .tsigned').forEach(e => e.remove()); const sub = document.querySelector('#screen .sub'); sub.innerHTML = 'Noten lesen lernen als Spiel<br>am Klavier und auf der Gitarre'; sub.style.fontSize = '40px'; sub.style.lineHeight = '1.35'; sub.style.marginTop = '18px'; });
await p.screenshot({ path: process.argv[2] || '/tmp/og.png' }); await b.close();
