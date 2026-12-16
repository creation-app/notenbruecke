import { $t } from './lang.js';
// Endlos-Modus: Leiste auf der Karte, Auswahl der Spielart, Ergebnis mit Rekord.
import { map, levelCard, esc } from './screens.js';
import { INSTR } from './instrument.js';
import { dailyOpen, DAILY_MIN_LEVELS } from './daily.js';
import { ENDLESS_TYPES, ENDLESS_TITLE, endlessBest, endlessTop, endlessLevel, nextGoal } from './endless.js';
import { nameHtml } from './music.js';

const WHAT = () => ({ jump: [$t('Springen'), $t`Noten ${INSTR.onThe} spielen`], regen: [$t('Notenregen'), $t('Namen antippen')], bau: [$t('Brückenbauer'), $t('Noten ins System setzen')] });
/** Die Kachel unten auf der Karte (bei Freies Training und Liederbuch). */
export function endlessTile(p) {
  const open = dailyOpen(p), top = endlessTop(p);
  return $t`<button class="btn play endtile" data-act="endless" ${open ? '' : 'disabled'}><b>Endlos-Modus</b><small>${!open ? $t`Öffnet sich nach ${DAILY_MIN_LEVELS} Leveln` : top ? $t`Dein Rekord: ${top}` : $t('Drei Leben, immer schneller')}</small></button>`;
}
export function endlessCard(app) {
  if (app.needFull && app.needFull($t('Der Endlos-Modus'))) return;
  const p = app.profile, W = WHAT();
  app.screen($t`<div class="maphead"><div><small class="kicker">Drei Leben · es wird immer schneller</small><h2>Endlos-Modus</h2></div><button class="btn sm" data-act="back">Zurück</button></div>
    <p class="lead">Wie weit kommst du? Es kommen alle Noten dran, die du schon kennst. Jeder Fehler kostet ein Leben – und wer zu lange braucht, verliert auch eins.</p>
    <div class="endgrid">${ENDLESS_TYPES.map(t => { const b = endlessBest(p, t); return `<button class="btn opt end t-${t}" data-act="pick" data-v="${t}"><b>${W[t][0]}</b><small>${W[t][1]}</small><span class="rec">${b ? $t`Rekord: <b>${b}</b>` : $t('Noch kein Rekord')}</span></button>`; }).join('')}</div>`,
  { back: () => map(app), pick: e => levelCard(app, endlessLevel(p, e.dataset.v)) }, 'wide');
}
export function endlessResult(app, level, r) {
  const p = app.profile, goal = nextGoal(r.best), unit = r.score === 1 ? $t('Note') : $t('Noten');
  app.screen($t`<div class="petcard"><small class="kicker">${ENDLESS_TITLE[level.type]}</small><h2>${r.newBest ? $t('Neuer Rekord!') : r.score >= r.best * 0.8 && r.score > 0 ? $t('Stark gespielt!') : $t('Keine Leben mehr!')}</h2><p class="bigno" id="eRes">${r.score}<small> ${unit}</small></p>
    <p id="eRec">${r.newBest ? (r.prevBest ? $t`Vorher waren es ${r.prevBest} – du hast dich um <b>${r.score - r.prevBest}</b> verbessert.` : $t('Das ist dein erster Rekord in dieser Spielart.')) : $t`Dein Rekord: <b>${r.best}</b> ${r.best === 1 ? $t('Note') : $t('Noten')}.${r.best - r.score <= 3 && r.score > 0 ? $t(' Ganz knapp!') : ''}`}</p>
    ${goal ? $t`<p class="muted" id="eGoal">Nächstes Ziel: <b>${goal}</b> Noten.</p>` : ''}${r.freed.length ? $t`<p class="muted">Neu in deiner Sammlung: ${r.freed.map(n => `<b>${nameHtml(n)}</b>`).join(', ')}</p>` : ''}
    <div class="row"><button class="btn" data-act="map">Karte</button><button class="btn" data-act="other">Andere Spielart</button><button class="btn go" data-act="again">Nochmal</button></div></div>`,
  { map: () => map(app), other: () => endlessCard(app), again: () => levelCard(app, endlessLevel(p, level.type)) });
  app.audio.fanfare(r.newBest ? 3 : 1);
}
export { endlessTop };
