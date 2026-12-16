// Server-Tests gegen einen lokal laufenden Worker (npx wrangler dev --local --port 8787, Lehrer-Passwort aus .dev.vars).
import test from 'node:test'; import assert from 'node:assert/strict';
const API = process.env.API || 'http://localhost:8787', T = Date.now().toString(36).slice(-5);
const call = async (path, opt = {}, tok) => { const r = await fetch(API + path, { method: opt.method || (opt.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined }); return { status: r.status, cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) }; };
const state = (stars = 2) => ({ id: 'abc', name: 'Lea', mode: 'abenteuer', levels: { h1: { stars }, h2: { stars: 1 } }, notes: { c1: { box: 3, seen: 5 }, d1: { box: 1, seen: 2 } }, creatures: ['c1', 'd1'], days: { [new Date(Date.now() + 3600000).toISOString().slice(0, 10)]: 420 }, train: { 'play-treble-time': { best: 22, stars: 1, runs: [{ n: 22 }] } } });

test('Konto anlegen, anmelden, Fehlerfälle', async () => {
  const name = 'Lea ' + T;
  let r = await call('/api/register', { body: { name, password: 'geheim1', state: state() } }); assert.equal(r.status, 200); assert.ok(r.token.length > 30); assert.equal(r.rev, 1); assert.equal(r.cors, '*');
  assert.equal((await call('/api/register', { body: { name: name.toUpperCase(), password: 'geheim1' } })).status, 409, 'Name doppelt (auch Groß/Klein)');
  for (const [b, f] of [[{ name: 'L', password: 'geheim1' }, 'name'], [{ name: 'Leo<script>', password: 'geheim1' }, 'name'], [{ name: 'Leo ' + T, password: '123' }, 'password'], [{ name: 'Leo ' + T, password: 'geheim1', email: 'kaputt' }, 'email']]) { const x = await call('/api/register', { body: b }); assert.equal(x.status, 400); assert.equal(x.field, f); }
  r = await call('/api/login', { body: { login: name.toLowerCase(), password: 'geheim1' } }); assert.equal(r.status, 200); assert.equal(r.user.name, name); assert.equal(r.state.levels.h1.stars, 2); assert.equal(r.rev, 1);
  assert.equal((await call('/api/login', { body: { login: name, password: 'falsch!' } })).status, 401); assert.equal((await call('/api/login', { body: { login: 'gibtsnicht' + T, password: 'egal123' } })).status, 401);
  // mit E-Mail
  const mail = `eltern.${T}@example.org`; r = await call('/api/register', { body: { name: 'Mia ' + T, email: mail, password: 'flöte99', state: {} } }); assert.equal(r.status, 200);
  assert.equal((await call('/api/register', { body: { name: 'Mia2 ' + T, email: mail.toUpperCase(), password: 'flöte99' } })).status, 409, 'E-Mail doppelt');
  r = await call('/api/login', { body: { login: mail, password: 'flöte99' } }); assert.equal(r.status, 200); assert.equal(r.user.name, 'Mia ' + T);
});
test('Spielstand speichern, Schutz vor Überschreiben, Abmelden', async () => {
  const name = 'Ben ' + T; const { token } = await call('/api/register', { body: { name, password: 'klavier', state: state(1) } }); const t2 = (await call('/api/login', { body: { login: name, password: 'klavier' } })).token;
  let r = await call('/api/state', { method: 'PUT', body: { state: state(3), rev: 1 } }, token); assert.equal(r.status, 200); assert.equal(r.rev, 2);
  r = await call('/api/state', { method: 'PUT', body: { state: state(2), rev: 1 } }, t2); assert.equal(r.status, 409, 'zweites Gerät mit altem Stand'); assert.equal(r.rev, 2); assert.equal(r.state.levels.h1.stars, 3);
  r = await call('/api/state', {}, t2); assert.equal(r.rev, 2); assert.equal(r.state.levels.h1.stars, 3);
  assert.equal((await call('/api/state', {}, 'quatsch')).status, 401); assert.equal((await call('/api/state', { method: 'PUT', body: { state: 'x', rev: 2 } }, token)).status, 400);
  assert.equal((await call('/api/state', { method: 'PUT', body: { state: { big: 'x'.repeat(400000) }, rev: 2 } }, token)).status, 400, 'zu groß');
  assert.equal((await call('/api/password', { body: { old: 'falsch', password: 'neues123' } }, token)).status, 401); assert.equal((await call('/api/password', { body: { old: 'klavier', password: 'neues123' } }, token)).status, 200);
  assert.equal((await call('/api/login', { body: { login: name, password: 'neues123' } })).status, 200);
  await call('/api/logout', { body: {} }, token); assert.equal((await call('/api/state', {}, token)).status, 401, 'nach Abmelden ungültig'); assert.equal((await call('/api/state', {}, t2)).status, 200, 'anderes Gerät bleibt angemeldet');
});
test('Sperre nach vielen Fehlversuchen', async () => {
  const name = 'Tom ' + T; await call('/api/register', { body: { name, password: 'richtig1' } });
  for (let i = 0; i < 8; i++) await call('/api/login', { body: { login: name, password: 'falsch' + i } });
  const r = await call('/api/login', { body: { login: name, password: 'richtig1' } }); assert.equal(r.status, 429); assert.match(r.error, /warte/);
});
test('Nutzungszahlen und Lehrer-Übersicht', async () => {
  let r = await call('/api/event', { body: { events: [{ e: 'test/level/h1' }, { e: 'test/level/h1' }, { e: 'test/zeit/jump', n: 90 }, { e: 'BÖSE<>' }, { e: 'x'.repeat(100) }] } }); assert.equal(r.n, 3);
  assert.equal((await call('/api/teacher/overview')).status, 401); assert.equal((await call('/api/teacher/login', { body: { password: 'falsch' } })).status, 401);
  const { token } = await call('/api/teacher/login', { body: { password: 'lehrer-test-123' } }); assert.match(token, /^t\.\d+\./);
  r = await call('/api/teacher/overview', {}, token); assert.equal(r.status, 200); const lea = r.users.find(u => u.name === 'Lea ' + T); assert.ok(lea);
  assert.equal(lea.summary.stars, 4); assert.equal(lea.summary.levels, 2); assert.equal(lea.summary.minutesWeek, 7); assert.equal(lea.summary.trainBest, 22); assert.equal(lea.summary.sure, 1); assert.deepEqual(lea.summary.levelStars, { h1: 2, h2: 1 }); assert.ok(!('state' in lea) && !('pw' in lea), 'keine Passwörter in der Übersicht');
  const ev = r.totals.find(s => s.ev === 'test/level/h1'); assert.ok(ev && ev.n >= 2); assert.ok(r.daily.some(s => s.ev === 'test/zeit/jump'), 'Spielzeit auch pro Tag'); assert.ok(!r.daily.some(s => s.ev === 'test/level/h1'), 'Level-Zähler nur als Summe');
  assert.equal((await call(`/api/teacher/user/${lea.id}/password`, { body: { password: 'neu-von-lehrer' } }, token)).status, 200); assert.equal((await call('/api/login', { body: { login: 'Lea ' + T, password: 'neu-von-lehrer' } })).status, 200);
  const one = await call(`/api/teacher/user/${lea.id}`, {}, token); assert.equal(one.state.levels.h1.stars, 2);
  const forged = 't.' + (Date.now() + 99999) + '.abc'; assert.equal((await call('/api/teacher/overview', {}, forged)).status, 401, 'gefälschtes Lehrer-Token');
  const tom = r.users.find(u => u.name === 'Tom ' + T); assert.equal((await call(`/api/teacher/user/${tom.id}`, { method: 'DELETE' }, token)).status, 200); assert.ok(!(await call('/api/teacher/overview', {}, token)).users.some(u => u.name === 'Tom ' + T));
});
test('Zugang: Code erzeugen, einlösen, verlängern, Fehlerfälle, Lehrer-Freischaltung', async () => {
  const { token: tt } = await call('/api/teacher/login', { body: { password: 'lehrer-test-123' } });
  const reg = async n => (await call('/api/register', { body: { name: n + ' ' + T, password: 'geheim1', state: {} } }));
  const a = await reg('Zoe'), b = await reg('Kai');
  assert.equal((await call('/api/access', {}, a.token)).until, 0, 'neues Konto: kein Zugang');
  assert.equal((await call('/api/access')).status, 401);
  assert.equal((await call('/api/teacher/codes', { body: { days: 30, uses: 2 } })).status, 401, 'Codes nur für den Lehrer');
  assert.equal((await call('/api/teacher/codes', { body: { days: 0, uses: 1 } }, tt)).status, 400); assert.equal((await call('/api/teacher/codes', { body: { days: 30, count: 99 } }, tt)).status, 400);
  const mk = await call('/api/teacher/codes', { body: { days: 30, uses: 2, note: 'Klasse 7b' } }, tt); assert.equal(mk.status, 200); const code = mk.codes[0]; assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal((await call('/api/redeem', { body: { code } })).status, 401, 'ohne Konto geht nichts');
  assert.equal((await call('/api/redeem', { body: { code: 'ABCD-EFGH' } }, a.token)).status, 400, 'unbekannter Code');
  let r = await call('/api/redeem', { body: { code: ' ' + code.toLowerCase().replace('-', ' ') } }, a.token); assert.equal(r.status, 200, 'Schreibweise egal'); assert.equal(r.days, 30);
  const d30 = r.until - Date.now(); assert.ok(d30 > 29.9 * 864e5 && d30 < 30.1 * 864e5);
  assert.equal((await call('/api/access', {}, a.token)).until, r.until);
  assert.equal((await call('/api/redeem', { body: { code } }, a.token)).status, 400, 'dasselbe Konto nicht zweimal');
  assert.equal((await call('/api/redeem', { body: { code } }, b.token)).status, 200, 'zweite Einlösung erlaubt');
  const c = await reg('Mo'); r = await call('/api/redeem', { body: { code } }, c.token); assert.equal(r.status, 400); assert.match(r.error, /so oft/, 'Einlösungen aufgebraucht');
  // Verlängerung: zweiter Code addiert sich ans bestehende Ende
  const mk2 = await call('/api/teacher/codes', { body: { days: 10, uses: 1 } }, tt); const before = (await call('/api/access', {}, a.token)).until;
  r = await call('/api/redeem', { body: { code: mk2.codes[0] } }, a.token); assert.equal(r.until - before, 10 * 864e5, 'addiert sich');
  // Teacher-Liste, Übersicht, manuelle Freischaltung, Entziehen
  const list = await call('/api/teacher/codes', {}, tt); const row = list.codes.find(x => x.code === code); assert.equal(row.uses, 2); assert.equal(row.note, 'Klasse 7b');
  const ov = await call('/api/teacher/overview', {}, tt); const zoe = ov.users.find(u => u.name === 'Zoe ' + T); assert.ok(zoe.access > Date.now()); const mo = ov.users.find(u => u.name === 'Mo ' + T); assert.equal(mo.access, 0);
  r = await call(`/api/teacher/user/${mo.id}/access`, { body: { days: 14 } }, tt); assert.equal(r.status, 200); assert.ok(Math.abs((await call('/api/access', {}, c.token)).until - Date.now() - 14 * 864e5) < 5000);
  assert.equal((await call(`/api/teacher/user/${mo.id}/access`, { body: { days: 0 } }, tt)).until, 0); assert.equal((await call('/api/access', {}, c.token)).until, 0, 'Zugang entzogen');
  assert.equal((await call(`/api/teacher/user/${mo.id}/access`, { body: { days: 14 } })).status, 401, 'nur Lehrer');
  // abgelaufener Code und widerrufener Code
  const old = await call('/api/teacher/codes', { body: { days: 5, uses: 1, validDays: 1 } }, tt); assert.equal((await call('/api/redeem', { body: { code: old.codes[0] } }, c.token)).status, 200, 'noch gültig');
  const gone = await call('/api/teacher/codes', { body: { days: 5, uses: 5 } }, tt); assert.equal((await call(`/api/teacher/codes/${gone.codes[0]}`, { method: 'DELETE' }, tt)).status, 200); assert.equal((await call('/api/redeem', { body: { code: gone.codes[0] } }, b.token)).status, 400, 'gelöscht');
});
test('Zugang: Sperre bei vielen falschen Codes', async () => {
  const u = await call('/api/register', { body: { name: 'Rate ' + T, password: 'geheim1', state: {} } });
  for (let i = 0; i < 8; i++) await call('/api/redeem', { body: { code: 'AAAA-AAA' + i } }, u.token);
  const r = await call('/api/redeem', { body: { code: 'AAAA-AAAA' } }, u.token); assert.equal(r.status, 429); assert.match(r.error, /warte/);
});
// ---------- Bezahl-Abo: Stripe wird durch eine kleine Attrappe auf Port 8799 ersetzt (.dev.vars: STRIPE_API und MAIL_API zeigen darauf) ----------
import http from 'node:http'; import crypto from 'node:crypto';
const SECRET = 'whsec_test', seen = []; const mock = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { seen.push({ m: req.method, u: req.url, b, auth: req.headers.authorization }); res.setHeader('Content-Type', 'application/json');
  if (req.url === '/v1/checkout/sessions') return res.end(JSON.stringify({ id: 'cs_1', url: 'https://checkout.stripe.test/c/pay_1' })); if (req.url.startsWith('/v1/subscriptions/')) return res.end(JSON.stringify({ id: 'sub_TEST42', cancel_at_period_end: true })); if (req.url === '/emails') return res.end('{"id":"m1"}'); if (req.url === '/script') return res.end('{"ok":true}'); res.statusCode = 404; res.end('{}'); }); });
const hook = async (type, object, opt = {}) => { const raw = JSON.stringify({ type, data: { object } }), t = opt.t || Math.floor(Date.now() / 1000), sig = opt.sig || crypto.createHmac('sha256', SECRET).update(`${t}.${raw}`).digest('hex');
  const r = await fetch(API + '/api/stripe/webhook', { method: 'POST', headers: { 'Stripe-Signature': `t=${t},v1=${sig}` }, body: raw }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
test('Abo: Checkout, Webhook mit Unterschrift, Zugang, Kündigung ohne Anmeldung', async t => {
  await new Promise(r => mock.listen(8799, r)); t.after(() => mock.close());
  const { token: tt } = await call('/api/teacher/login', { body: { password: 'lehrer-test-123' } }), mail = `abo.${T}@example.org`, name = 'Abo ' + T;
  const reg = await call('/api/register', { body: { name, email: mail, password: 'geheim1', state: {} } }); const ov = await call('/api/teacher/overview', {}, tt), uid = ov.users.find(u => u.name === name).id;
  assert.equal((await call('/api/checkout', { body: { plan: 'month' } })).status, 401, 'Checkout nur mit Konto'); assert.equal((await call('/api/checkout', { body: { plan: 'quatsch' } }, reg.token)).status, 400);
  let r = await call('/api/checkout', { body: { plan: 'year' } }, reg.token); assert.equal(r.status, 200); assert.equal(r.url, 'https://checkout.stripe.test/c/pay_1');
  const sent = new URLSearchParams(seen.find(s => s.u === '/v1/checkout/sessions').b); assert.equal(sent.get('mode'), 'subscription'); assert.equal(sent.get('line_items[0][price]'), 'price_year_test'); assert.equal(sent.get('client_reference_id'), String(uid)); assert.equal(sent.get('subscription_data[metadata][user_id]'), String(uid)); assert.equal(sent.get('customer_email'), mail); assert.match(sent.get('success_url'), /\/shop\/#bezahlt$/); assert.match(sent.get('custom_text[submit][message]'), /zahlungspflichtig/); assert.equal(sent.get('locale'), 'de'); assert.equal(seen.find(s => s.u === '/v1/checkout/sessions').auth, 'Bearer sk_test_123');
  // Englische Seite: Stripe auf Englisch, Rückkehr nach /en/ (gleiche Preise)
  r = await call('/api/checkout', { body: { plan: 'month', lang: 'en' } }, reg.token); assert.equal(r.status, 200); const sentEn = new URLSearchParams(seen.filter(s => s.u === '/v1/checkout/sessions').pop().b);
  assert.equal(sentEn.get('locale'), 'en'); assert.equal(sentEn.get('line_items[0][price]'), 'price_month_test'); assert.match(sentEn.get('success_url'), /\/en\/#bezahlt$/); assert.match(sentEn.get('cancel_url'), /\/en\/$/); assert.match(sentEn.get('custom_text[submit][message]'), /binding order/);
  // Webhook: Unterschrift ist Pflicht
  assert.equal((await hook('customer.subscription.created', {}, { sig: 'abc' })).status, 400, 'falsche Unterschrift'); assert.equal((await hook('customer.subscription.created', {}, { t: Math.floor(Date.now() / 1000) - 4000 })).status, 400, 'zu alt');
  const end = Math.floor(Date.now() / 1000) + 365 * 86400; assert.equal((await hook('checkout.session.completed', { client_reference_id: String(uid), customer: 'cus_1', subscription: 'sub_TEST42', customer_details: { email: mail } })).status, 200);
  assert.equal((await call('/api/access', {}, reg.token)).until, 0, 'vor dem Abo-Ereignis noch kein Zugang');
  const sb = (o = {}) => ({ id: 'sub_TEST42', customer: 'cus_1', status: 'active', cancel_at_period_end: false, metadata: { user_id: String(uid) }, items: { data: [{ current_period_end: end, price: { recurring: { interval: 'year' } } }] }, ...o });
  assert.equal((await hook('customer.subscription.created', sb())).status, 200); assert.equal((await call('/api/access', {}, reg.token)).until, end * 1000, 'Zugang bis Ende des bezahlten Zeitraums');
  let bi = await call('/api/billing', {}, reg.token); assert.deepEqual(bi.sub, { status: 'active', plan: 'year', until: end * 1000, cancel: false });
  assert.equal((await call('/api/checkout', { body: { plan: 'month' } }, reg.token)).status, 409, 'kein zweites Abo');
  // Kündigung ohne Anmeldung
  assert.equal((await call('/api/cancel', { body: { login: '' } })).status, 400); assert.equal((await call('/api/cancel', { body: { login: 'gibt-es-nicht-' + T } })).status, 404);
  r = await call('/api/cancel', { body: { login: name } }); assert.equal(r.status, 200); assert.match(r.ref, /^K-TEST42$/); assert.equal(r.endsAt, end * 1000); assert.equal(r.mailed, true); assert.equal(r.to, mail[0] + '•••@' + mail.split('@')[1], 'Seite erfährt gekürzt, wohin die Mail ging'); assert.equal(r.already, false);
  assert.match(seen.find(s => s.u === '/v1/subscriptions/sub_TEST42').b, /cancel_at_period_end=true/); const em = JSON.parse(seen.find(s => s.u === '/script').b); assert.equal(em.key, 'skript-test'); assert.equal(em.to, mail); assert.match(em.text, /Kündigung ist bei uns eingegangen/); assert.match(em.text, /K-TEST42/);
  bi = await call('/api/billing', {}, reg.token); assert.equal(bi.sub.cancel, true); assert.equal(bi.until, end * 1000, 'Zugang bleibt bis Periodenende');
  r = await call('/api/cancel', { body: { login: mail } }); assert.equal(r.status, 200, 'zweiter Klick (per E-Mail) ist harmlos'); assert.equal(r.already, true, 'zweiter Klick: schon gekündigt'); assert.equal(seen.filter(s => s.u.startsWith('/v1/subscriptions/')).length, 1, 'Stripe wird nur einmal gerufen');
  r = await call('/api/cancel', { body: { login: mail, lang: 'en' } }); assert.equal(r.status, 200); const emEn = JSON.parse(seen.filter(s => s.u === '/script').pop().b); assert.equal(emEn.subject, 'Confirmation of your cancellation'); assert.match(emEn.text, /already been cancelled/); assert.match(emEn.text, /K-TEST42/);
  // Verlängerung und Ende
  assert.equal((await hook('customer.subscription.updated', sb({ cancel_at_period_end: false, items: { data: [{ current_period_end: end + 365 * 86400, price: { recurring: { interval: 'year' } } }] } }))).status, 200); assert.equal((await call('/api/access', {}, reg.token)).until, (end + 365 * 86400) * 1000, 'Verlängerung');
  assert.equal((await hook('customer.subscription.deleted', sb())).status, 200); assert.equal((await call('/api/billing', {}, reg.token)).sub.status, 'canceled'); assert.ok((await call('/api/access', {}, reg.token)).until >= end * 1000, 'Ende entzieht nichts Bezahltes');
  assert.equal((await call('/api/cancel', { body: { login: name } })).status, 404, 'nach Ende kein laufendes Abo mehr');
});

test('Feedback, Wunschliste und Abstürze', async () => {
  let r = await call('/api/feedback/options'); assert.equal(r.status, 200);
  assert.equal((await call('/api/feedback', { body: { kind: 'feedback' } })).status, 400, 'leeres Feedback');
  r = await call('/api/feedback', { body: { kind: 'feedback', stars: 9, wishes: ['Mehr Lieder', 'x'.repeat(200), ...Array(20).fill('W')], issues: ['Zu schwer'], text: ' Super Spiel! ' + T + ' ' + 'y'.repeat(900), meta: { version: '2.19', geraet: 'ipad', boese: 'weg', installiert: true } } }); assert.equal(r.status, 200);
  r = await call('/api/feedback', { body: { kind: 'problem', issues: ['Spiel hängt oder stürzt ab'], text: 'Hängt bei Level 3 ' + T, meta: { wo: 'jump/h3' } } }); assert.equal(r.status, 200);
  for (let i = 0; i < 3; i++) assert.equal((await call('/api/problem', { body: { kind: 'absturz', msg: 'TypeError: x is undefined ' + T, where: 'jump/h3', ver: '2.19', dev: 'ipad/safari', shop: true } })).status, 200);
  assert.equal((await call('/api/problem', { body: { kind: 'absturz' } })).status, 400);
  const { token } = await call('/api/teacher/login', { body: { password: 'lehrer-test-123' } });
  r = await call('/api/teacher/overview?days=7', {}, token); const fb = r.feedback.find(f => f.text.includes('Super Spiel! ' + T)); assert.ok(fb);
  assert.equal(fb.stars, 5); assert.equal(fb.wishes.length, 12); assert.equal(fb.wishes[1].length, 60); assert.equal(fb.text.length, 600); assert.deepEqual(fb.meta, { version: '2.19', geraet: 'ipad', installiert: true }, 'nur erlaubte Angaben');
  const pr = r.feedback.find(f => f.kind === 'problem' && f.text.includes(T)); assert.equal(pr.meta.wo, 'jump/h3');
  const crash = r.problems.find(p => p.msg.includes(T)); assert.equal(crash.n, 3); assert.equal(crash.ver, '2.19'); assert.match(crash.info, /ipad\/safari · jump\/h3 · kauf/);
  assert.equal((await call('/api/teacher/wishes', { body: { wishes: ['Rhythmus', '  ', 'Duett-Modus'] } }, token)).status, 200); assert.deepEqual((await call('/api/feedback/options')).wishes, ['Rhythmus', 'Duett-Modus']);
  assert.equal((await call('/api/teacher/wishes', { body: { wishes: [] } }, token)).status, 200); assert.equal((await call('/api/feedback/options')).wishes, null, 'leere Liste: wieder die Standard-Wünsche');
  assert.equal((await call(`/api/teacher/feedback/${fb.id}`, { body: { done: true } }, token)).status, 200); r = await call('/api/teacher/overview?days=7', {}, token); assert.equal(r.feedback.find(f => f.id === fb.id).done, 1);
  assert.equal((await call(`/api/teacher/feedback/${fb.id}`, { method: 'DELETE' })).status, 401, 'Löschen nur als Lehrer'); assert.equal((await call(`/api/teacher/feedback/${fb.id}`, { method: 'DELETE' }, token)).status, 200);
  r = await call('/api/teacher/overview?days=7', {}, token); assert.ok(!r.feedback.some(f => f.id === fb.id));
});
