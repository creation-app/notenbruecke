// Sprache des Spiels: Deutsch (Standard, notenbruecke.de/) oder Englisch (notenbruecke.de/en/).
// Die Seite setzt window.NB_LANG, bevor das Spiel startet. Alle Texte stehen auf Deutsch im Code und laufen durch $t:
//   $t('Weiter')  oder  $t`Du hast ${n} Noten`  → im Englischen der Eintrag aus en.js ("Du hast {0} Noten": "You have {0} notes").
// Fehlt ein Eintrag, bleibt der deutsche Text stehen (test/e2e-englisch.mjs findet solche Lücken).
import EN_TEXT from './en.js';
export const LANG = typeof window !== 'undefined' && window.NB_LANG === 'en' ? 'en' : 'de';
export const EN = LANG === 'en';
/** Datum lang geschrieben: „16. Dezember 2026“ / „16 December 2026“. */
export const longDate = t => new Date(t).toLocaleDateString(EN ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
/** Für Tests: deutsche Texte ohne englischen Eintrag, die im Englischen gezeigt wurden. */
export const MISSING = new Set();
export function $t(s, ...v) {
  if (typeof s === 'string') { if (!EN) return s; const e = EN_TEXT[s]; if (e == null) { MISSING.add(s); return s; } return e; }
  let out = s[0]; if (!EN) { for (let i = 1; i < s.length; i++) out += v[i - 1] + s[i]; return out; }
  let key = s[0]; for (let i = 1; i < s.length; i++) key += '{' + (i - 1) + '}' + s[i];
  const e = EN_TEXT[key]; if (e == null) { MISSING.add(key); for (let i = 1; i < s.length; i++) out += v[i - 1] + s[i]; return out; }
  return e.replace(/\{(\d+)\}/g, (m, i) => String(v[+i]));
}
/** Für Texte vom Server (Fehlermeldungen): bekannte Sätze übersetzen, sonst unverändert. */
export const $srv = s => (EN && typeof s === 'string' && EN_TEXT[s] != null ? EN_TEXT[s] : s);
if (typeof window !== 'undefined') window.NB_MISSING = MISSING;
