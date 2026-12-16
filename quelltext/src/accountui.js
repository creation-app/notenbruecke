import { $t } from './lang.js';
// Bildschirme rund ums Konto: anlegen, anmelden, Status, abmelden.
import * as ACC from './account.js';
import { map, settings, esc } from './screens.js';
import { track, once } from './stats.js';
import { ANBIETER as ANB } from './anbieter.mjs';
const forgot = () => $t`Passwort vergessen? Schreib eine E-Mail an <b>${esc(ANB.email)}</b> mit deinem Benutzernamen – wir setzen es zurück.`;

const val = id => (document.getElementById(id) || {}).value || '';
const pwField = (id, label, auto) => $t`<label class="fld">${label}<span class="pwrow"><input id="${id}" type="password" autocomplete="${auto}" maxlength="100"><button type="button" class="btn sm" data-act="show" data-for="${id}">Zeigen</button></span></label>`;
const showPw = e => { const i = document.getElementById(e.dataset.for); i.type = i.type === 'password' ? 'text' : 'password'; e.textContent = i.type === 'password' ? $t('Zeigen') : $t('Verbergen'); };
const errBox = (msg = '') => `<p class="note warn" id="aerr" role="alert" ${msg ? '' : 'hidden'}>${esc(msg)}</p>`;
const setErr = msg => { const e = document.getElementById('aerr'); e.textContent = msg; e.hidden = !msg; };
const busy = (on, label) => { const b = document.querySelector('#screen [data-act="ok"]'); if (b) { b.disabled = on; b.textContent = on ? $t('Einen Moment …') : label; } };

/** Übersicht in den Einstellungen: angemeldet oder nicht. */
export function accountScreen(app, back = () => settings(app), then = null, note = '') {
  const p = app.profile, a = p.acct;
  if (!a) return app.screen($t`<div class="maphead"><h2>Konto</h2><button class="btn sm" data-act="back">Zurück</button></div>
    ${note ? `<p class="note">${esc(note)}</p>` : ''}<p>Mit einem Konto ist dein Spielstand <b>online gesichert</b>. Du kannst auf jedem Gerät weiterspielen – du meldest dich einfach mit Benutzername und Passwort an.</p>
    <div class="col"><button class="btn go" data-act="reg">Konto für „${esc(p.name)}“ anlegen</button><button class="btn" data-act="login">Ich habe schon ein Konto</button></div>
    <p class="muted">Dein bisheriger Spielstand wird beim Anlegen mitgenommen. Ohne Konto bleibt alles wie bisher nur auf diesem Gerät.</p>`, { back, reg: () => registerForm(app, () => accountScreen(app, back, then, note), then || undefined), login: () => loginForm(app, () => accountScreen(app, back, then, note), '', then) });
  app.screen($t`<div class="maphead"><h2>Konto</h2><button class="btn sm" data-act="back">Zurück</button></div>
    <p>Angemeldet als <b id="accName">${esc(a.name)}</b>.</p>
    ${a.expired ? $t('<p class="note warn">Die Anmeldung ist abgelaufen. Bitte melde dich neu an – dein Spielstand hier bleibt erhalten.</p>') : `<p class="note ${a.err ? 'warn' : 'ok'}" id="accStatus">${a.err ? $t`Noch nicht gesichert: ${esc(a.err)} Das Spiel versucht es später nochmal.` : a.dirty ? $t('Wird gleich gesichert …') : $t`Online gesichert ${ACC.ago(a.at)}.`}</p>`}
    <div class="col">${a.expired ? $t('<button class="btn go" data-act="relog">Neu anmelden</button>') : $t('<button class="btn" data-act="now">Jetzt sichern</button><button class="btn" data-act="pw">Passwort ändern</button>')}<button class="btn" data-act="out">Abmelden</button></div>`, {
    back, now: async () => { a.dirty = true; await ACC.sync(app, p); accountScreen(app, back); }, pw: () => pwForm(app, () => accountScreen(app, back)),
    relog: () => loginForm(app, () => accountScreen(app, back), a.name), out: () => logoutAsk(app, back) });
}
function logoutAsk(app, back) {
  const p = app.profile;
  app.screen($t`<h2>Abmelden</h2><p>Online bleibt dein Spielstand gesichert. Was soll mit dem Profil <b>${esc(p.name)}</b> auf diesem Gerät passieren?</p>
    <div class="col"><button class="btn go" data-act="rm">Von diesem Gerät entfernen</button><button class="btn" data-act="keep">Hier behalten (ohne Online-Sicherung)</button><button class="btn quiet" data-act="back">Doch nicht abmelden</button></div>
    <p class="muted">Auf einem geteilten Gerät (z. B. Schul-iPad) am besten entfernen. Später einfach wieder anmelden.</p>`, {
    back: () => accountScreen(app, back), rm: async () => { if (p.acct && p.acct.dirty) await ACC.sync(app, p); await ACC.logout(app, p, true); app.toast($t('Abgemeldet.')); app.profile ? map(app) : (app.state.current = null, import('./screens.js').then(S => S.title(app))); },
    keep: async () => { if (p.acct && p.acct.dirty) await ACC.sync(app, p); p.acctInfo = true; await ACC.logout(app, p, false); accountScreen(app, back); } });
}
export function registerForm(app, back, done = () => map(app)) {
  const p = app.profile, sugg = /^[A-Za-z0-9ÄÖÜäöüß][A-Za-z0-9ÄÖÜäöüß _.-]{1,18}[A-Za-z0-9ÄÖÜäöüß]$/.test(p.name) ? p.name : '';
  app.screen($t`<div class="maphead"><h2>Konto für „${esc(p.name)}“ anlegen</h2><button class="btn sm" data-act="back">${done === back ? $t('Ohne Konto weiter') : $t('Zurück')}</button></div><div class="aform">
    <label class="fld">Benutzername<input id="aname" autocomplete="username" maxlength="20" value="${esc(sugg)}"><small>3 bis 20 Zeichen. Tipp: nicht dein ganzer Name, z. B. „Lea Klavier“.</small></label>
    ${pwField('apw', $t('Passwort (mindestens 6 Zeichen)'), 'new-password')}
    <label class="fld">E-Mail <span class="muted">(freiwillig)</span><input id="amail" type="email" autocomplete="email" maxlength="200"><small>Dann kannst du dich auch mit der E-Mail anmelden.</small></label></div>
    ${errBox()}<p class="muted">Merke dir Benutzername und Passwort gut. ${forgot()}</p>
    <div class="row stick"><button class="btn go" data-act="ok">Konto anlegen</button></div>`, {
    back, show: showPw,
    ok: async () => { const name = val('aname').trim(), pw = val('apw'), mail = val('amail').trim(); if (name.length < 3) return setErr($t('Bitte wähle einen Benutzernamen (mindestens 3 Zeichen).')); if (pw.length < 6) return setErr($t('Das Passwort braucht mindestens 6 Zeichen.'));
      busy(true, $t('Konto anlegen')); const r = await ACC.register(app, p, name, pw, mail); if (!r.ok) { busy(false, $t('Konto anlegen')); return setErr(r.error || $t('Das hat nicht geklappt.')); }
      track('konto/neu'); once(p, 'konto-angelegt'); app.screen($t`<h2>Geschafft!</h2><p>Dein Spielstand ist jetzt online gesichert.</p><p class="shortcode">${esc(r.user.name)}</p><p>Auf einem anderen Gerät: <b>Mit Konto anmelden</b> wählen und diesen Benutzernamen mit deinem Passwort eingeben.</p><div class="row"><button class="btn go" data-act="ok">Weiter</button></div>`, { ok: done }); } });
  setTimeout(() => { const i = document.getElementById(sugg ? 'apw' : 'aname'); if (i) i.focus(); }, 50);
}
export function loginForm(app, back, preset = '', then = null) {
  app.screen($t`<div class="maphead"><h2>Mit Konto anmelden</h2><button class="btn sm" data-act="back">Zurück</button></div><div class="aform">
    <label class="fld">Benutzername oder E-Mail<input id="alog" autocomplete="username" maxlength="200" value="${esc(preset)}"></label>${pwField('apw', $t('Passwort'), 'current-password')}</div>
    ${errBox()}<p class="muted">${forgot()}</p><div class="row stick"><button class="btn go" data-act="ok">Anmelden</button></div>`, {
    back, show: showPw,
    ok: async () => { const l = val('alog').trim(), pw = val('apw'); if (!l || !pw) return setErr($t('Bitte gib Benutzername und Passwort ein.')); busy(true, $t('Anmelden')); const r = await ACC.login(app, l, pw);
      if (!r.ok) { busy(false, $t('Anmelden')); return setErr(r.error || $t('Das hat nicht geklappt.')); } track('konto/anmelden'); once(app.profile, 'konto-angemeldet'); app.toast($t`Angemeldet als <b>${esc(r.user.name)}</b>.`); then ? then() : map(app); } });
  setTimeout(() => { const i = document.getElementById(preset ? 'apw' : 'alog'); if (i) i.focus(); }, 50);
}
function pwForm(app, back) {
  const p = app.profile;
  app.screen($t`<div class="maphead"><h2>Passwort ändern</h2><button class="btn sm" data-act="back">Zurück</button></div><div class="aform">${pwField('aold', $t('Bisheriges Passwort'), 'current-password')}${pwField('apw', $t('Neues Passwort (mindestens 6 Zeichen)'), 'new-password')}</div>${errBox()}
    <div class="row stick"><button class="btn go" data-act="ok">Ändern</button></div>`, { back, show: showPw,
    ok: async () => { if (val('apw').length < 6) return setErr($t('Das neue Passwort braucht mindestens 6 Zeichen.')); busy(true, $t('Ändern')); const r = await ACC.changePassword(p, val('aold'), val('apw')); if (!r.ok) { busy(false, $t('Ändern')); return setErr(r.error || $t('Das hat nicht geklappt.')); } app.toast($t('Passwort geändert.')); back(); } });
}
