// Vorlesen mit fertig aufgenommenen Tondateien (eine Stimme auf allen Geräten, funktioniert offline).
// Jeder vorlesbare Text hat eine Datei vorlesen/<schlüssel>.mp3; der Schlüssel ist eine Prüfsumme des Textes.
// Welche Dateien es gibt, trägt build.mjs als NB_CLIPS ein. Texte ohne Aufnahme werden übersprungen.
// Neue oder geänderte Texte: node tools/vorlesetexte.mjs, dann die fehlenden Aufnahmen erzeugen (siehe tools/vorlesen-README.md).
/* global NB_CLIPS */
const CLIPS = new Set(typeof NB_CLIPS !== 'undefined' ? NB_CLIPS : []);
const SUP = { '¹': ' eins', '²': ' zwei', '³': ' drei', '⁴': ' vier' };
/** Text so umschreiben, dass die Stimme Notennamen und Zeichen richtig liest (so wird er auch aufgenommen). */
export function speakable(t) {
  return String(t || '').replace(/[¹²³⁴]/g, c => SUP[c]).replace(/♯/g, ' Kreuz').replace(/♭/g, ' b').replace(/\b([a-hA-H](?:is|es)?)([1-4])\b/g, (m, n, d) => n + ' ' + ['eins', 'zwei', 'drei', 'vier'][d - 1])
    .replace(/\s*[–—]\s*/g, ', ').replace(/[„“”"«»]/g, '').replace(/\s+/g, ' ').trim();
}
/** Text wie auf dem Bildschirm (ohne HTML, Leerraum zusammengefasst). */
export const plain = t => String(t || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
/** Schlüssel eines Textes (FNV-1a, 32 Bit, hex). */
export function clipKey(text) { const s = plain(text); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
export const hasClip = text => CLIPS.has(clipKey(text));
const url = k => (typeof window !== 'undefined' && window.NB_ROOT || '') + 'vorlesen/' + k + '.mp3';
// Vorlesen gibt es vorerst nur in der Beta-Fassung (/beta/). Aufnahmen und Code bleiben, im offiziellen Spiel ist es nur ausgeblendet.
export const canSpeak = () => typeof window !== 'undefined' && !!window.NB_BETA && typeof window.Audio === 'function' && CLIPS.size > 0;

// Ein einziges Audio-Element: Einmal per Fingertipp gestartet, darf es auf iPhone/iPad danach auch von selbst weiterspielen.
// Darum spielt es beim Start sofort ein winziges Stück Stille und bekommt die Aufnahme erst danach.
// Die Aufnahme wird per fetch geholt (geht durch den Service Worker, also auch offline) und als Blob abgespielt.
const SILENCE = 'data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
let el = null, queue = [], done = null, playing = false, run = 0, blobUrl = '';
const free = () => { if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = ''; } };
function next() {
  if (!playing) return; if (!queue.length) { playing = false; free(); const d = done; done = null; if (d) d(); return; }
  const my = run, k = queue.shift();
  fetch(url(k)).then(r => { if (!r.ok) throw new Error('fehlt'); return r.blob(); }).then(b => {
    if (my !== run) return; free(); blobUrl = URL.createObjectURL(b); el.src = blobUrl; const p = el.play(); if (p && p.catch) p.catch(() => { if (my === run) stopSpeak(); });
  }).catch(() => { if (my === run) next(); });
}
/** Liest die Texte nacheinander vor; onend kommt am Ende (auch bei Abbruch oder Fehler). false = nichts zum Vorlesen. */
export function speak(texts, onend) {
  if (!canSpeak()) return false; const keys = [].concat(texts).map(clipKey).filter(k => CLIPS.has(k)); if (!keys.length) return false;
  stopSpeak(); if (!el) { el = new Audio(); el.addEventListener('ended', () => { if (el.src.startsWith('blob:')) next(); }); }
  run++; queue = keys; done = onend || null; playing = true;
  try { el.src = SILENCE; const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* egal */ }
  next(); prefetch(); return true;
}
export function stopSpeak() { run++; queue = []; const d = done; done = null; playing = false; if (el) { try { el.pause(); } catch (e) { /* egal */ } } free(); if (d) d(); }
export const speaking = () => playing;
// Einmal alle Aufnahmen laden, damit der Service Worker sie für unterwegs (offline) speichert.
let fetched = false;
export function prefetch() {
  if (fetched || typeof fetch !== 'function' || !navigator.serviceWorker || !navigator.serviceWorker.controller) return; fetched = true;
  const all = [...CLIPS]; const step = () => { const k = all.shift(); if (!k) return; fetch(url(k)).catch(() => {}).then(() => setTimeout(step, 50)); };
  setTimeout(step, 1500);
}
