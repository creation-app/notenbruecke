// Screenshots der Level-Karte mit „Neue Noten“ (Hilfsskript, kein Test).
import { chromium } from 'playwright'; import path from 'node:path';
const [file = 'dist/notenbruecke.html', out = 'shots/neu', instr = 'klavier', ...ids] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [];
for (const [vw, vh, tag, dsf] of [[1024, 768, 'ipad', 2], [844, 390, 'handy', 2], [390, 844, 'hoch', 2]]) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, hasTouch: tag !== 'ipad' });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(file)); await page.waitForTimeout(500);
  await page.evaluate(i => { const st = __nb.state; const p = { id: 'x', name: 'Test', hero: 0, mode: 'kind', levels: {}, notes: {}, creatures: [], days: {}, seenWorld: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }, seenIntro: true, unlockAll: true, calibrated: true, keys: true, instr: i }; }, instr);
  await page.click('#screen [data-act="go"]'); await page.waitForTimeout(100); await page.fill('#pname', 'Test'); if (instr === 'gitarre') { const g = await page.$('[data-i="gitarre"]'); if (g) await g.click(); }
  await page.click('#screen [data-act="ok"]').catch(() => {}); await page.waitForTimeout(200);
  await page.evaluate(i => { const p = __nb.profile; p.instr = i; p.unlockAll = true; p.seenIntro = true; p.keys = true; __nb.applyProfile(); __nb.licensed = true; if (__config) __config.payments = false; }, instr);
  for (const id of ids) { await page.evaluate(id => { __screens.levelCard(__nb, __lv.findLevel(id)); }, id); await page.waitForTimeout(250); await page.screenshot({ path: `${out}-${tag}-${id}.png` }); }
  await page.close();
}
console.log(errs.length ? errs.join('\n') : 'ok'); await browser.close();
