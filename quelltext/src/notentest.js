// 60-Sekunden-Notentest und Arbeitsblatt-Drucker auf den Ratgeberseiten. Läuft ohne Konto und ohne Spiel-Code.
import { staffSvg, letter, BASE } from './notensystem.js';
import { API_URL } from './config.js';
const EN = document.documentElement.lang === 'en', L = EN ? 'en' : 'de', $ = (s, r = document) => r.querySelector(s);
const T = EN ? {
  start: 'Start the 60 seconds', again: 'Play again', treble: 'Treble clef', bass: 'Bass clef', both: 'Both clefs', q: 'Which note is this?', score: 'Score', sec: 'Seconds', was: x => `That was ${x}.`,
  notes: n => (n === 1 ? 'note' : 'notes'), res: 'in 60 seconds', best: b => `Your best: ${b}`, newBest: 'New personal best!', beat: n => `Your friend got ${n}. Can you beat that?`, won: n => `You beat the ${n} from the challenge!`, lost: n => `The challenge was ${n}. One more try?`, tie: n => `A tie at ${n}!`,
  hard: x => `You mixed these up most: ${x}. Those are the ones to practice.`, clean: 'No mistakes at all.', acc: p => `${p}% correct`, share: 'Challenge a friend', copied: 'Link copied. Paste it into any chat.', go: 'Practice with the game', goSub: 'On your own piano or guitar. The first levels are free.',
  text: (n, c) => `I read ${n} notes in 60 seconds (${c}). Can you beat me?`, ready: 'How many notes can you name in 60 seconds?', hint: 'Tap the note name. On a computer, the letter keys work too.', sheet: 'Name the notes', name: 'Name:', date: 'Date:', sol: 'Answers',
} : {
  start: '60 Sekunden starten', again: 'Nochmal', treble: 'Violinschlüssel', bass: 'Bassschlüssel', both: 'Beide Schlüssel', q: 'Wie heißt diese Note?', score: 'Punkte', sec: 'Sekunden', was: x => `Das war ein ${x}.`,
  notes: n => (n === 1 ? 'Note' : 'Noten'), res: 'in 60 Sekunden', best: b => `Dein Rekord: ${b}`, newBest: 'Neuer Rekord!', beat: n => `Vorgelegt sind ${n}. Schaffst du mehr?`, won: n => `Du hast die ${n} aus der Herausforderung geschlagen!`, lost: n => `Vorgelegt waren ${n}. Noch ein Versuch?`, tie: n => `Gleichstand bei ${n}!`,
  hard: x => `Am häufigsten verwechselt: ${x}. Genau die lohnen sich zum Üben.`, clean: 'Kein einziger Fehler.', acc: p => `${p} % richtig`, share: 'Freunde herausfordern', copied: 'Link kopiert. Jetzt in einen Chat einfügen.', go: 'Im Spiel weiterüben', goSub: 'Am eigenen Klavier oder auf der Gitarre. Die ersten Level sind kostenlos.',
  text: (n, c) => `Ich habe ${n} Noten in 60 Sekunden gelesen (${c}). Schaffst du mehr?`, ready: 'Wie viele Noten erkennst du in 60 Sekunden?', hint: 'Tippe auf den Notennamen. Am Computer gehen auch die Buchstabentasten.', sheet: 'Benenne die Noten', name: 'Name:', date: 'Datum:', sol: 'Lösungen',
};
// Anonyme Tageszähler wie im Spiel: nur „heute 12-mal gestartet“, ohne Kennung.
const count = e => { try { fetch(API_URL + '/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events: [{ e: 'kauf/' + e, n: 1 }] }), keepalive: true }).catch(() => {}); } catch (e) { /* Zählung darf nie stören */ } };
const page = document.body.dataset.seite; count(`notentest/seite-${page}`);
try { const q = new URLSearchParams(location.search), c = v => String(v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24), s = c(q.get('utm_source')), k = c(q.get('utm_content') || q.get('utm_campaign'));
  if (s) { const now = s + (k ? '-' + k : ''); if (!localStorage.getItem('notenbruecke.quelle')) localStorage.setItem('notenbruecke.quelle', now); count(`quelle/${now}/besuch`); } } catch (e) { /* ohne Speicher */ }
const RANGE = { treble: [28, 40], bass: [16, 28] }, rnd = n => Math.floor(Math.random() * n);
const draw = (clef, prev) => { let n; do { const c = clef === 'both' ? (rnd(2) ? 'treble' : 'bass') : clef, [a, b] = RANGE[c]; n = { c, d: a + rnd(b - a + 1) }; } while (prev && prev.d === n.d && prev.c === n.c); return n; };
const store = { get: k => { try { return +localStorage.getItem('nb-test-' + k) || 0; } catch (e) { return 0; } }, set: (k, v) => { try { localStorage.setItem('nb-test-' + k, v); } catch (e) { /* egal */ } } };

const box = $('#notentest');
if (box) {
  const q = new URLSearchParams(location.search), goal = Math.max(0, Math.min(200, parseInt(q.get('ziel'), 10) || 0)); let clef = ['treble', 'bass', 'both'].includes(q.get('s')) ? q.get('s') : 'treble', run = null;
  const names = EN ? ['C', 'D', 'E', 'F', 'G', 'A', 'B'] : ['c', 'd', 'e', 'f', 'g', 'a', 'h'];
  const home = () => { run = null; box.innerHTML = `<h2>${goal ? T.beat(goal) : T.ready}</h2><div class="stave">${staffSvg({ clef: clef === 'bass' ? 'bass' : 'treble', notes: (clef === 'bass' ? [18, 20, 22] : [30, 32, 34]).map(d => ({ d })), width: 200, labels: false })}</div>
    <div class="seg" role="group">${['treble', 'bass', 'both'].map(c => `<button data-c="${c}" aria-pressed="${c === clef}">${T[c]}</button>`).join('')}</div><button class="go" id="ntStart">${T.start}</button><p class="muted">${store.get(clef) ? T.best(store.get(clef)) : T.hint}</p>`; };
  const show = () => { $('.stave', box).innerHTML = staffSvg({ clef: run.n.c, notes: [{ d: run.n.d }], width: 130, first: 84, labels: false, title: T.q }); };
  const start = () => { run = { ok: 0, asked: 0, miss: {}, n: draw(clef), end: Date.now() + 60000 }; count('notentest/gestartet');
    box.innerHTML = `<div class="hud"><span>${T.score}<b id="ntOk">0</b></span><span>${T.sec}<b id="ntSec">60</b></span></div><div class="stave big"></div><p class="say" id="ntSay" aria-live="polite">${T.q}</p><div class="keys">${names.map((n, i) => `<button data-n="${i}">${n}</button>`).join('')}</div>`; show();
    const me = run, tick = () => { if (run !== me) return; const s = Math.max(0, Math.ceil((me.end - Date.now()) / 1000)); $('#ntSec').textContent = s; if (s) setTimeout(tick, 200); else done(); }; tick(); };
  const answer = i => { if (!run || run.wait || Date.now() > run.end) return; const right = run.n.d % 7, say = $('#ntSay');
    if (i === right) { run.ok++; run.asked++; $('#ntOk').textContent = run.ok; say.textContent = T.q; say.className = 'say'; run.n = draw(clef, run.n); show(); return; }
    // Falsch: richtige Note nennen und weiter. Die Pause kostet Zeit, darum lohnt sich Raten nicht.
    const k = letter(run.n.d, L), me = run; run.miss[k] = (run.miss[k] || 0) + 1; run.asked++; run.wait = true; say.textContent = T.was(k); say.className = 'say no'; box.querySelector(`[data-n="${right}"]`).classList.add('hit');
    setTimeout(() => { if (run !== me || Date.now() > me.end) return; me.wait = false; me.n = draw(clef, me.n); say.textContent = T.q; say.className = 'say'; box.querySelectorAll('.hit').forEach(b => b.classList.remove('hit')); show(); }, 1200); };
  const done = () => { const r = run; run = null; count('notentest/beendet'); const old = store.get(clef), rec = r.ok > old; if (rec) store.set(clef, r.ok); const miss = Object.entries(r.miss).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]).join(', ');
    const link = `${location.origin}${EN ? '/en/note-test/' : '/notentest/'}?ziel=${r.ok}&s=${clef}&utm_source=teilen&utm_content=notentest`, text = T.text(r.ok, T[clef]);
    box.innerHTML = `<p class="score"><b>${r.ok}</b> ${T.notes(r.ok)} ${T.res}</p><p>${goal ? (r.ok > goal ? T.won(goal) : r.ok === goal ? T.tie(goal) : T.lost(goal)) : rec && old ? T.newBest : T.best(Math.max(old, r.ok))}${r.asked ? ' ' + T.acc(Math.round(r.ok / r.asked * 100)) + '.' : ''}</p><p>${miss ? T.hard(miss) : r.asked ? T.clean : ''}</p>
      <div class="acts"><a class="go" id="ntGo" href="${EN ? '/en/' : '/'}?utm_source=notentest&utm_content=${page}">${T.go}</a><button id="ntShare">${T.share}</button><button id="ntAgain">${T.again}</button></div><p class="muted" id="ntMsg">${T.goSub}</p>`;
    $('#ntAgain').onclick = start; $('#ntGo').onclick = () => count('notentest/zum-spiel');
    $('#ntShare').onclick = async () => { count('notentest/geteilt'); try { if (navigator.share) { await navigator.share({ text, url: link }); return; } await navigator.clipboard.writeText(text + ' ' + link); $('#ntMsg').textContent = T.copied; } catch (e) { if (e && e.name !== 'AbortError') $('#ntMsg').textContent = link; } }; };
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) { clef = b.dataset.c; home(); } else if (b.id === 'ntStart') start(); else if (b.dataset.n) answer(+b.dataset.n); });
  addEventListener('keydown', e => { if (!run || e.ctrlKey || e.metaKey || e.altKey) return; const i = names.findIndex(n => n.toLowerCase() === e.key.toLowerCase()); if (i >= 0) { e.preventDefault(); answer(i); } });
  home();
}

const ab = $('#arbeitsblatt');
if (ab) {
  const make = () => { const clef = $('#abClef').value, lvl = $('#abLvl').value, out = $('#abOut'), rows = [];
    for (let r = 0; r < 6; r++) { const c = clef === 'both' ? (r % 2 ? 'bass' : 'treble') : clef, b = BASE[c], [a, z] = lvl === '1' ? [b, b + 4] : lvl === '2' ? [b, b + 8] : [b - 3, b + 11]; let p = -1; rows.push({ c, notes: Array.from({ length: 8 }, () => { let d; do d = a + rnd(z - a + 1); while (d === p); p = d; return { d }; }) }); }
    out.innerHTML = `<div class="abhead"><b>${T.sheet}</b><span>${T.name} ____________________</span><span>${T.date} __________</span></div>` + rows.map(r => `<div class="abrow">${staffSvg({ clef: r.c, notes: r.notes, width: 420, labels: false, blank: true })}</div>`).join('')
      + `<div class="absol"><b>${T.sol}</b>${rows.map((r, i) => `<p>${i + 1}. ${r.notes.map(n => letter(n.d, L)).join(' ')}</p>`).join('')}<small>notenbruecke.de</small></div>`; };
  $('#abNew').onclick = make; $('#abPrint').onclick = () => { count('notentest/gedruckt'); print(); }; $('#abClef').onchange = $('#abLvl').onchange = make; make();
}
