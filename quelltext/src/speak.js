// Vorlesen mit der eingebauten Stimme des Geräts (Web Speech API). Keine Daten verlassen das Gerät.
// Wie gut es klingt, hängt vom Gerät ab: Auf iPad und iPhone sind die deutschen Stimmen meist gut, auf manchen Android-Geräten fehlen sie.
let voice = null;
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
const PREF = /Anna|Petra|Helena|Marlene|Katja|Vicki|Google Deutsch|Microsoft (Katja|Hedda|Amala)/i;
function pickVoice() { const vs = speechSynthesis.getVoices().filter(v => /^de(-|_|$)/i.test(v.lang)); return vs.find(v => PREF.test(v.name) && v.localService) || vs.find(v => PREF.test(v.name)) || vs.find(v => /de-DE/i.test(v.lang)) || vs[0] || null; }
if (canSpeak()) { try { speechSynthesis.addEventListener('voiceschanged', () => { voice = null; }); } catch (e) { /* alt */ } }
const SUP = { '¹': ' eins', '²': ' zwei', '³': ' drei', '⁴': ' vier' };
/** Text so umschreiben, dass die Stimme Notennamen und Zeichen richtig liest. */
export function speakable(t) {
  return String(t || '').replace(/[¹²³⁴]/g, c => SUP[c]).replace(/♯/g, ' Kreuz').replace(/♭/g, ' b').replace(/\b([a-hA-H](?:is|es)?)([1-4])\b/g, (m, n, d) => n + ' ' + ['eins', 'zwei', 'drei', 'vier'][d - 1])
    .replace(/[–—]/g, ', ').replace(/[„“”"«»]/g, '').replace(/\s+/g, ' ').trim();
}
export function speak(text, onend) {
  if (!canSpeak()) return false; const t = speakable(text); if (!t) return false; speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; voice = voice || pickVoice(); if (voice) u.voice = voice; u.rate = 0.92; u.pitch = 1.05; if (onend) { u.onend = onend; u.onerror = onend; }
  try { speechSynthesis.speak(u); } catch (e) { return false; } return true;
}
export function stopSpeak() { if (canSpeak()) { try { speechSynthesis.cancel(); } catch (e) { /* egal */ } } }
export const speaking = () => canSpeak() && speechSynthesis.speaking;
