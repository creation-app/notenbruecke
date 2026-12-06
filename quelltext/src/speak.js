// Vorlesen mit der eingebauten Stimme des Geräts (Web Speech API). Keine Daten verlassen das Gerät.
// Wie gut es klingt, hängt vom Gerät ab: Auf iPad und iPhone sind die deutschen Stimmen meist gut, auf manchen Android-Geräten fehlen sie.
let voice = null;
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
// Beste deutsche Stimme wählen: neuronale Online-Stimmen (Edge „Natural“, Google) und Apple-Premium vor den einfachen Standardstimmen.
const RANK = [[/Natural|Neural|Online/i, 60], [/Premium/i, 55], [/Enhanced|Erweitert/i, 45], [/Google Deutsch/i, 40], [/Seraphina|Katja|Amala|Hedda|Florian|Conrad/i, 20], [/Anna|Petra|Helena|Marlene|Vicki|Markus|Yannick/i, 12], [/Compact|eSpeak|espeak/i, -40]];
export function rankVoice(v) { if (!/^de(-|_|$)/i.test(v.lang || '')) return -1e9; let r = /de-DE|de_DE/i.test(v.lang) ? 5 : 0; for (const [re, w] of RANK) if (re.test(v.name || '')) r += w; return r; }
let wanted = '';
/** Deutsche Stimmen des Geräts, die beste zuerst. */
export function germanVoices() { if (!canSpeak()) return []; return speechSynthesis.getVoices().filter(v => /^de(-|_|$)/i.test(v.lang)).sort((a, b) => rankVoice(b) - rankVoice(a)); }
/** Vom Spieler gewählte Stimme (Name); leer = automatisch die beste. */
export function setVoiceName(n) { wanted = n || ''; voice = null; }
export function voiceName() { voice = voice || pickVoice(); return voice ? voice.name.replace(/\s+-\s+.*$/, '').replace(/^Microsoft\s+/, '').trim() : ''; }
function pickVoice() { const vs = germanVoices(); return (wanted && vs.find(v => v.name === wanted)) || vs[0] || null; }
if (canSpeak()) { try { speechSynthesis.addEventListener('voiceschanged', () => { voice = null; }); } catch (e) { /* alt */ } }
const SUP = { '¹': ' eins', '²': ' zwei', '³': ' drei', '⁴': ' vier' };
/** Text so umschreiben, dass die Stimme Notennamen und Zeichen richtig liest. */
export function speakable(t) {
  return String(t || '').replace(/[¹²³⁴]/g, c => SUP[c]).replace(/♯/g, ' Kreuz').replace(/♭/g, ' b').replace(/\b([a-hA-H](?:is|es)?)([1-4])\b/g, (m, n, d) => n + ' ' + ['eins', 'zwei', 'drei', 'vier'][d - 1])
    .replace(/[–—]/g, ', ').replace(/[„“”"«»]/g, '').replace(/\s+/g, ' ').trim();
}
export function speak(text, onend) {
  if (!canSpeak()) return false; const t = speakable(text); if (!t) return false; speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; voice = voice || pickVoice(); if (voice) u.voice = voice; u.rate = 0.95; u.pitch = 1; if (onend) { u.onend = onend; u.onerror = onend; }
  try { speechSynthesis.speak(u); } catch (e) { return false; } return true;
}
export function stopSpeak() { if (canSpeak()) { try { speechSynthesis.cancel(); } catch (e) { /* egal */ } } }
export const speaking = () => canSpeak() && speechSynthesis.speaking;
