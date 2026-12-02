// Kauf-Fassung mit eingeschalteter Bezahlfunktion: Abo-Knöpfe, Weg zur Stripe-Seite, Rückkehr mit #bezahlt, Rechtslinks. Server und Stripe werden nachgestellt.
import { chromium } from 'playwright'; import path from 'node:path'; const errors = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
const wait = ms => page.waitForTimeout(ms); let fails = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fails++; };
const srv = { until: 0, plan: null }; await page.route('**/api/**', async route => { const u = new URL(route.request().url()), j = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
  if (u.pathname === '/api/access') return j({ until: srv.until }); if (u.pathname === '/api/event') return j({ ok: true });
  if (u.pathname === '/api/checkout') { srv.plan = JSON.parse(route.request().postData()).plan; return j({ url: 'https://checkout.stripe.test/pay' }); } return j({}, 404); });
await page.route('https://checkout.stripe.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1 id="stripe">Stripe-Attrappe</h1>' }));
await page.goto('file://' + path.resolve('dist/shop/index.html')); await wait(500); await page.click('#screen [data-act="go"]'); await page.fill('#pname', 'Lena'); await page.click('#screen [data-act="ok"]'); await wait(80); await page.click('#screen [data-act="skip"]'); await wait(200);
await page.evaluate(() => { __config.payments = true; for (const id of ['h1', 'h2', 'h3', 'h4', 'h5']) __nb.profile.levels[id] = { stars: 1 }; __nb.save(); __screens.levelCard(__nb, __levels.find(l => l.id === 'h6')); }); await wait(200);
ok(await page.evaluate(() => !document.querySelector('[data-act="month"]').disabled && !document.querySelector('[data-act="year"]').disabled), 'Abo-Knöpfe sind aktiv'); const t = await page.textContent('#screen');
ok(t.includes('verlängert sich automatisch') && t.includes('Umsatzsteuer') && t.includes('Verträge hier kündigen') && t.includes('Impressum') && t.includes('Widerruf') && t.includes('Datenschutz') && t.includes('AGB'), 'Pflichthinweise und Rechtslinks stehen auf der Kaufseite');
ok((await page.$$eval('.legal a', as => as.map(a => a.getAttribute('href')))).includes('../kuendigen/'), 'Kündigungslink zeigt auf die Seite neben dem Spiel'); await page.screenshot({ path: 'shots/b1-kaufseite-aktiv.png' });
await page.click('[data-act="month"]'); await wait(300); ok((await page.textContent('#screen')).includes('Konto') || (await page.$('#reg, [data-act="reg"]')), 'Ohne Konto führt der Knopf zum Konto');
await page.evaluate(() => { __nb.profile.acct = { name: 'Lena', token: 'tok', rev: 1, dirty: false, at: Date.now() }; __nb.save(); __screens.paywall(__nb, null); }); await wait(150);
await Promise.all([page.waitForURL('https://checkout.stripe.test/**'), page.click('[data-act="year"]')]); ok(srv.plan === 'year' && !!(await page.$('#stripe')), 'Jahres-Abo öffnet die Bezahlseite');
// Rückkehr von Stripe: Zugang kommt erst nach einigen Sekunden an (Webhook)
await page.goto('file://' + path.resolve('dist/shop/index.html') + '#bezahlt'); await wait(600); ok((await page.textContent('#screen')).includes('Danke'), 'Rückkehrseite bedankt sich'); ok(!(await page.evaluate(() => __nb.licensed)), 'noch nicht freigeschaltet');
srv.until = Date.now() + 365 * 864e5; await wait(6500); ok(await page.evaluate(() => __nb.licensed), 'Zugang kommt nach dem Webhook an'); await page.evaluate(() => { __config.payments = true; __screens.settings(__nb); }); await wait(150); ok((await page.textContent('#screen')).includes('Abo kündigen'), 'Einstellungen: Abo kündigen');
ok(errors.length === 0, 'keine Konsolenfehler ' + errors.join(' | ')); await browser.close(); console.log(fails ? fails + ' Fehler' : 'alles gut'); process.exit(fails ? 1 : 0);
