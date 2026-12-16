import { $t, $srv, LANG } from './lang.js';
// Feedback und Wünsche: Sterne, Wünsche zum Antippen (die Liste kommt vom Server und lässt sich auf der Lehrer-Seite ändern),
// was stört, freier Text. Dazu „Problem melden“ aus dem Pausenmenü. Alles anonym: mitgeschickt werden nur Version, Gerätetyp,
// Instrument und grob, wie weit das Kind im Spiel ist.
import { CONFIG } from './config.js';
import { ANBIETER as ANB } from './anbieter.mjs';
import { deviceInfo, track } from './stats.js';
import { isGuitar } from './instrument.js';

// Wünsche und Probleme werden auf Deutsch verschickt (gleiche Auswertung für alle Sprachen), angezeigt in der Sprache des Spiels.
export const WISHES = ['Mehr Lieder', 'Mehr Tiere und Eier', 'Neue Welten', 'Rhythmus üben', 'Mit Freunden spielen', 'Mehr Vorzeichen', 'Andere Instrumente', 'Eigene Stücke leichter laden'];
export const ISSUES = ['Zu schwer', 'Zu leicht', 'Mikrofon hört nicht richtig', 'Zu viel Text', 'Wird langweilig', 'Etwas geht kaputt'];
export const PROBLEMS = ['Mikrofon hört nicht oder falsch', 'Etwas ist abgeschnitten oder verrutscht', 'Spiel hängt oder stürzt ab', 'Ton oder Musik geht nicht', 'Spielstand ist weg', 'Konto, Code oder Bezahlen', 'Etwas anderes'];
const DAY = 86400000, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = () => (CONFIG.apiUrl || '').replace(/\/+$/, '');
let options = null;
async function loadOptions() {
  if (options || !api()) return options || { wishes: WISHES };
  try { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3000); const r = await fetch(api() + '/api/feedback/options', { signal: ctl.signal }); clearTimeout(t); const j = await r.json(); options = { wishes: Array.isArray(j.wishes) && j.wishes.length ? j.wishes.map(String).slice(0, 12) : WISHES }; }
  catch (e) { options = { wishes: WISHES }; } return options;
}
/** Wie weit ist das Kind? Nur grob, damit nichts auf eine Person zurückführt. */
export function progressMeta(app) {
  const p = app.profile || {}, lv = Object.values(p.levels || {}).filter(r => r && r.stars > 0).length, days = Object.keys(p.days || {}).filter(k => p.days[k] > 0).length, d = deviceInfo();
  const b = (n, cuts) => { for (const c of cuts) if (n <= c) return '≤' + c; return '>' + cuts[cuts.length - 1]; };
  return { version: (app.version || '').split(' ')[0], fassung: CONFIG.shop ? 'kauf' : 'test', sprache: LANG, geraet: d.dev, browser: d.browser, installiert: d.inst, instrument: isGuitar() ? 'gitarre' : 'klavier', level: b(lv, [0, 2, 5, 10, 20, 40]), tage: b(days, [1, 3, 7, 14, 30]), konto: !!p.acct, vollversion: !!app.licensed, eingabe: app.keysOn ? 'tasten' : 'mikrofon' };
}
/** Soll die kleine Frage auf der Karte erscheinen? Erst nach ein paar Spieltagen, höchstens alle 45 Tage, nach einem Feedback 120 Tage Ruhe. */
export function feedbackDue(p, now = Date.now()) {
  if (!api() || !p) return false; const fb = p.fb || {}, days = Object.keys(p.days || {}).filter(k => p.days[k] >= 60).length, lv = Object.values(p.levels || {}).filter(r => r && r.stars > 0).length;
  return days >= 3 && lv >= 4 && !(fb.given && now - fb.given < 120 * DAY) && !(fb.asked && now - fb.asked < 45 * DAY);
}
export function feedbackBar(p) {
  if (!feedbackDue(p)) return '';
  return $t`<div class="fbbar" role="group" aria-label="Wie gefällt dir die Notenbrücke?"><b>Wie gefällt dir die Notenbrücke?</b><span class="fbst">${[1, 2, 3, 4, 5].map(i => `<button class="star-b" data-act="fbstar" data-v="${i}" aria-label="${i} ${i === 1 ? $t('Stern') : $t('Sterne')}">★</button>`).join('')}</span><button class="x" data-act="fbno" aria-label="Nicht jetzt">×</button></div>`;
}
export const feedbackHandlers = (app, back) => ({ fbstar: e => { app.profile.fb = { ...(app.profile.fb || {}), asked: Date.now() }; app.save(); track('feedback/leiste-geklickt'); feedbackScreen(app, { stars: +e.dataset.v, back }); },
  fbno: () => { app.profile.fb = { ...(app.profile.fb || {}), asked: Date.now() }; app.save(); track('feedback/leiste-weggeklickt'); back(); } });

/** mode: 'feedback' (Sterne, Wünsche, Text) oder 'problem' (was ist passiert?). */
export async function feedbackScreen(app, { mode = 'feedback', stars = 0, back }) {
  const st = { stars, wishes: new Set(), issues: new Set(), text: '' }, prob = mode === 'problem', opts = prob ? null : await loadOptions(), where = app.scene && app.scene.level ? app.scene.level.type + '/' + app.scene.level.id : '';
  track('feedback/geoeffnet/' + mode);
  const chips = (list, set, act) => list.map((w, i) => `<button class="btn sm seg chip2 ${set.has(w) ? 'sel' : ''}" data-act="${act}" data-i="${i}" aria-pressed="${set.has(w)}">${esc($t(w))}</button>`).join('');
  const render = () => { const keep = document.getElementById('fbText'); if (keep) st.text = keep.value;
    app.screen($t`<div class="maphead"><div><small class="kicker">${prob ? $t('Problem melden') : $t('Deine Meinung')}</small><h2>${prob ? $t('Was ist passiert?') : $t('Feedback und Wünsche')}</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    ${prob ? $t`<p class="lead">Tippe an, was nicht klappt. Das hilft, den Fehler zu finden.</p><div class="fbchips" role="group" aria-label="Was ist passiert?">${chips(PROBLEMS, st.issues, 'iss')}</div>`
      : $t`<h3 class="fbq">Wie gefällt dir die Notenbrücke?</h3><div class="fbstars" role="radiogroup" aria-label="Sterne">${[1, 2, 3, 4, 5].map(i => `<button class="fbs ${i <= st.stars ? 'on' : ''}" role="radio" aria-checked="${i === st.stars}" data-act="star" data-v="${i}" aria-label="${i} ${i === 1 ? $t('Stern') : $t('Sterne')}">★</button>`).join('')}</div>
      <h3 class="fbq">Was wünschst du dir als Nächstes? <small>Tippe alles an, was du gern hättest.</small></h3><div class="fbchips" role="group" aria-label="Wünsche">${chips(opts.wishes, st.wishes, 'wish')}</div>
      <h3 class="fbq">Was stört dich?</h3><div class="fbchips" role="group" aria-label="Was stört">${chips(ISSUES, st.issues, 'iss')}</div>`}
    <label class="fld fbtext">${prob ? $t('Beschreib kurz, was du gemacht hast und was dann passiert ist.') : $t('Möchtest du noch etwas sagen oder dir etwas wünschen?')}<textarea id="fbText" maxlength="600" rows="3">${esc(st.text)}</textarea></label>
    <p class="muted">Bitte schreib keinen Namen, keine Adresse und keine Telefonnummer hinein. Anonym: Mit dabei sind nur Version, Gerätetyp, Instrument und wie weit du bist.${ANB.email ? $t` Antwort gewünscht? Schreib an ${esc(ANB.email)}.` : ''}</p>
    <div class="row stick"><p class="err fbe" id="fbErr" role="alert"></p><button class="btn go" data-act="send">Abschicken</button></div>`, {
      back, star: e => { st.stars = +e.dataset.v; render(); },
      wish: e => { const w = opts.wishes[+e.dataset.i]; st.wishes.has(w) ? st.wishes.delete(w) : st.wishes.add(w); render(); },
      iss: e => { const w = (prob ? PROBLEMS : ISSUES)[+e.dataset.i]; st.issues.has(w) ? st.issues.delete(w) : st.issues.add(w); render(); },
      send: async () => { st.text = document.getElementById('fbText').value.trim(); const err = t => { document.getElementById('fbErr').textContent = t; };
        if (!st.stars && !st.wishes.size && !st.issues.size && !st.text) return err(prob ? $t('Tippe an, was passiert ist, oder schreib es kurz auf.') : $t('Gib Sterne, tippe einen Wunsch an oder schreib etwas.'));
        if (!api()) return err($t('Gerade kann nichts verschickt werden.')); err($t('Wird verschickt …'));
        const meta = { ...progressMeta(app), ...(prob && where ? { wo: where } : {}) };
        try { const r = await fetch(api() + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: mode, stars: st.stars, wishes: [...st.wishes], issues: [...st.issues], text: st.text, meta }) }); const j = await r.json().catch(() => ({}));
          if (!r.ok) return err($srv(j.error) || $t('Das hat nicht geklappt. Versuch es später nochmal.')); }
        catch (e) { return err($t('Keine Verbindung. Versuch es später nochmal – dein Text bleibt hier stehen.')); }
        if (app.profile) { app.profile.fb = { ...(app.profile.fb || {}), given: Date.now(), asked: Date.now() }; app.save(); } track('feedback/gesendet/' + mode);
        app.audio.sfx && app.audio.sfx('star');
        app.screen($t`<div class="petcard"><h2>Danke!</h2><p class="lead">${prob ? $t('Deine Meldung ist angekommen. So wird die Notenbrücke für alle besser.') : $t('Deine Meinung ist angekommen. Die Wünsche, die am häufigsten kommen, werden zuerst gebaut.')}</p><div class="row"><button class="btn go" data-act="ok">Weiter</button></div></div>`, { ok: back }); } }, 'wide');
  };
  render();
}
