import { $t } from './lang.js';
// Umzug von creation-app.github.io/notenbruecke auf notenbruecke.de. Spielstände ohne Konto liegen im Browser und gehören zur Adresse –
// darum gibt die alte Adresse den ganzen Spielstand bei der Weiterleitung mit (im Anhang #umzug=…, gepackt), und die neue Adresse übernimmt ihn.
// Die alte Adresse leitet erst weiter, wenn die neue wirklich erreichbar ist (HTTPS steht). Bis dahin läuft dort das Spiel wie immer.
import { mergeProfiles } from './merge.js';

export const NEW_ORIGIN = 'https://notenbruecke.de', OLD_HOST = 'creation-app.github.io', OLD_BASE = '/notenbruecke';
export const isOld = () => typeof location !== 'undefined' && location.hostname === OLD_HOST;

const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = t => { const s = atob(String(t).replace(/-/g, '+').replace(/_/g, '/')); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** Spielstand (als Text) für die Adresse packen: „z“ + gepackt, oder „j“ + ungepackt, wenn der Browser nicht packen kann. */
export async function pack(text) {
  const raw = new TextEncoder().encode(String(text));
  if (typeof CompressionStream !== 'undefined') { try { return 'z' + b64u(await pipe(raw, new CompressionStream('deflate-raw'))); } catch (e) { /* weiter ungepackt */ } }
  return 'j' + b64u(raw);
}
export async function unpack(s) {
  s = String(s || ''); const kind = s[0], body = unb64u(s.slice(1));
  const raw = kind === 'z' ? await pipe(body, new DecompressionStream('deflate-raw')) : kind === 'j' ? body : null; if (!raw) throw new Error($t('Unbekanntes Format.'));
  const st = JSON.parse(new TextDecoder().decode(raw)); if (!st || st.v !== 1 || !Array.isArray(st.profiles)) throw new Error($t('Kein Spielstand.')); return st;
}
/** Wohin auf der neuen Adresse? /notenbruecke/shop/ → /, /notenbruecke/lehrer/ → /lehrer/ usw. */
export function targetPath(pathname = location.pathname) { let p = pathname.startsWith(OLD_BASE) ? pathname.slice(OLD_BASE.length) : pathname; if (!p || p === '/' || /^\/(shop\/?|index\.html|shop\/index\.html)$/.test(p)) return '/'; return p; }
/** Ist die neue Adresse schon da? Ein Bild von dort laden – das geht ohne CORS und nur, wenn HTTPS wirklich funktioniert. */
export function reachable(timeout = 5000) {
  return new Promise(res => { if (typeof Image === 'undefined') return res(false); const img = new Image(), t = setTimeout(() => { img.onload = img.onerror = null; res(false); }, timeout);
    img.onload = () => { clearTimeout(t); res(img.naturalWidth > 0); }; img.onerror = () => { clearTimeout(t); res(false); }; img.src = NEW_ORIGIN + '/icons/icon-192.png?umzug=' + Date.now(); });
}
/** Alte Adresse: weiterleiten, sobald die neue erreichbar ist. readRaw liefert den gespeicherten Spielstand als Text (oder null). */
export async function moveIfReady(readRaw, canGo = () => true, go = url => location.replace(url)) {
  if (!isOld() || !(await reachable())) return false;
  for (let i = 0; i < 40 && !canGo(); i++) await new Promise(r => setTimeout(r, 1500)); // nicht mitten im Level
  let tail = ''; const raw = readRaw(); if (raw) { try { tail = '#umzug=' + await pack(raw); } catch (e) { tail = ''; } }
  go(NEW_ORIGIN + targetPath() + (location.search || '') + (tail || location.hash || '')); return true;
}
/** Neue Adresse: einen mitgebrachten Spielstand übernehmen. Nichts Vorhandenes geht verloren (gleiche Profile werden zusammengeführt). */
export function mergeMoved(local, moved) {
  if (!moved || moved.v !== 1 || !Array.isArray(moved.profiles)) return local;
  // Freischaltungen reisen nicht im Link mit: Konto-Zugang holt sich das Spiel beim Server neu, ein Schlüssel wird beim Start geprüft (Signatur).
  moved = { ...moved, profiles: moved.profiles.filter(p => p && typeof p === 'object' && p.id).map(p => (p.acct ? { ...p, acct: { ...p.acct, until: 0 } } : p)) };
  if (!local || !Array.isArray(local.profiles) || !local.profiles.length) return { ...moved };
  const out = { ...moved, ...local, profiles: [...local.profiles] };
  for (const mp of moved.profiles) { if (!mp || !mp.id) continue; const i = out.profiles.findIndex(p => p.id === mp.id); if (i < 0) out.profiles.push(mp); else out.profiles[i] = { ...mergeProfiles(mp, out.profiles[i]), acct: out.profiles[i].acct || mp.acct }; }
  out.freeUsed = [...new Set([...(Array.isArray(local.freeUsed) ? local.freeUsed : []), ...(Array.isArray(moved.freeUsed) ? moved.freeUsed : [])])];
  if (!local.licenseKey && moved.licenseKey) out.licenseKey = moved.licenseKey; if (!out.current) out.current = moved.current;
  return out;
}
