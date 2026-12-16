import { $t } from './lang.js';
// Instrument des aktuellen Profils.
// Klavier: wie notiert, Bildschirm-Tasten. Gitarre: klingt eine Oktave tiefer als notiert, Griffbrett statt Tasten,
// Tonnamen wie im Gitarrenheft („hohes g“, „mittleres c“, „tiefes a“).
import { letterName, shownLetter, setNamer } from './music.js';
import { EN } from './lang.js';
import { setLevelSet } from './levels.js';
import { setStorySet } from './story.js';

/** Leere Saiten, notiert (klingend eine Oktave tiefer): E A d g h e. */
export const OPEN = [52, 57, 62, 67, 71, 76], FRETS = 3; // Bildschirm-Griffbrett: 3 Bünde, mit Vorzeichen (fis¹ im 4. Bund) 4
export const STRING_NAME = [$t('tiefe E-Saite'), $t('A-Saite'), $t('d-Saite'), $t('g-Saite'), $t('h-Saite'), $t('hohe e-Saite')], STRING_SHORT = EN ? ['E', 'A', 'D', 'G', 'B', 'E'] : ['E', 'A', 'd', 'g', 'h', 'e'];
const FINGER = ['', $t('Zeigefinger'), $t('Mittelfinger'), $t('Ringfinger'), $t('kleiner Finger')];
/** Griff in der ersten Lage für eine notierte Tonhöhe: { string: 0 (tiefe E-Saite) … 5, fret: 0 … 4 }. */
export function grip(midi) { for (let s = 5; s >= 0; s--) { const f = midi - OPEN[s]; if (f >= 0 && f <= 4) return { string: s, fret: f }; } return null; }
export function gripText(midi) { const g = grip(midi); if (!g) return ''; return g.fret === 0 ? $t`${STRING_NAME[g.string]}, leer (ohne Finger)` : $t`${STRING_NAME[g.string]}, ${g.fret}. Bund (${FINGER[g.fret]})`; }
/** hoch / mittel / tief wie im Heft: hohes d bis hohes g, mittleres d bis mittleres c, tiefes e bis tiefes c. */
export function register(n) { return n.step >= 8 ? 'hoch' : n.step >= 1 ? 'mittel' : 'tief'; }
const ADJ = EN ? { hoch: 'high', mittel: 'middle', tief: 'low' } : { hoch: 'hohes', mittel: 'mittleres', tief: 'tiefes' }, TAG_EN = { hoch: 'high', mittel: 'mid', tief: 'low' };
function guitarName(n) { const base = EN ? shownLetter(n) : letterName(n), tag = register(n); return { base, tag: EN ? TAG_EN[tag] : tag, full: `${ADJ[tag]} ${base}` }; }

const KLAVIER = { id: 'klavier', name: $t('Klavier'), shift: 0, on: $t('auf deinem Klavier'), onThe: $t('auf dem Klavier'), at: $t('am Klavier'), play: $t('Am Klavier spielen'), pad: $t('Bildschirm-Tasten'), padDesc: $t('Ohne Klavier spielen: Tasten antippen'),
  tapPad: $t('tippe die Tasten unten'), padWhere: $t('unten auf der Tastatur'), place: $t('Stell dein Gerät aufs Klavier.'), tuneKey: 'c1', tune: $t('Spiele dreimal das <b>mittlere c</b> (c<sup>1</sup>), jedes Mal kurz und deutlich.'), tuned: $t('Dein Klavier'), octave: $t('Die richtige Oktave zählt!'), has: $t('Halte dein Klavier bereit.') };
const GITARRE = { id: 'gitarre', name: $t('Gitarre'), shift: 12, on: $t('auf deiner Gitarre'), onThe: $t('auf der Gitarre'), at: $t('auf der Gitarre'), play: $t('Auf der Gitarre spielen'), pad: $t('Bildschirm-Griffbrett'), padDesc: $t('Ohne Gitarre spielen: Griffbrett antippen'),
  tapPad: $t('tippe unten auf das Griffbrett'), padWhere: $t('unten auf dem Griffbrett'), place: $t('Stell dein Gerät vor die Gitarre, nah am Schallloch.'), tuneKey: 'a', tune: $t('Zupfe dreimal die <b>leere A-Saite</b> (die zweittiefste Saite), jedes Mal einzeln und deutlich.'), tuned: $t('Deine Gitarre'), octave: $t('Die richtige Saite zählt!'), has: $t('Halte deine Gitarre bereit.') };
export let INSTR = KLAVIER;
export const INSTRUMENTS = [KLAVIER, GITARRE];
/** Auf das Instrument des Profils umstellen: Level-Satz, Tonnamen, Texte. */
export function setInstr(id) { INSTR = id === 'gitarre' ? GITARRE : KLAVIER; setNamer(INSTR === GITARRE ? guitarName : null); setLevelSet(INSTR.id); setStorySet(INSTR.id); return INSTR; }
export const isGuitar = () => INSTR === GITARRE;
