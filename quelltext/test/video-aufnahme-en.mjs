// Englische Fassung (/en/): node test/video-aufnahme-en.mjs <ausgabe-ordner> [jump|regen|bau] [noten] [fehlerquote] [breite] [höhe] [dpr]
import { chromium } from 'playwright'; import path from 'node:path'; import fs from 'node:fs';
const [out = '/tmp/vid', type = 'jump', N = '14', miss = '0.1', VW = '540', VH = '700', DPR = '2'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: +VW, height: +VH }, deviceScaleFactor: +DPR, locale: 'en-US', hasTouch: true });
await ctx.addInitScript(() => { const C = window.AudioContext || window.webkitAudioContext; const orig = AudioNode.prototype.connect; window.__rec = { chunks: [] };
  AudioNode.prototype.connect = function (d, ...a) { const r = orig.call(this, d, ...a); if (d instanceof AudioDestinationNode) { const c = this.context; if (!c.__tap) { c.__tap = c.createMediaStreamDestination(); const mr = new MediaRecorder(c.__tap.stream, { mimeType: 'audio/webm;codecs=opus' }); mr.ondataavailable = e => window.__rec.chunks.push(e.data); mr.start(250); window.__rec.mr = mr; window.__rec.t0 = performance.now(); } orig.call(this, c.__tap); } return r; }; });
const page = await ctx.newPage(); const T0 = Date.now(); const frames = []; fs.mkdirSync(path.join(out, 'f'), { recursive: true });
const cdp = await ctx.newCDPSession(page); cdp.on('Page.screencastFrame', async f => { const n = frames.length; fs.writeFileSync(path.join(out, 'f', `${String(n).padStart(5, '0')}.jpg`), Buffer.from(f.data, 'base64')); frames.push(f.metadata.timestamp); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: +VW * +DPR, maxHeight: +VH * +DPR });
const frei = path.resolve('dist/en/aufnahme.html'); fs.writeFileSync(frei, fs.readFileSync('dist/en/index.html', 'utf8').replace('window.NB_SHOP=true;', '')); // freie Fassung nur für die Aufnahme, wird nicht veröffentlicht
await page.goto('file://' + frei); await page.waitForTimeout(300);
const act = a => page.click(`#screen [data-act="${a}"]`); await act('go'); await page.fill('#pname', 'Mia'); await act('ok'); for (const a of ['skip','new','skip']) { await page.waitForTimeout(150); if (await page.$(`#screen:not([hidden]) [data-act="${a}"]`)) await act(a); } await page.waitForTimeout(200);
await page.evaluate(() => { __lv.LEVELS.slice(0, 6).forEach(l => { __nb.profile.levels[l.id] = { stars: 3 }; }); __lv.LEVELS.slice(0, 6).flatMap(l => l.notes).forEach(k => { __nb.profile.notes[k] = { box: 2, seen: 5, ok: 4 }; }); __nb.profile.daily = { last: '9999-01-01', egg: 0, warm: 0, total: 0 }; __nb.save(); __screens.map(__nb, 0); });
await act('endless'); await page.click(`#screen [data-act="pick"][data-v="${type}"]`); await page.waitForTimeout(80); await page.click('#screen [data-act="keys"], #screen [data-act="go"]'); await page.waitForTimeout(300); if (await page.$('#screen:not([hidden]) [data-act="keys"]')) await act('keys');
const tStart = (Date.now() - T0) / 1000; await page.waitForTimeout(900);
const rnd = (a, b) => a + Math.random() * (b - a);
for (let i = 0; i < +N; i++) {
  if (type === 'jump') { await page.waitForFunction(() => __nb.scene.phase === 'listen', null, { timeout: 10000 }); await page.waitForTimeout(rnd(550, 1100)); const wrong = i > 3 && Math.random() < +miss; await page.evaluate(w => { const s = __nb.scene, m = __mu.midiOf(s.target); s.onNote(w ? m + 2 : m); }, wrong); }
  else if (type === 'regen') { await page.waitForFunction(() => { const s = __nb.scene; return s.active && s.freeze <= 0 && s.active.x <= __nb.W / 3; }, null, { timeout: 10000 }); await page.waitForTimeout(rnd(150, 500)); const l = await page.evaluate(() => __mu.shownLetter(__nb.scene.active.n)); await page.click(`#panel .ans:text-is("${l}")`); }
  else { await page.waitForFunction(() => !__nb.scene.locked, null, { timeout: 10000 }); await page.waitForTimeout(rnd(600, 1100)); await page.evaluate(() => { const s = __nb.scene, t = s.tasks[s.ti].notes[0]; s.pos = __mu.staffPos(t, s.clef); s.setAcc(t.alt); s.place(); }); }
}
await page.waitForTimeout(1500); const tEnd = (Date.now() - T0) / 1000;
const audio = await page.evaluate(async () => { const r = window.__rec; if (!r.mr) return null; r.mr.stop(); await new Promise(x => setTimeout(x, 600)); const blob = new Blob(r.chunks, { type: 'audio/webm' }); const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return { b64: btoa(s), t0: r.t0 / 1000 }; });
const origin = await page.evaluate(() => performance.timeOrigin / 1000); await cdp.send('Page.stopScreencast'); await ctx.close(); await b.close();
// Bildfolge mit echten Zeitabständen für ffmpeg
const lines = []; for (let i = 0; i < frames.length; i++) { lines.push(`file 'f/${String(i).padStart(5, '0')}.jpg'`); lines.push(`duration ${((frames[i + 1] ?? frames[i] + 0.04) - frames[i]).toFixed(4)}`); } lines.push(`file 'f/${String(frames.length - 1).padStart(5, '0')}.jpg'`); fs.writeFileSync(path.join(out, 'bilder.txt'), lines.join('\n'));
const vid = path.join(out, 'bilder.txt'); const frameT0 = frames[0];
if (audio) fs.writeFileSync(path.join(out, 'ton.webm'), Buffer.from(audio.b64, 'base64'));
fs.writeFileSync(path.join(out, 'info.json'), JSON.stringify({ video: vid, tStart, tEnd, frames: frames.length, frameT0, audioStartEpoch: audio ? origin + audio.t0 : null }, null, 1)); console.log(fs.readFileSync(path.join(out, 'info.json'), 'utf8'));
