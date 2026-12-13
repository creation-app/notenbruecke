// Zählt alle Texte auf, die im Spiel vorgelesen werden können ([data-read]), und schreibt tools/vorlesetexte.json:
// [{ key, text, speak }] – key = Dateiname in static/vorlesen/<key>.mp3, text = wie auf dem Bildschirm, speak = was die Stimme sagen soll.
// Aufruf: node tools/vorlesetexte.mjs   (zeigt auch, welche Aufnahmen fehlen oder übrig sind)
import fs from 'node:fs';
import { setInstr } from '../src/instrument.js';
import * as story from '../src/story.js';
import { howText } from '../src/screens.js';
import { MASTER_TYPES } from '../src/levels.js';
import { ENDLESS_TYPES } from '../src/endless.js';
import { clipKey, plain, speakable } from '../src/speak.js';

const out = new Map(), add = (t, wo) => { const text = plain(t); if (!text) return; const key = clipKey(text); const e = out.get(key); if (e && e.text !== text) throw new Error('Schlüssel doppelt: ' + key); if (!e) out.set(key, { key, text, speak: speakable(text), wo }); };
for (const instr of ['klavier', 'gitarre']) {
  setInstr(instr);
  story.WORLD_INTRO.forEach((ps, w) => ps.forEach(t => add(t, `${instr} Welt ${w + 1} Anfang`)));
  story.WORLD_OUTRO.forEach((ps, w) => ps.forEach(t => add(t, `${instr} Welt ${w + 1} Ende`)));
  for (const keys of [false, true]) {
    for (const type of ['jump', 'boss', 'regen', 'bau']) add(howText({ type }, keys), `${instr} Anleitung ${type}`);
    for (const type of MASTER_TYPES) add(howText({ type, master: true }, keys), `${instr} Meisterprüfung ${type}`);
    for (const type of ENDLESS_TYPES) add(howText({ type, endless: true }, keys), `${instr} Endlos ${type}`);
  }
}
for (const [id, t] of Object.entries(story.LEVEL_STORY)) add(t, 'Level ' + id);
const list = [...out.values()].sort((a, b) => a.key.localeCompare(b.key));
fs.writeFileSync(new URL('./vorlesetexte.json', import.meta.url), JSON.stringify(list, null, 1) + '\n');
const dir = new URL('../static/vorlesen/', import.meta.url), have = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)) : [];
const missing = list.filter(e => !have.includes(e.key)), extra = have.filter(k => !out.has(k));
console.log(`${list.length} Texte, ${list.reduce((a, e) => a + e.speak.length, 0)} Zeichen. Aufnahmen: ${have.length}, fehlen: ${missing.length}, übrig: ${extra.length}`);
if (extra.length) console.log('Übrige Aufnahmen (Text gibt es nicht mehr):', extra.join(' '));
