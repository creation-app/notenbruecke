// Server der Notenbrücke: Konten (Name oder E-Mail + Passwort), Spielstand, anonyme Nutzungszahlen, Lehrer-Übersicht.
// Läuft als Cloudflare Worker mit einer D1-Datenbank (SQLite). Keine Cookies: Anmeldung über ein Zugangs-Token.

const DAY = 86400000, SESSION_DAYS = 365, PBKDF2_ITER = 20000, MAX_STATE = 300000;
const NAME_RE = /^[A-Za-z0-9ÄÖÜäöüß][A-Za-z0-9ÄÖÜäöüß _.-]{1,18}[A-Za-z0-9ÄÖÜäöüß]$/, EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/, EV_RE = /^[a-z0-9][a-z0-9/_.+-]{0,63}$/;

const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = n => b64(crypto.getRandomValues(new Uint8Array(n)));
async function sha256(s) { return b64(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function pbkdf2(pw, salt, iter) { const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']); return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iter }, k, 256)); }
export async function hashPw(pw) { const salt = rand(16); return `pbkdf2$${PBKDF2_ITER}$${salt}$${await pbkdf2(pw, salt, PBKDF2_ITER)}`; }
function same(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function checkPw(pw, stored) { const [, iter, salt, h] = String(stored).split('$'); return !!h && same(await pbkdf2(pw, salt, +iter), h); }
async function hmac(secret, msg) { const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); }

// ---------- Bezahl-Abo über Stripe (Checkout-Seite von Stripe, keine Kartendaten auf unserem Server) ----------
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
async function hmacHex(secret, msg) { const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); }
/** Prüft die Unterschrift von Stripe (Header „Stripe-Signature“), damit niemand einen Zugang vortäuschen kann. */
export async function stripeSigOk(secret, header, raw, now = Date.now(), tolerance = 300) {
  const parts = Object.fromEntries(String(header || '').split(',').map(x => x.split('=')).filter(x => x.length === 2)), t = +parts.t; if (!secret || !t || !parts.v1 || Math.abs(now / 1000 - t) > tolerance) return false;
  return same(await hmacHex(secret, `${t}.${raw}`), parts.v1);
}
const form = (o, pre = '', out = []) => { for (const [k, v] of Object.entries(o)) { const key = pre ? `${pre}[${k}]` : k; if (v && typeof v === 'object') form(v, key, out); else if (v !== undefined && v !== null) out.push(encodeURIComponent(key) + '=' + encodeURIComponent(v)); } return out; };
async function stripe(env, path, body) {
  const r = await fetch((env.STRIPE_API || 'https://api.stripe.com') + path, { method: 'POST', headers: { Authorization: 'Bearer ' + env.STRIPE_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form(body).join('&') });
  const j = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, j };
}
/** E-Mail-Adresse gekürzt zeigen (m•••@gmail.com), damit die Kündigungsseite sagt, wohin die Bestätigung ging, ohne die ganze Adresse preiszugeben. */
const maskMail = m => { const [u, d] = String(m || '').split('@'); return d ? u.slice(0, 1) + '•••@' + d : ''; };
/** E-Mail verschicken (optional): entweder über ein Google-Apps-Script mit dem Gmail-Konto des Anbieters (MAIL_SCRIPT_URL + MAIL_SCRIPT_KEY, gratis) oder über Resend (RESEND_API_KEY + MAIL_FROM, braucht eigene Domain). Ohne beides wird nichts verschickt. */
async function mail(env, to, subject, text) {
  if (!to) return false;
  try {
    if (env.MAIL_SCRIPT_URL && env.MAIL_SCRIPT_KEY) { const r = await fetch(env.MAIL_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: env.MAIL_SCRIPT_KEY, to, subject, text }), redirect: 'follow' }); const j = await r.json().catch(() => ({})); return r.ok && j.ok === true; }
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
    const r = await fetch((env.MAIL_API || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }) }); return r.ok;
  } catch (e) { return false; }
}
const fmtDay = t => new Date(t + 3600000).toISOString().slice(0, 10).split('-').reverse().join('.');
/** Stand eines Stripe-Abos in die Datenbank übernehmen und den Zugang bis zum Ende des bezahlten Zeitraums setzen. */
async function applySub(DB, sb, userId, email, now) {
  const item = sb.items && sb.items.data && sb.items.data[0] || {}, endSec = sb.current_period_end || item.current_period_end || 0, plan = (item.price && item.price.recurring && item.price.recurring.interval === 'year') || (sb.plan && sb.plan.interval === 'year') ? 'year' : 'month';
  let uid = userId || +(sb.metadata && sb.metadata.user_id) || 0;
  if (!uid) { const r = await DB.prepare('SELECT user_id FROM subs WHERE sub = ? OR customer = ?').bind(sb.id || '', sb.customer || '').first(); uid = r ? r.user_id : 0; }
  if (!uid || !(await DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(uid).first())) return false;
  const old = await DB.prepare('SELECT email, canceled_at FROM subs WHERE user_id = ?').bind(uid).first(), end = endSec * 1000;
  await DB.prepare('INSERT INTO subs (user_id, customer, sub, status, plan, period_end, cancel, canceled_at, email, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET customer = excluded.customer, sub = excluded.sub, status = excluded.status, plan = excluded.plan, period_end = excluded.period_end, cancel = excluded.cancel, email = CASE WHEN excluded.email != \'\' THEN excluded.email ELSE subs.email END, updated = excluded.updated')
    .bind(uid, sb.customer || '', sb.id || '', sb.status || '', plan, end, sb.cancel_at_period_end || sb.status === 'canceled' ? 1 : 0, (old && old.canceled_at) || 0, email || (old && old.email) || '', now).run();
  if (end > now && ['active', 'trialing', 'past_due', 'canceled'].includes(sb.status)) { const cur = await accessUntil(DB, uid); if (end > cur) await DB.prepare('INSERT INTO access (user_id, until, source) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET until = excluded.until, source = excluded.source').bind(uid, end, 'abo').run(); }
  return true;
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Max-Age': '86400' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const fail = (status, msg, extra = {}) => json({ error: msg, ...extra }, status);
const today = (t = Date.now()) => new Date(t + 3600000).toISOString().slice(0, 10); // deutsche Zeit (Winterzeit) reicht für Tageszählung

/** Kurzfassung eines Spielstands für die Lehrer-Übersicht. */
export function summarize(p, now = Date.now()) {
  p = p && typeof p === 'object' ? p : {}; const lv = p.levels || {}, days = p.days || {}, train = p.train || {};
  const lstars = Object.values(lv).reduce((a, l) => a + ((l && l.stars) || 0), 0), tstars = Object.values(train).reduce((a, t) => a + ((t && t.stars) || 0), 0);
  let week = 0; for (let i = 0; i < 7; i++) week += +days[today(now - i * DAY)] || 0;
  const dk = Object.keys(days).filter(k => days[k] >= 60).sort(), notes = Object.values(p.notes || {}), tbest = Math.max((train['play-treble-time'] || {}).best || 0, (train['play-gall-time'] || {}).best || 0);
  return { stars: lstars + tstars, levels: Object.keys(lv).filter(k => lv[k] && lv[k].stars > 0).length, creatures: (p.creatures || []).length, minutesTotal: Math.round(Object.values(days).reduce((a, s) => a + (+s || 0), 0) / 60),
    minutesWeek: Math.round(week / 60), lastDay: dk[dk.length - 1] || null, daysPlayed: dk.length, mode: p.mode || null, sure: notes.filter(n => n && n.box >= 3).length, seenNotes: notes.length,
    trainBest: tbest, instr: p.instr === 'gitarre' ? 'gitarre' : 'klavier', trainRuns: Object.values(train).reduce((a, t) => a + ((t && t.runs && t.runs.length) || 0), 0), stars3: Object.values(lv).filter(l => l && l.stars >= 3).length,
    levelStars: Object.fromEntries(Object.entries(lv).map(([k, l]) => [k, (l && l.stars) || 0])) };
}

async function body(req) { try { const t = await req.text(); if (t.length > MAX_STATE + 2000) return null; return JSON.parse(t || '{}'); } catch (e) { return null; } }
function cleanState(s) { if (!s || typeof s !== 'object' || Array.isArray(s)) return null; const t = JSON.stringify(s); return t.length > MAX_STATE ? null : t; }

async function session(env, req) {
  const m = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || ''); if (!m) return null;
  const row = await env.DB.prepare('SELECT s.user_id AS id, s.expires FROM sessions s WHERE s.token = ?').bind(await sha256(m[1])).first();
  return row && row.expires > Date.now() ? row.id : null;
}
async function newSession(env, userId) { const tok = rand(32); await env.DB.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)').bind(await sha256(tok), userId, Date.now() + SESSION_DAYS * DAY).run(); return tok; }
const pub = u => ({ name: u.name, email: u.email || null });
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1: leichter abzuschreiben
export const newCode = () => { const b = crypto.getRandomValues(new Uint8Array(8)); let c = ''; for (const x of b) c += CODE_CHARS[x & 31]; return c.slice(0, 4) + '-' + c.slice(4); };
export const normCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); // Groß/Klein, Bindestrich und Leerzeichen egal
const pretty = c => c.slice(0, 4) + '-' + c.slice(4);
async function accessUntil(DB, id) { const r = await DB.prepare('SELECT until FROM access WHERE user_id = ?').bind(id).first(); return r ? r.until : 0; }
async function grant(DB, id, days, source, now) { const cur = await accessUntil(DB, id), until = Math.max(now, cur) + days * DAY; await DB.prepare('INSERT INTO access (user_id, until, source) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET until = excluded.until, source = excluded.source').bind(id, until, source).run(); return until; }

async function teacherOk(env, req) {
  const m = /^Bearer t\.(\d+)\.(.+)$/.exec(req.headers.get('Authorization') || ''); if (!m || !env.LEHRER_PASSWORT) return false;
  return +m[1] > Date.now() && same(await hmac(env.LEHRER_PASSWORT + '|lehrer', m[1]), m[2]);
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, ''), now = Date.now(), DB = env.DB;
    try {
      if (path === '' || path === '/api' || path === '/api/health') return json({ ok: true, name: 'Notenbrücke', time: now });

      // ---------- Konto anlegen: Name + Passwort, E-Mail freiwillig. Der bisherige Spielstand wird mitgeschickt. ----------
      if (path === '/api/register' && req.method === 'POST') {
        const b = await body(req); if (!b) return fail(400, 'Ungültige Anfrage.');
        const name = String(b.name || '').trim().replace(/\s+/g, ' '), email = String(b.email || '').trim() || null, pw = String(b.password || ''), st = cleanState(b.state || {});
        if (!NAME_RE.test(name)) return fail(400, 'Der Benutzername braucht 3 bis 20 Zeichen: Buchstaben, Zahlen, Leerzeichen, Punkt, Strich.', { field: 'name' });
        if (email && !EMAIL_RE.test(email)) return fail(400, 'Diese E-Mail-Adresse sieht nicht richtig aus.', { field: 'email' });
        if (pw.length < 6 || pw.length > 100) return fail(400, 'Das Passwort braucht mindestens 6 Zeichen.', { field: 'password' });
        if (!st) return fail(400, 'Der Spielstand ist zu groß oder kaputt.');
        if (await DB.prepare('SELECT 1 FROM users WHERE name = ?').bind(name).first()) return fail(409, 'Diesen Benutzernamen gibt es schon. Bitte wähle einen anderen.', { field: 'name' });
        if (email && await DB.prepare('SELECT 1 FROM users WHERE email = ? OR name = ?').bind(email, email).first()) return fail(409, 'Mit dieser E-Mail gibt es schon ein Konto.', { field: 'email' });
        const r = await DB.prepare('INSERT INTO users (name, email, pw, state, rev, summary, created, seen) VALUES (?, ?, ?, ?, 1, ?, ?, ?)').bind(name, email, await hashPw(pw), st, JSON.stringify(summarize(JSON.parse(st), now)), now, now).run();
        const id = r.meta.last_row_id; return json({ token: await newSession(env, id), user: { name, email }, rev: 1 });
      }

      // ---------- Anmelden mit Benutzername oder E-Mail ----------
      if (path === '/api/login' && req.method === 'POST') {
        const b = await body(req); if (!b) return fail(400, 'Ungültige Anfrage.'); const login = String(b.login || '').trim(), pw = String(b.password || '');
        const u = login ? await DB.prepare('SELECT * FROM users WHERE name = ? OR email = ?').bind(login, login).first() : null;
        if (u && u.lock_until > now) return fail(429, `Zu viele Versuche. Bitte warte ${Math.ceil((u.lock_until - now) / 60000)} Minuten.`);
        if (!u || !(await checkPw(pw, u.pw))) {
          if (u) { const f = u.fails + 1; await DB.prepare('UPDATE users SET fails = ?, lock_until = ? WHERE id = ?').bind(f >= 8 ? 0 : f, f >= 8 ? now + 10 * 60000 : 0, u.id).run(); }
          return fail(401, 'Benutzername oder Passwort stimmt nicht.');
        }
        await DB.prepare('UPDATE users SET fails = 0, lock_until = 0, seen = ? WHERE id = ?').bind(now, u.id).run();
        return json({ token: await newSession(env, u.id), user: pub(u), state: JSON.parse(u.state), rev: u.rev });
      }

      // ---------- Spielstand lesen und speichern (mit Versionsnummer gegen Überschreiben) ----------
      if (path === '/api/state') {
        const id = await session(env, req); if (!id) return fail(401, 'Bitte melde dich neu an.', { relogin: true });
        if (req.method === 'GET') { const u = await DB.prepare('SELECT name, email, state, rev FROM users WHERE id = ?').bind(id).first(); if (!u) return fail(401, 'Konto nicht gefunden.', { relogin: true }); await DB.prepare('UPDATE users SET seen = ? WHERE id = ?').bind(now, id).run(); return json({ user: pub(u), state: JSON.parse(u.state), rev: u.rev }); }
        if (req.method === 'PUT') {
          const b = await body(req), st = b && cleanState(b.state); if (!st) return fail(400, 'Der Spielstand ist zu groß oder kaputt.');
          const r = await DB.prepare('UPDATE users SET state = ?, rev = rev + 1, summary = ?, seen = ? WHERE id = ? AND rev = ?').bind(st, JSON.stringify(summarize(JSON.parse(st), now)), now, id, +b.rev || 0).run();
          if (!r.meta.changes) { const u = await DB.prepare('SELECT state, rev FROM users WHERE id = ?').bind(id).first(); if (!u) return fail(401, 'Konto nicht gefunden.', { relogin: true }); return fail(409, 'Auf einem anderen Gerät wurde inzwischen gespielt.', { state: JSON.parse(u.state), rev: u.rev }); }
          return json({ rev: (+b.rev || 0) + 1 });
        }
      }
      // ---------- Zugang: Enddatum abfragen, Gutschein-Code einlösen ----------
      if (path === '/api/access' && req.method === 'GET') { const id = await session(env, req); if (!id) return fail(401, 'Bitte melde dich neu an.', { relogin: true }); return json({ until: await accessUntil(DB, id), now }); }
      if (path === '/api/redeem' && req.method === 'POST') {
        const id = await session(env, req); if (!id) return fail(401, 'Bitte melde dich neu an.', { relogin: true });
        const lk = await DB.prepare('SELECT v FROM kv WHERE k = ?').bind('redeem:' + id).first(), st = lk ? JSON.parse(lk.v) : { f: 0, until: 0 };
        if (st.until > now) return fail(429, `Zu viele falsche Codes. Bitte warte ${Math.ceil((st.until - now) / 60000)} Minuten.`);
        const b = await body(req) || {}, code = normCode(b.code), bad = async msg => { st.f++; if (st.f >= 8) { st.f = 0; st.until = now + 15 * 60000; } await DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('redeem:' + id, JSON.stringify(st)).run(); return fail(400, msg); };
        if (code.length !== 8) return bad('Dieser Code sieht nicht richtig aus. Er hat 8 Zeichen, zum Beispiel K7QM-4XPD.');
        const c = await DB.prepare('SELECT * FROM codes WHERE code = ?').bind(code).first(); if (!c) return bad('Diesen Code gibt es nicht. Bitte prüfe die Schreibweise.');
        if (c.valid_until && c.valid_until < now) return fail(400, 'Dieser Code ist abgelaufen.');
        if (await DB.prepare('SELECT 1 FROM redemptions WHERE code = ? AND user_id = ?').bind(code, id).first()) return fail(400, 'Diesen Code hast du schon eingelöst.');
        const r = await DB.prepare('UPDATE codes SET uses = uses + 1 WHERE code = ? AND uses < max_uses').bind(code).run(); if (!r.meta.changes) return fail(400, 'Dieser Code wurde schon so oft benutzt, wie er erlaubt ist.');
        await DB.prepare('INSERT INTO redemptions (code, user_id, at) VALUES (?, ?, ?)').bind(code, id, now).run();
        await DB.prepare('DELETE FROM kv WHERE k = ?').bind('redeem:' + id).run(); const until = await grant(DB, id, c.days, 'code', now); return json({ until, days: c.days });
      }
      // ---------- Abo abschließen: Stripe-Checkout-Seite anlegen, die Adresse zurückgeben ----------
      if (path === '/api/checkout' && req.method === 'POST') {
        if (!env.STRIPE_KEY) return fail(503, 'Der Kauf ist noch nicht freigeschaltet.');
        const id = await session(env, req); if (!id) return fail(401, 'Bitte melde dich an, damit dein Abo zu deinem Konto gehört.', { relogin: true });
        const b = await body(req) || {}, price = b.plan === 'year' ? env.STRIPE_PRICE_YEAR : b.plan === 'month' ? env.STRIPE_PRICE_MONTH : ''; if (!price) return fail(400, 'Unbekannter Tarif.');
        const u = await DB.prepare('SELECT name, email FROM users WHERE id = ?').bind(id).first(); if (!u) return fail(401, 'Konto nicht gefunden.', { relogin: true });
        const cur = await DB.prepare('SELECT status, cancel FROM subs WHERE user_id = ?').bind(id).first(); if (cur && ['active', 'trialing', 'past_due'].includes(cur.status) && !cur.cancel) return fail(409, 'Du hast schon ein laufendes Abo.');
        // Rückkehr zur Seite, von der der Kauf kam (alte Adresse oder notenbruecke.de); sonst SITE_URL.
        const org = req.headers.get('Origin') || '', site = /^https:\/\/(www\.)?notenbruecke\.de$/.test(org) ? org : org === 'https://creation-app.github.io' ? org + '/notenbruecke' : (env.SITE_URL || '').replace(/\/+$/, '');
        // Englische Seite (/en/): Stripe auf Englisch, Rückkehr nach /en/. Preise und Produkte sind dieselben.
        const en = b.lang === 'en', back = site + (en ? '/en/' : '/shop/');
        const r = await stripe(env, '/v1/checkout/sessions', { mode: 'subscription', 'line_items': { 0: { price, quantity: 1 } }, client_reference_id: String(id), customer_email: u.email || undefined, locale: en ? 'en' : 'de', billing_address_collection: 'auto',
          success_url: back + '#bezahlt', cancel_url: back, subscription_data: { metadata: { user_id: String(id) } },
          custom_text: { submit: { message: en ? 'By clicking “Subscribe” you place a binding order with an obligation to pay. The subscription renews automatically until you cancel it. You can cancel at any time online at ' + site + '/en/cancel/ . Withdrawal: ' + site + '/en/withdrawal/'
            : 'Mit Klick auf „Abonnieren“ bestellst du zahlungspflichtig. Das Abo verlängert sich automatisch, bis du es kündigst. Kündigen kannst du jederzeit online unter ' + site + '/kuendigen/ . Widerruf: ' + site + '/widerruf/' } } });
        if (!r.ok || !r.j.url) return fail(502, 'Die Bezahlseite konnte gerade nicht geöffnet werden. Bitte versuche es später nochmal.'); return json({ url: r.j.url });
      }
      // ---------- Stripe meldet: bezahlt, verlängert, gekündigt (Unterschrift wird geprüft) ----------
      if (path === '/api/stripe/webhook' && req.method === 'POST') {
        const raw = await req.text(); if (!(await stripeSigOk(env.STRIPE_WEBHOOK_SECRET, req.headers.get('Stripe-Signature'), raw, now))) return fail(400, 'Ungültige Unterschrift.');
        let ev; try { ev = JSON.parse(raw); } catch (e) { return fail(400, 'Ungültige Anfrage.'); } const o = ev && ev.data && ev.data.object || {};
        if (ev.type === 'checkout.session.completed' && o.subscription) {
          const uid = +o.client_reference_id || 0, email = (o.customer_details && o.customer_details.email) || o.customer_email || ''; if (uid) await DB.prepare('INSERT INTO subs (user_id, customer, sub, email, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET customer = excluded.customer, sub = excluded.sub, email = excluded.email, updated = excluded.updated').bind(uid, o.customer || '', o.subscription, email, now).run();
        } else if (/^customer\.subscription\.(created|updated|deleted)$/.test(ev.type || '')) await applySub(DB, ev.type.endsWith('deleted') ? { ...o, status: 'canceled', cancel_at_period_end: true } : o, 0, '', now);
        return json({ received: true });
      }
      // ---------- Abo-Stand für das eigene Konto ----------
      if (path === '/api/billing' && req.method === 'GET') {
        const id = await session(env, req); if (!id) return fail(401, 'Bitte melde dich neu an.', { relogin: true }); const r = await DB.prepare('SELECT status, plan, period_end, cancel FROM subs WHERE user_id = ?').bind(id).first();
        return json({ sub: r ? { status: r.status, plan: r.plan, until: r.period_end, cancel: !!r.cancel } : null, until: await accessUntil(DB, id) });
      }
      // ---------- Kündigung ohne Anmeldung (Kündigungsbutton nach § 312k BGB): Konto-Angabe genügt, gekündigt wird zum Ende des bezahlten Zeitraums ----------
      if (path === '/api/cancel' && req.method === 'POST') {
        if (!env.STRIPE_KEY) return fail(503, 'Es gibt noch keine Abos.');
        const ip = req.headers.get('CF-Connecting-IP') || 'x', key = 'cancel:' + (await sha256(ip)).slice(0, 16) + ':' + today(now), lim = await DB.prepare('SELECT v FROM kv WHERE k = ?').bind(key).first(), n = lim ? +lim.v : 0;
        if (n >= 20) return fail(429, 'Zu viele Versuche heute. Bitte schreibe uns eine E-Mail.'); await DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(key, String(n + 1)).run();
        const b = await body(req) || {}, login = String(b.login || '').trim(); if (!login) return fail(400, 'Bitte gib den Benutzernamen oder die E-Mail-Adresse deines Kontos ein.');
        const row = await DB.prepare('SELECT s.* FROM subs s JOIN users u ON u.id = s.user_id WHERE (u.name = ? OR u.email = ? OR s.email = ?) AND s.sub != \'\' ORDER BY s.updated DESC LIMIT 1').bind(login, login, login).first();
        if (!row || !['active', 'trialing', 'past_due'].includes(row.status)) return fail(404, 'Zu dieser Angabe gibt es kein laufendes Abo. Prüfe die Schreibweise oder schreibe uns eine E-Mail.');
        const r = row.cancel ? { ok: true, j: {} } : await stripe(env, '/v1/subscriptions/' + encodeURIComponent(row.sub), { cancel_at_period_end: 'true' }); if (!r.ok) return fail(502, 'Die Kündigung konnte gerade nicht ausgeführt werden. Bitte versuche es später nochmal oder schreibe uns eine E-Mail.');
        await DB.prepare('UPDATE subs SET cancel = 1, canceled_at = CASE WHEN canceled_at = 0 THEN ? ELSE canceled_at END, updated = ? WHERE user_id = ?').bind(now, now, row.user_id).run();
        const en = b.lang === 'en', ref = 'K-' + String(row.sub).slice(-6).toUpperCase(), stamp = new Date(now).toLocaleString(en ? 'en-GB' : 'de-DE', { timeZone: 'Europe/Berlin' }), text = en
          ? `Hello,\n\n${row.cancel ? 'your subscription had already been cancelled. Here is the confirmation once more:' : 'we have received your cancellation.'}\n\nContract: “Die Notenbrücke” subscription (${row.plan === 'year' ? 'yearly' : 'monthly'}), reference ${ref}\nDeclared on: ${stamp} (German time)\nThe subscription ends on: ${new Date(row.period_end).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' })}. Until then you can keep using the full version. After that nothing more will be charged, and your progress is kept.\n\nBest wishes\nNotenbrücke · https://notenbruecke.de/en/\n`
          : `Hallo,\n\n${row.cancel ? 'dein Abo war bereits gekündigt. Hier noch einmal die Bestätigung:' : 'deine Kündigung ist bei uns eingegangen.'}\n\nVertrag: Abo „Die Notenbrücke“ (${row.plan === 'year' ? 'Jahr' : 'Monat'}), Referenz ${ref}\nErklärt am: ${stamp}\nDas Abo endet am: ${fmtDay(row.period_end)}. Bis dahin kannst du die Vollversion weiter nutzen. Danach wird nichts mehr abgebucht, dein Spielstand bleibt erhalten.\n\nViele Grüße\nDie Notenbrücke · https://notenbruecke.de\n`;
        const mailed = await mail(env, row.email, en ? 'Confirmation of your cancellation' : 'Bestätigung deiner Kündigung', text); return json({ ok: true, ref, at: now, stamp, endsAt: row.period_end, plan: row.plan, mailed, to: mailed ? maskMail(row.email) : '', already: !!row.cancel });
      }
      if (path === '/api/logout' && req.method === 'POST') { const m = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || ''); if (m) await DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha256(m[1])).run(); return json({ ok: true }); }
      if (path === '/api/password' && req.method === 'POST') {
        const id = await session(env, req); if (!id) return fail(401, 'Bitte melde dich neu an.', { relogin: true }); const b = await body(req) || {}; const u = await DB.prepare('SELECT pw FROM users WHERE id = ?').bind(id).first();
        if (!u || !(await checkPw(String(b.old || ''), u.pw))) return fail(401, 'Das bisherige Passwort stimmt nicht.'); const pw = String(b.password || ''); if (pw.length < 6 || pw.length > 100) return fail(400, 'Das Passwort braucht mindestens 6 Zeichen.');
        await DB.prepare('UPDATE users SET pw = ? WHERE id = ?').bind(await hashPw(pw), id).run(); return json({ ok: true });
      }

      // ---------- Anonyme Nutzungszahlen (ohne Personenbezug, ohne Cookies) ----------
      if (path === '/api/event' && req.method === 'POST') {
        const b = await body(req); const list = b && Array.isArray(b.events) ? b.events.slice(0, 40) : []; const d = today(now), stmts = [];
        for (const e of list) { const ev = String((e && e.e) || ''), n = Math.max(1, Math.min(600, Math.round(+e.n || 1))); if (EV_RE.test(ev)) stmts.push(DB.prepare('INSERT INTO stats (day, ev, n) VALUES (?, ?, ?) ON CONFLICT(day, ev) DO UPDATE SET n = n + excluded.n').bind(d, ev, n)); }
        if (stmts.length) await DB.batch(stmts); return json({ ok: true, n: stmts.length });
      }
      // ---------- Feedback und Wünsche (anonym) ----------
      if (path === '/api/feedback/options' && req.method === 'GET') { const w = await DB.prepare("SELECT v FROM kv WHERE k = 'fb_wishes'").first(); return json({ wishes: w ? JSON.parse(w.v) : null }); }
      if (path === '/api/feedback' && req.method === 'POST') {
        const b = await body(req) || {}, kind = b.kind === 'problem' ? 'problem' : 'feedback', stars = Math.max(0, Math.min(5, Math.round(+b.stars || 0)));
        const list = (x, max) => (Array.isArray(x) ? x : []).map(v => String(v).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, max);
        const wishes = list(b.wishes, 12), issues = list(b.issues, 10), text = String(b.text || '').replace(/\r/g, '').trim().slice(0, 600), m = b.meta && typeof b.meta === 'object' ? b.meta : {}, meta = {};
        for (const k of ['version', 'fassung', 'geraet', 'browser', 'installiert', 'instrument', 'level', 'tage', 'konto', 'vollversion', 'eingabe', 'wo', 'sprache']) if (m[k] != null) meta[k] = typeof m[k] === 'boolean' ? m[k] : String(m[k]).slice(0, 40);
        if (!stars && !wishes.length && !issues.length && !text) return fail(400, 'Das Feedback ist leer.');
        const key = 'fb_day_' + today(now), c = await DB.prepare('SELECT v FROM kv WHERE k = ?').bind(key).first(), cnt = c ? +c.v : 0; if (cnt >= 3000) return fail(429, 'Heute kamen sehr viele Rückmeldungen. Bitte versuch es morgen nochmal.');
        await DB.batch([DB.prepare('INSERT INTO feedback (at, kind, stars, wishes, issues, text, meta) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(now, kind, stars, JSON.stringify(wishes), JSON.stringify(issues), text, JSON.stringify(meta)),
          DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(key, String(cnt + 1))]);
        return json({ ok: true });
      }
      // ---------- Probleme: Abstürze im Spiel (Meldungstext, Version, Gerätetyp) ----------
      if (path === '/api/problem' && req.method === 'POST') {
        const b = await body(req) || {}, kind = String(b.kind || 'fehler').replace(/[^a-z-]/g, '').slice(0, 20) || 'fehler', msg = String(b.msg || '').replace(/\s+/g, ' ').slice(0, 300), ver = String(b.ver || '').slice(0, 20), info = [String(b.dev || '').slice(0, 40), String(b.where || '').slice(0, 60), b.shop ? 'kauf' : 'test'].join(' · ');
        if (!msg) return fail(400, 'Leer.'); const sig = (await sha256(kind + '|' + msg + '|' + ver)).slice(0, 22), d = today(now);
        const c = await DB.prepare("SELECT v FROM kv WHERE k = ?").bind('pr_day_' + d).first(), cnt = c ? +c.v : 0; if (cnt >= 20000) return json({ ok: true, skipped: true });
        await DB.batch([DB.prepare('INSERT INTO problems (day, sig, kind, msg, ver, info, n) VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT(day, sig) DO UPDATE SET n = n + 1, info = excluded.info').bind(d, sig, kind, msg, ver, info),
          DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('pr_day_' + d, String(cnt + 1))]);
        return json({ ok: true });
      }

      // ---------- Lehrer ----------
      if (path === '/api/teacher/login' && req.method === 'POST') {
        if (!env.LEHRER_PASSWORT) return fail(503, 'Auf dem Server ist noch kein Lehrer-Passwort eingetragen.');
        const lock = await DB.prepare("SELECT v FROM kv WHERE k = 'lehrer_lock'").first(); const lk = lock ? JSON.parse(lock.v) : { f: 0, until: 0 };
        if (lk.until > now) return fail(429, `Zu viele Versuche. Bitte warte ${Math.ceil((lk.until - now) / 60000)} Minuten.`);
        const b = await body(req) || {};
        if (!same(await sha256(String(b.password || '')), await sha256(env.LEHRER_PASSWORT))) { lk.f++; if (lk.f >= 6) { lk.f = 0; lk.until = now + 15 * 60000; } await DB.prepare("INSERT INTO kv (k, v) VALUES ('lehrer_lock', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(lk)).run(); return fail(401, 'Das Lehrer-Passwort stimmt nicht.'); }
        await DB.prepare("DELETE FROM kv WHERE k = 'lehrer_lock'").run(); const exp = now + 12 * 3600000; return json({ token: `t.${exp}.${await hmac(env.LEHRER_PASSWORT + '|lehrer', String(exp))}` });
      }
      if (path.startsWith('/api/teacher/')) {
        if (!(await teacherOk(env, req))) return fail(401, 'Bitte melde dich als Lehrer neu an.', { relogin: true });
        if (path === '/api/teacher/overview' && req.method === 'GET') {
          const days = Math.max(7, Math.min(365, +url.searchParams.get('days') || 60)), from = today(now - days * DAY);
          const users = (await DB.prepare('SELECT u.id, u.name, u.email, u.created, u.seen, u.summary, COALESCE(a.until, 0) AS access FROM users u LEFT JOIN access a ON a.user_id = u.id ORDER BY u.seen DESC').all()).results.map(u => ({ ...u, summary: JSON.parse(u.summary || '{}') }));
          { const old = today(now - 730 * DAY); await DB.batch([DB.prepare('DELETE FROM stats WHERE day < ?').bind(old), DB.prepare('DELETE FROM problems WHERE day < ?').bind(old), DB.prepare('DELETE FROM feedback WHERE at < ?').bind(now - 730 * DAY)]); } // nach zwei Jahren löschen (Datenschutz)
          const totals = (await DB.prepare('SELECT ev, SUM(n) AS n FROM stats WHERE day >= ? GROUP BY ev').bind(from).all()).results;
          const daily = (await DB.prepare("SELECT day, ev, n FROM stats WHERE day >= ? AND (ev LIKE '%/start' OR ev LIKE '%/zeit/%' OR ev LIKE '%/tag/aktiv' OR ev LIKE '%/weg/1-profil-angelegt' OR ev LIKE '%/weg/9-abo-bezahlt' OR ev LIKE '%/problem/%') ORDER BY day").bind(from).all()).results;
          const problems = (await DB.prepare('SELECT sig, kind, msg, ver, MAX(info) AS info, SUM(n) AS n, MIN(day) AS first, MAX(day) AS last FROM problems WHERE day >= ? GROUP BY sig ORDER BY n DESC LIMIT 100').bind(from).all()).results;
          const feedback = (await DB.prepare('SELECT id, at, kind, stars, wishes, issues, text, meta, done FROM feedback WHERE at >= ? ORDER BY at DESC LIMIT 1000').bind(now - days * DAY).all()).results.map(f => ({ ...f, wishes: JSON.parse(f.wishes || '[]'), issues: JSON.parse(f.issues || '[]'), meta: JSON.parse(f.meta || '{}') }));
          const w = await DB.prepare("SELECT v FROM kv WHERE k = 'fb_wishes'").first();
          return json({ users, totals, daily, problems, feedback, wishes: w ? JSON.parse(w.v) : null, from, now });
        }
        if (path === '/api/teacher/codes' && req.method === 'POST') {
          const b = await body(req) || {}, days = Math.round(+b.days), uses = Math.round(+b.uses || 1), count = Math.round(+b.count || 1), valid = Math.round(+b.validDays || 0), note = String(b.note || '').slice(0, 80);
          if (!(days >= 1 && days <= 730)) return fail(400, 'Die Laufzeit muss zwischen 1 und 730 Tagen liegen.'); if (!(uses >= 1 && uses <= 1000)) return fail(400, 'Die Zahl der Einlösungen muss zwischen 1 und 1000 liegen.'); if (!(count >= 1 && count <= 50)) return fail(400, 'Es gehen 1 bis 50 Codes auf einmal.');
          const out = []; for (let i = 0; i < count; i++) { const code = normCode(newCode()); await DB.prepare('INSERT INTO codes (code, days, max_uses, uses, valid_until, note, created) VALUES (?, ?, ?, 0, ?, ?, ?)').bind(code, days, uses, valid ? now + valid * DAY : 0, note, now).run(); out.push(pretty(code)); }
          return json({ codes: out, days, uses });
        }
        const mf = /^\/api\/teacher\/feedback\/(\d+)$/.exec(path);
        if (mf && req.method === 'DELETE') { await DB.prepare('DELETE FROM feedback WHERE id = ?').bind(+mf[1]).run(); return json({ ok: true }); }
        if (mf && req.method === 'POST') { const b = await body(req) || {}; await DB.prepare('UPDATE feedback SET done = ? WHERE id = ?').bind(b.done ? 1 : 0, +mf[1]).run(); return json({ ok: true }); }
        if (path === '/api/teacher/wishes' && req.method === 'POST') { const b = await body(req) || {}, list = (Array.isArray(b.wishes) ? b.wishes : []).map(v => String(v).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, 12);
          if (list.length) await DB.prepare("INSERT INTO kv (k, v) VALUES ('fb_wishes', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(list)).run(); else await DB.prepare("DELETE FROM kv WHERE k = 'fb_wishes'").run(); return json({ ok: true, wishes: list.length ? list : null }); }
        if (path === '/api/teacher/codes' && req.method === 'GET') return json({ codes: (await DB.prepare('SELECT * FROM codes ORDER BY created DESC LIMIT 300').all()).results.map(c => ({ ...c, code: pretty(c.code) })), now });
        const mc = /^\/api\/teacher\/codes\/([A-Za-z0-9-]+)$/.exec(path); if (mc && req.method === 'DELETE') { await DB.prepare('DELETE FROM codes WHERE code = ?').bind(normCode(mc[1])).run(); return json({ ok: true }); }
        const ma = /^\/api\/teacher\/user\/(\d+)\/access$/.exec(path);
        if (ma && req.method === 'POST') {
          const b = await body(req) || {}, id = +ma[1]; if (!(await DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first())) return fail(404, 'Konto nicht gefunden.');
          if (b.days === 0 || b.clear) { await DB.prepare('DELETE FROM access WHERE user_id = ?').bind(id).run(); return json({ until: 0 }); }
          const days = Math.round(+b.days); if (!(days >= 1 && days <= 730)) return fail(400, 'Die Laufzeit muss zwischen 1 und 730 Tagen liegen.'); return json({ until: await grant(DB, id, days, 'lehrer', now) });
        }
        const m = /^\/api\/teacher\/user\/(\d+)$/.exec(path), mr = /^\/api\/teacher\/user\/(\d+)\/password$/.exec(path);
        if (mr && req.method === 'POST') { const b = await body(req) || {}, pw = String(b.password || ''); if (pw.length < 6 || pw.length > 100) return fail(400, 'Das neue Passwort braucht mindestens 6 Zeichen.');
          const r = await DB.prepare('UPDATE users SET pw = ?, fails = 0, lock_until = 0 WHERE id = ?').bind(await hashPw(pw), +mr[1]).run(); if (!r.meta.changes) return fail(404, 'Konto nicht gefunden.');
          await DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(+mr[1]).run(); return json({ ok: true }); }
        if (m && req.method === 'GET') { const u = await DB.prepare('SELECT id, name, email, created, seen, state FROM users WHERE id = ?').bind(+m[1]).first(); return u ? json({ ...u, state: JSON.parse(u.state) }) : fail(404, 'Konto nicht gefunden.'); }
        if (m && req.method === 'DELETE') { await DB.batch([DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(+m[1]), DB.prepare('DELETE FROM access WHERE user_id = ?').bind(+m[1]), DB.prepare('DELETE FROM redemptions WHERE user_id = ?').bind(+m[1]), DB.prepare('DELETE FROM users WHERE id = ?').bind(+m[1])]); return json({ ok: true }); }
      }
      return fail(404, 'Nicht gefunden.');
    } catch (e) { return fail(500, 'Serverfehler. Bitte später nochmal versuchen.', { detail: String(e && e.message || e).slice(0, 200) }); }
  },
};
