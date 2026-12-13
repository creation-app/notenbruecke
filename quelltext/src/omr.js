// Noten vom Foto lesen (einfache, gedruckte Noten). Ohne KI und ohne Server: nur Bildrechnung, die auch auf dem Handy schnell genug ist.
// Ablauf: Graubild → Linienabstand schätzen → auf feste Größe bringen → gerade drehen → Notenzeilen streifenweise verfolgen (verträgt
// schiefe, verzerrte und gewölbte Fotos) → jede Zeile „gerade ziehen“ → Schlüssel, Generalvorzeichen, Taktstriche, Notenköpfe, Hälse,
// Fähnchen/Balken, Punkte, Versetzungszeichen (gelten bis zum Taktstrich), Pausen → Stimmen wie beim Datei-Import (piece.js).
// Läuft ohne Browser (Tests in Node mit Rohdaten); im Browser liefert pieceui.js das Graubild aus einem Canvas.

const S = 18;                       // Ziel-Linienabstand in Pixeln (alles wird darauf skaliert)
const SEMI = [0, 2, 4, 5, 7, 9, 11], SHARPS = [3, 0, 4, 1, 5, 2, 6], FLATS = [6, 2, 5, 1, 4, 0, 3];
const EPS = 1e-6;

/** RGBA (Canvas) → Graustufen. */
export function toGray(rgba, w, h) { const g = new Uint8Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8; return g; }

// ---------- Bildgrundlagen ----------
function resize(g, w, h, nw, nh) {
  const o = new Uint8Array(nw * nh), fx = w / nw, fy = h / nh;
  if (fx > 1.5) { // verkleinern: Mittel über die Fläche (sonst gehen dünne Linien verloren)
    for (let y = 0; y < nh; y++) { const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
      for (let x = 0; x < nw; x++) { const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx)); let s = 0, n = 0; for (let yy = y0; yy < y1 && yy < h; yy++) for (let xx = x0; xx < x1 && xx < w; xx++) { s += g[yy * w + xx]; n++; } o[y * nw + x] = n ? s / n : 255; } }
    return o; }
  for (let y = 0; y < nh; y++) { const sy = Math.min(h - 1.001, Math.max(0, (y + 0.5) * fy - 0.5)), y0 = sy | 0, ay = sy - y0;
    for (let x = 0; x < nw; x++) { const sx = Math.min(w - 1.001, Math.max(0, (x + 0.5) * fx - 0.5)), x0 = sx | 0, ax = sx - x0, i = y0 * w + x0;
      o[y * nw + x] = (g[i] * (1 - ax) + g[i + 1] * ax) * (1 - ay) + (g[i + w] * (1 - ax) + g[i + w + 1] * ax) * ay; } }
  return o;
}
function rotate(g, w, h, deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), cx = w / 2, cy = h / 2, o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const xi = cx + (x - cx) * c - (y - cy) * s, yi = cy + (x - cx) * s + (y - cy) * c;
    if (xi < 0 || yi < 0 || xi >= w - 1 || yi >= h - 1) { o[y * w + x] = 255; continue; } const x0 = xi | 0, y0 = yi | 0, ax = xi - x0, ay = yi - y0, i = y0 * w + x0;
    o[y * w + x] = (g[i] * (1 - ax) + g[i + 1] * ax) * (1 - ay) + (g[i + w] * (1 - ax) + g[i + w + 1] * ax) * ay; }
  return o;
}
/** Papierhelligkeit: in Blöcken die hellen Werte (80 %-Grenze), dann weich dazwischen. Anders als ein Mittelwert wird sie neben Tinte nicht dunkler. */
function paperMap(g, w, h, bs) {
  const nx = Math.max(1, Math.ceil(w / bs)), ny = Math.max(1, Math.ceil(h / bs)), P = new Float32Array(nx * ny), hist = new Uint32Array(256);
  for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) { hist.fill(0); let n = 0; const y0 = by * bs, x0 = bx * bs, y1 = Math.min(h, y0 + bs), x1 = Math.min(w, x0 + bs);
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { hist[g[y * w + x]]++; n++; } let c = 0, k = 0; while (k < 255 && c + hist[k] < n * 0.8) { c += hist[k]; k++; } P[by * nx + bx] = k; }
  // Ausreißer glätten: Median über die 3×3-Nachbarblöcke
  const Q = new Float32Array(nx * ny); for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) { const v = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = by + dy, xx = bx + dx; if (yy >= 0 && yy < ny && xx >= 0 && xx < nx) v.push(P[yy * nx + xx]); } v.sort((a, b) => a - b); Q[by * nx + bx] = v[v.length >> 1]; }
  const m = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const fy = Math.min(ny - 1, Math.max(0, (y + 0.5) / bs - 0.5)), y0 = Math.floor(fy), y1 = Math.min(ny - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < w; x++) { const fx = Math.min(nx - 1, Math.max(0, (x + 0.5) / bs - 0.5)), x0 = Math.floor(fx), x1 = Math.min(nx - 1, x0 + 1), ax = fx - x0;
      m[y * w + x] = (Q[y0 * nx + x0] * (1 - ax) + Q[y0 * nx + x1] * ax) * (1 - ay) + (Q[y1 * nx + x0] * (1 - ax) + Q[y1 * nx + x1] * ax) * ay; } }
  return m;
}
/** Mittelwert im Fenster (2r+1)² über ein Summenbild. */
function meanMap(g, w, h, r) {
  const W = w + 1, I = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row; } }
  const m = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
    m[y * w + x] = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((y1 - y0) * (x1 - x0)); } }
  return m;
}
let NOISE = 10; // Mindestabstand zum Umfeld, ab dem ein Pixel als Tinte zählt (aus dem Bildrauschen geschätzt)
const isDark = (g, m) => m - g > Math.max(NOISE, 0.12 * m);
function binarize(g, m) { const b = new Uint8Array(g.length); for (let i = 0; i < g.length; i++) b[i] = isDark(g[i], m[i]) ? 1 : 0; return b; }
/** Rauschen schätzen: Median der Unterschiede benachbarter Pixel (Tinte ist selten, darum stört sie den Median kaum). */
function noiseLevel(g, w, h) { const hist = new Uint32Array(256); let n = 0; for (let y = 3; y < h; y += 3) for (let x = 3; x < w; x += 3) { hist[Math.abs(g[y * w + x] - g[y * w + x - 3])]++; n++; } let c = 0, k = 0; while (k < 255 && c + hist[k] < n / 2) { c += hist[k]; k++; } const med = k + (n / 2 - c) / Math.max(1, hist[k]); return Math.max(5, Math.min(16, 3.5 * med / 0.954)); }
/** Länge des senkrechten schwarzen Laufs, in dem ein Pixel liegt (0 für weiß). */
function vRuns(B, w, h) {
  const o = new Uint16Array(w * h);
  for (let x = 0; x < w; x++) { let y = 0; while (y < h) { if (!B[y * w + x]) { y++; continue; } const y0 = y; while (y < h && B[y * w + x]) y++; const L = y - y0; for (let k = y0; k < y; k++) o[k * w + x] = L; } }
  return o;
}
function hRuns(B, w, h) {
  const o = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) { const r = y * w; let x = 0; while (x < w) { if (!B[r + x]) { x++; continue; } const x0 = x; while (x < w && B[r + x]) x++; const L = x - x0; for (let k = x0; k < x; k++) o[r + k] = L; } }
  return o;
}
/** Liniendicke t und Linienabstand s aus den häufigsten senkrechten Lauflängen. */
function lineStats(B, w, h) {
  // Paare aus schwarzem Lauf (Linie) und folgendem weißem Lauf (Zwischenraum): die häufigste Summe ist der Linienabstand
  const pair = new Float64Array(400), bt = new Float64Array(400 * 24);
  for (let x = 0; x < w; x += 2) { let y = 0, b = 0; while (y < h) { const v = B[y * w + x], y0 = y; while (y < h && B[y * w + x] === v) y++; const L = y - y0;
      if (v) b = L; else { if (b && y < h && b < 24 && b * 2 < L && b + L < 400) { pair[b + L]++; bt[(b + L) * 24 + b]++; } b = 0; } } }
  let s = 4; for (let i = 4; i < 400; i++) { const v = pair[i - 1] + pair[i] + pair[i + 1]; if (v > pair[s - 1] + pair[s] + pair[s + 1]) s = i; }
  let n = 0, ss = 0, tb = new Float64Array(24); for (let i = s - 1; i <= s + 1; i++) { n += pair[i]; ss += pair[i] * i; for (let b = 1; b < 24; b++) tb[b] += bt[i * 24 + b]; }
  let t = 1; for (let b = 1; b < 24; b++) if (tb[b] > tb[t]) t = b; let tn = 0, ts = 0; for (let b = Math.max(1, t - 1); b <= Math.min(23, t + 1); b++) { tn += tb[b]; ts += tb[b] * b; }
  return { t: tn ? ts / tn : t, s: n ? ss / n : s, votes: n };
}
/** Zusammenhängende Flächen (8er-Nachbarschaft). Liefert Etiketten und je Fläche: Ausmaße, Fläche, Schwerpunkt. */
function label(B, w, h) {
  const L = new Int32Array(w * h), comps = [null], stack = new Int32Array(w * h); let n = 0;
  for (let i = 0; i < w * h; i++) { if (!B[i] || L[i]) continue; n++; let sp = 0; stack[sp++] = i; L[i] = n; let x0 = w, x1 = -1, y0 = h, y1 = -1, a = 0, sx = 0, sy = 0;
    while (sp) { const p = stack[--sp], y = (p / w) | 0, x = p - y * w; a++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; const q = yy * w + xx; if (B[q] && !L[q]) { L[q] = n; stack[sp++] = q; } } } }
    comps.push({ id: n, x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, a, cx: sx / a, cy: sy / a }); }
  return { L, comps };
}
/** Kleine Löcher füllen (leere Notenköpfe). Große weiße Flächen – etwa zwischen Balken und Hälsen – bleiben weiß. */
function fillHoles(B, w, h, maxA, maxW, maxH, minW = 0) {
  const o = B.slice(), seen = new Uint8Array(w * h), st = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) { if (B[i] || seen[i]) continue; let sp = 0, n = 0, edge = false, x0 = w, x1 = 0, y0 = h, y1 = 0; const list = []; st[sp++] = i; seen[i] = 1;
    while (sp) { const p = st[--sp], y = (p / w) | 0, x = p - y * w; n++; if (n <= maxA) list.push(p); if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && !B[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; st[sp++] = p - 1; } if (x < w - 1 && !B[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; st[sp++] = p + 1; }
      if (y > 0 && !B[p - w] && !seen[p - w]) { seen[p - w] = 1; st[sp++] = p - w; } if (y < h - 1 && !B[p + w] && !seen[p + w]) { seen[p + w] = 1; st[sp++] = p + w; } }
    if (!edge && n <= maxA && x1 - x0 < maxW && y1 - y0 < maxH && (y1 - y0 + 1) * 4 >= x1 - x0 + 1 && x1 - x0 + 1 >= minW) for (const p of list) o[p] = 1; }
  return o;
}
/** Öffnen mit einer achsparallelen Ellipse (Halbachsen hw, hh): über waagrechte Lauflängen, darum schnell. */
function openEllipse(B, w, h, hw, hh) {
  const half = []; for (let dy = -hh; dy <= hh; dy++) half.push(Math.floor(hw * Math.sqrt(Math.max(0, 1 - (dy / (hh + 0.5)) ** 2))));
  const left = new Uint16Array(w * h), right = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) { const r = y * w; let c = 0; for (let x = 0; x < w; x++) { c = B[r + x] ? c + 1 : 0; left[r + x] = c; } c = 0; for (let x = w - 1; x >= 0; x--) { c = B[r + x] ? c + 1 : 0; right[r + x] = c; } }
  const E = new Uint8Array(w * h);
  for (let y = hh; y < h - hh; y++) for (let x = hw; x < w - hw; x++) { let ok = 1; for (let k = 0; k < half.length; k++) { const q = (y + k - hh) * w + x, need = half[k] + 1; if (left[q] < need || right[q] < need) { ok = 0; break; } } E[y * w + x] = ok; }
  // Dehnen: Abstand zum nächsten Kernpunkt in jeder Zeile
  const near = new Uint16Array(w * h).fill(65535);
  for (let y = 0; y < h; y++) { const r = y * w; let last = -1e5; for (let x = 0; x < w; x++) { if (E[r + x]) last = x; near[r + x] = Math.min(65535, x - last); } last = 1e5; for (let x = w - 1; x >= 0; x--) { if (E[r + x]) last = x; const d = last - x; if (d < near[r + x]) near[r + x] = d; } }
  const O = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!B[y * w + x]) continue; for (let k = 0; k < half.length; k++) { const yy = y - (k - hh); if (yy < 0 || yy >= h) continue; if (near[yy * w + x] <= half[k]) { O[y * w + x] = 1; break; } } }
  O.core = E; return O;
}

// ---------- Schritt 1: Bild vorbereiten ----------
/** Leicht weichzeichnen (3×3), damit Bildrauschen keine Tintenpunkte erzeugt. */
function smooth(g, w, h) { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; s += g[yy * w + xx] * (dx || dy ? 1 : 2); n += dx || dy ? 1 : 2; } } o[y * w + x] = s / n; } return o; }
function prepare(img) {
  let { w, h, g } = img;
  const big = Math.max(w, h); if (big > 2600) { const f = 2600 / big, nw = Math.round(w * f), nh = Math.round(h * f); g = resize(g, w, h, nw, nh); w = nw; h = nh; }
  g = smooth(g, w, h); NOISE = noiseLevel(g, w, h);
  let m = meanMap(g, w, h, Math.max(15, Math.round(Math.min(w, h) / 40))), B = binarize(g, m), st = lineStats(B, w, h);
  if (!(st.s > 4 && st.s < 120) || st.votes < 20) throw new Error('Ich finde auf dem Bild keine Notenlinien. Fotografiere das Blatt gerade von oben und so, dass es das Bild füllt.');
  const f = S / st.s; if (Math.abs(f - 1) > 0.06) { const nw = Math.round(w * f), nh = Math.round(h * f); if (nw * nh > 16e6) throw new Error('Die Noten sind auf dem Bild sehr klein. Fotografiere näher heran.'); g = resize(g, w, h, nw, nh); w = nw; h = nh; }
  NOISE = noiseLevel(g, w, h);
  m = meanMap(g, w, h, Math.round(2.5 * S)); B = binarize(g, m);
  // gerade drehen: Winkel, bei dem die dünnen waagrechten Striche die schärfsten Zeilen ergeben
  const ang = skewAngle(B, w, h); if (Math.abs(ang) > 0.15) { g = rotate(g, w, h, ang); m = meanMap(g, w, h, Math.round(2.5 * S)); B = binarize(g, m); }
  const paper = paperMap(g, w, h, Math.round(2 * S));
  st = lineStats(B, w, h);
  return { w, h, g, m, paper, B, t: Math.max(1, st.t), s: st.s, angle: ang, scale: f };
}
function skewAngle(B, w, h) {
  const vr = vRuns(B, w, h), pts = []; for (let y = 0; y < h; y += 1) for (let x = 2; x < w - 2; x += 2) { const i = y * w + x; if (B[i] && vr[i] <= 4 && B[i - 2] && B[i + 2]) pts.push(x, y); }
  if (pts.length < 200) return 0; let best = 0, bestV = -1; const H = new Float64Array(h + 2 * w);
  const score = a => { const t = Math.tan(a * Math.PI / 180); H.fill(0); for (let k = 0; k < pts.length; k += 2) { const yy = Math.round(pts[k + 1] - pts[k] * t) + w; if (yy >= 0 && yy < H.length) H[yy]++; } let v = 0; for (let i = 0; i < H.length; i++) v += H[i] * H[i]; return v; };
  for (let a = -8; a <= 8.001; a += 0.5) { const v = score(a); if (v > bestV) { bestV = v; best = a; } }
  let c = best; for (let a = c - 0.45; a <= c + 0.451; a += 0.1) { const v = score(a); if (v > bestV) { bestV = v; best = a; } }
  return best;
}

// ---------- Schritt 2: Notenzeilen finden (streifenweise, damit schiefe oder gewölbte Zeilen gehen) ----------
function findStaves(P) {
  const { w, h, g, paper } = P, SW = 3 * S, strips = [], D = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { const d = paper[i] - g[i]; D[i] = d > 0 ? Math.min(255, d) : 0; }
  // Je Streifen und Zeile der Median der „Dunkelheit“: Notenlinien laufen durch den ganzen Streifen, Notenköpfe nicht
  const tmp = new Uint8Array(SW + 2), hist = new Uint16Array(256);
  for (let x0 = 0; x0 + SW / 2 < w; x0 += SW) { const x1 = Math.min(w, x0 + SW), n = x1 - x0, pr = new Float32Array(h);
    for (let y = 0; y < h; y++) { const r = y * w; hist.fill(0); for (let x = x0; x < x1; x++) hist[D[r + x]]++; let c = 0, k = 0; while (k < 255 && c + hist[k] <= n / 2) { c += hist[k]; k++; } pr[y] = k; }
    const sorted = Array.from(pr).sort((a, b) => a - b), top = Math.min(60, sorted[Math.floor(h * 0.995)]), thr = Math.max(5, 0.7 * NOISE, 0.3 * top);
    const lines = []; let y = 0;
    while (y < h) { if (pr[y] < thr) { y++; continue; } let sw = 0, sy = 0, pk = 0; const y0 = y; while (y < h && pr[y] >= thr * 0.6) { sw += pr[y]; sy += pr[y] * y; pk = Math.max(pk, pr[y]); y++; } let half = 0; for (let k = y0; k < y; k++) if (pr[k] >= pk / 2) half++; // unscharfe Fotos: Linien sind breit verwischt, darum die Breite auf halber Höhe nehmen
      if (half <= Math.max(3, 0.4 * S) && y - y0 <= 0.75 * S) lines.push({ y: sy / sw, p: sw, th: half }); }
    const found = []; let i = 0;
    while (i + 4 < lines.length) {
      const ok = k => { if (k + 4 >= lines.length) return 0; const ys = lines.slice(k, k + 5).map(l => l.y), d = []; for (let j = 0; j < 4; j++) d.push(ys[j + 1] - ys[j]);
        if (Math.min(...d) < 0.72 * S || Math.max(...d) > 1.35 * S || Math.max(...d) - Math.min(...d) > 0.3 * S) return 0; return Math.min(...lines.slice(k, k + 5).map(l => l.p)); };
      const a = ok(i); if (!a) { i++; continue; } const b = ok(i + 1); if (b > a) { i++; continue; } // Hilfslinie oder Linie darüber: die stärkere Fünfergruppe nehmen
      found.push(lines.slice(i, i + 5).map(l => l.y)); i += 5; }
    strips.push({ xc: (x0 + x1) / 2, x0, x1, staves: found });
  }
  // Streifen zu Zeilen verbinden
  const tracks = [];
  strips.forEach((st, si) => { for (const ys of st.staves) { const cy = (ys[0] + ys[4]) / 2; let best = null, bd = 1e9;
      for (const tr of tracks) { const last = tr.pts[tr.pts.length - 1], gap = si - last.si; if (gap < 1 || gap > 8) continue; const slope = tr.pts.length > 1 ? (last.cy - tr.pts[tr.pts.length - 2].cy) / (last.si - tr.pts[tr.pts.length - 2].si) : 0, pred = last.cy + slope * gap, d = Math.abs(pred - cy);
        if (d < 0.45 * S + 0.1 * S * gap && d < bd) { bd = d; best = tr; } }
      const pt = { si, xc: st.xc, ys, cy }; if (best) best.pts.push(pt); else tracks.push({ pts: [pt] }); } });
  let staves = tracks.filter(tr => tr.pts.length >= 3).map(tr => ({ pts: cleanTrack(tr.pts) }));
  // gerissene Zeilen (viel Notentext dazwischen) wieder zusammensetzen
  staves.sort((a, b) => a.pts[0].si - b.pts[0].si);
  const cyAt = (tr, si) => { const p = tr.pts; if (si <= p[0].si) return p[0].cy; if (si >= p[p.length - 1].si) return p[p.length - 1].cy; let k = 1; while (p[k].si < si) k++; const a = p[k - 1], b = p[k]; return a.cy + (b.cy - a.cy) * (si - a.si) / (b.si - a.si || 1); };
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < staves.length; i++) for (let j = 0; j < staves.length; j++) { if (i === j || !staves[i] || !staves[j]) continue; const A = staves[i], Bt = staves[j];
    const a0 = A.pts[0].si, a1 = A.pts[A.pts.length - 1].si, b0 = Bt.pts[0].si, b1 = Bt.pts[Bt.pts.length - 1].si, gap = Math.max(0, b0 - a1, a0 - b1);
    if (gap > 40) continue; const si = gap ? (b0 > a1 ? b0 : b1) : Math.round((Math.max(a0, b0) + Math.min(a1, b1)) / 2), d = Math.abs(cyAt(A, gap && b0 > a1 ? a1 : si) - cyAt(Bt, si));
    if (d < 0.6 * S + 0.02 * S * gap) { const seen = new Set(A.pts.map(p => p.si)); for (const p of Bt.pts) if (!seen.has(p.si)) A.pts.push(p); A.pts.sort((x, y) => x.si - y.si); staves[j] = null; } }
  staves = staves.filter(Boolean).map(tr => { const pts = cleanTrack(tr.pts); return { pts, x0: strips[pts[0].si].x0, x1: strips[pts[pts.length - 1].si].x1 }; }).filter(s => s.pts.length >= 3);
  // Enden nachfahren: Spalte für Spalte, solange die Linien weitergehen (der Anfang mit Schlüssel und Vorzeichen fehlt in den Streifen oft)
  for (const st of staves) for (const dir of [-1, 1]) { // dabei die Lage nachführen (Wölbung, Perspektive) und als neue Stützpunkte merken
    const end = dir < 0 ? st.pts[0] : st.pts[st.pts.length - 1]; let x = end.xc, ys = end.ys.slice(), gap = 0, last = x, slope = 0; const added = [];
    { const p = st.pts, k = dir < 0 ? Math.min(p.length - 1, 2) : Math.max(0, p.length - 3), o = p[k]; if (o !== end) slope = ((end.ys[0] + end.ys[4]) - (o.ys[0] + o.ys[4])) / 2 / (end.xc - o.xc); }
    const thr = Math.max(5, NOISE * 0.6), step = Math.max(2, Math.round(S / 3));
    while (x + dir * step > 0 && x + dir * step < w - 1 && gap < 1.2 * S) { x += dir * step; for (let i = 0; i < 5; i++) ys[i] += slope * dir * step;
      let bestD = 0, bestS = -1e9; for (let d = -3; d <= 3; d++) { let sum = 0, c = 0; for (let i = 0; i < 5; i++) { const y = Math.round(ys[i] + d); if (y < 1 || y >= h - 1) continue; let mx = 0; for (let xx = x - 1; xx <= x + 1; xx++) mx = Math.max(mx, D[y * w + xx], (D[(y - 1) * w + xx] + D[(y + 1) * w + xx]) / 2); sum += mx; if (mx >= thr) c++; } const sc = sum - Math.abs(d) * 2 + (c >= 4 ? 1000 : 0); if (sc > bestS) { bestS = sc; bestD = d; } }
      if (bestS >= 1000) { for (let i = 0; i < 5; i++) ys[i] += bestD * 0.5; gap = 0; last = x; added.push({ si: -1, xc: x, ys: ys.slice(), cy: (ys[0] + ys[4]) / 2 }); } else gap += step; }
    if (dir < 0) { st.x0 = Math.min(st.x0, last); st.pts.unshift(...added.filter((_, i) => i % 3 === 2).reverse()); } else { st.x1 = Math.max(st.x1, last); st.pts.push(...added.filter((_, i) => i % 3 === 2)); } }
  // Zwei Spuren übereinander, die sich überlappen (eine um eine Linie verrutscht): die schwächere weg
  const real = st => st.pts.filter(p => p.si >= 0).length;
  for (let i = 0; i < staves.length; i++) for (let j = 0; j < staves.length; j++) { const A = staves[i], Bt = staves[j]; if (!A || !Bt || i === j) continue; const o0 = Math.max(A.x0, Bt.x0), o1 = Math.min(A.x1, Bt.x1); if (o1 - o0 < 0.3 * Math.min(A.x1 - A.x0, Bt.x1 - Bt.x0)) continue;
    const xm = (o0 + o1) / 2; if (Math.abs(yAt(A, xm, 2) - yAt(Bt, xm, 2)) < 3.5 * S) { if (real(A) >= real(Bt)) staves[j] = null; else staves[i] = null; } }
  staves = staves.filter(Boolean);
  // nach der Lage sortieren (oben nach unten), mit dem Mittelpunkt bei gleicher Spalte
  staves.sort((a, b) => yAt(a, (Math.max(a.x0, b.x0) + Math.min(a.x1, b.x1)) / 2, 2) - yAt(b, (Math.max(a.x0, b.x0) + Math.min(a.x1, b.x1)) / 2, 2));
  return staves;
}
/** Ausreißer (falsch zugeordnete Streifen) entfernen. */
function cleanTrack(pts) {
  if (pts.length < 4) return pts; const keep = [];
  for (let i = 0; i < pts.length; i++) { const nb = pts.slice(Math.max(0, i - 2), i).concat(pts.slice(i + 1, i + 3)); const med = nb.map(p => p.cy).sort((a, b) => a - b)[nb.length >> 1]; if (Math.abs(pts[i].cy - med) < 0.6 * S + 0.08 * S * Math.abs(pts[i].si - pts[Math.min(pts.length - 1, i + 1)].si)) keep.push(pts[i]); }
  return keep.length >= 3 ? keep : pts;
}
/** y der Linie li (0 = oben … 4 = unten) bei x – linear zwischen den Streifen, außen verlängert. */
function yAt(st, x, li) {
  const p = st.pts; if (x <= p[0].xc) { if (p.length < 2) return p[0].ys[li]; const a = p[0], b = p[Math.min(p.length - 1, 2)]; return a.ys[li] + (b.ys[li] - a.ys[li]) * (x - a.xc) / (b.xc - a.xc || 1); }
  if (x >= p[p.length - 1].xc) { const a = p[Math.max(0, p.length - 3)], b = p[p.length - 1]; return b.ys[li] + (b.ys[li] - a.ys[li]) * (x - b.xc) / (b.xc - a.xc || 1); }
  let k = 1; while (p[k].xc < x) k++; const a = p[k - 1], b = p[k]; return a.ys[li] + (b.ys[li] - a.ys[li]) * (x - a.xc) / (b.xc - a.xc);
}

// ---------- Schritt 3: jede Zeile gerade ziehen ----------
const V0 = 6 * S, HB = 16 * S; // in der Zeile: oberste Linie bei V0, unterste bei V0 + 4S, Höhe HB
function band(P, staves, k) {
  const st = staves[k], { w, h, g, m } = P, xs = Math.max(0, Math.floor(st.x0 - 2 * S)), xe = Math.min(w - 1, Math.ceil(st.x1 + 2 * S)), W = xe - xs + 1, R = new Uint8Array(W * HB), G = new Uint8Array(W * HB).fill(255);
  const prev = staves.slice(0, k).filter(o => o.x1 > xs && o.x0 < xe).pop(), next = staves.slice(k + 1).find(o => o.x1 > xs && o.x0 < xe);
  const ymap = new Float32Array(W * HB), own0 = new Int16Array(W), own1 = new Int16Array(W);
  for (let u = 0; u < W; u++) { const x = xs + u, y0 = yAt(st, x, 0), y4 = yAt(st, x, 4), sp = (y4 - y0) / 4, lim0 = prev ? (yAt(prev, x, 4) + y0) / 2 : -1e9, lim1 = next ? (yAt(next, x, 0) + y4) / 2 : 1e9;
    own0[u] = Math.max(0, Math.ceil(V0 + (Math.max(lim0, 0) - y0) * S / sp)); own1[u] = Math.min(HB - 1, Math.floor(V0 + (Math.min(lim1, h - 2) - y0) * S / sp));
    for (let v = 0; v < HB; v++) { const y = y0 + (v - V0) * sp / S; ymap[v * W + u] = y; if (y < 0 || y >= h - 1 || y < lim0 || y > lim1) continue; const yi = y | 0, ay = y - yi, i = yi * w + x;
      const gv = g[i] * (1 - ay) + g[i + w] * ay, mv = m[i] * (1 - ay) + m[i + w] * ay; G[v * W + u] = gv; R[v * W + u] = isDark(gv, mv) ? 1 : 0; } }
  return { xs, W, R, G, ymap, own0, own1, xL: Math.max(0, Math.round(st.x0 - xs)), xR: Math.min(W - 1, Math.round(st.x1 - xs)) };
}

// ---------- Schritt 4: eine Zeile lesen ----------
const LINE = i => V0 + i * S;
function readStaff(bd, t, opts = {}) {
  const { W, R: R0 } = bd, H = HB, R = R0.slice(), vr0 = vRuns(R0, W, H);
  const xL = bd.xL, xR = bd.xR; // Anfang und Ende der Zeile (beim Finden der Zeilen bestimmt)
  const lt = Math.max(1, t);
  // Genaue Lage jeder Linie, abschnittsweise nachgemessen (das Geradeziehen ist auf ein paar Pixel genau)
  const LY = []; { const win = Math.round(4 * S), half = win >> 1, thin = new Uint8Array(W * H); for (let q = 0; q < W * H; q++) thin[q] = R0[q] && vr0[q] <= lt + 3 ? 1 : 0;
    for (let i = 0; i < 5; i++) { const centers = [], offs = []; for (let wc = half; wc < W + half; wc += half) { const u0 = Math.max(0, wc - half), u1 = Math.min(W, wc + half); let best = -1, bo = 0; const pr = [];
        for (let d = -8; d <= 8; d++) { const y = LINE(i) + d; let c = 0; for (let u = u0; u < u1; u++) c += thin[y * W + u]; pr.push(c); }
        for (let k = 1; k < pr.length - 1; k++) { const v = pr[k - 1] + pr[k] + pr[k + 1]; if (v > best) { best = v; bo = k - 8; } }
        if (best >= 0.5 * (u1 - u0)) { let sw = 0, sy = 0; for (let k = Math.max(0, bo + 8 - 2); k <= Math.min(16, bo + 8 + 2); k++) { sw += pr[k]; sy += pr[k] * (k - 8); } centers.push(wc); offs.push(sw ? sy / sw : bo); } }
      const ly = new Float32Array(W); for (let u = 0; u < W; u++) { if (!centers.length) { ly[u] = LINE(i); continue; } let k = 0; while (k < centers.length - 1 && centers[k + 1] < u) k++; const c0 = centers[k], c1 = centers[Math.min(centers.length - 1, k + 1)];
        ly[u] = LINE(i) + (u <= c0 || c1 === c0 ? offs[k] : u >= c1 ? offs[Math.min(centers.length - 1, k + 1)] : offs[k] + (offs[k + 1] - offs[k]) * (u - c0) / (c1 - c0)); }
      LY.push(ly); } }
  const lineBand = (i, u) => [Math.round(LY[i][u] - lt / 2 - 1), Math.round(LY[i][u] + lt / 2 + 1) + 1];
  // Linien entfernen (nur dort, wo senkrecht nichts Dickeres durchläuft)
  for (let i = 0; i < 5; i++) for (let u = 0; u < W; u++) { const [a, b] = lineBand(i, u); for (let y = a; y < b; y++) { const q = y * W + u; if (vr0[q] <= lt + 2) R[q] = 0; } }
  const Rl = R.slice(); for (let i = 0; i < 5; i++) for (let u = 0; u < W; u++) { const [a, b] = lineBand(i, u); if (!R0[(a - 1) * W + u] && !R0[b * W + u]) for (let y = a; y < b; y++) Rl[y * W + u] = 0; } // Linien ganz weg (nur zum Abgrenzen des Schlüssels)
  // Hilfslinien: kurze, dünne waagrechte Striche im Linienabstand ober- und unterhalb – auch weg
  { const hr = hRuns(R, W, H), vr = vRuns(R, W, H); for (const sgn of [-1, 1]) for (let j = 1; j <= 5; j++) { const yc = sgn < 0 ? LINE(0) - j * S : LINE(4) + j * S; for (let y = Math.round(yc - lt / 2 - 2); y <= Math.round(yc + lt / 2 + 2); y++) { if (y < 0 || y >= H) continue; for (let u = 0; u < W; u++) { const q = y * W + u; if (R[q] && vr[q] <= lt + 2 && hr[q] >= 1.1 * S && hr[q] <= 3.2 * S) R[q] = 0; } } } }
  for (let u = 0; u < W; u++) if (u < xL - 2 || u > xR + 3) for (let v = 0; v < H; v++) R[v * W + u] = 0;
  // senkrechte Striche (Hälse, Taktstriche) stehen auf Fotos oft leicht schräg: für ihre Länge zwei Pixel seitlich mitzählen
  const Rd = new Uint8Array(W * H); for (let v = 0; v < H; v++) { const r = v * W; for (let u = 0; u < W; u++) if (R[r + u]) for (let k = Math.max(0, u - 2); k <= Math.min(W - 1, u + 2); k++) Rd[r + k] = 1; }
  const vr = vRuns(R, W, H), { L: full, comps: fc } = label(R, W, H);
  // Barlines: senkrechter Strich genau über die Zeile, an dem kein Notenkopf hängt
  // Köpfe: Löcher (leere Köpfe) füllen, dann alles wegnehmen, was dünner als ein Kopf ist
  const Rc = R.slice(), cw = Math.max(3, Math.round(0.65 * S));
  for (let i = 0; i < 5; i++) { const a = Math.round(Math.min(...LY[i]) - lt / 2 - 1), b = Math.round(Math.max(...LY[i]) + lt / 2 + 2); for (let y = a; y < b; y++) { const r = y * W, row = R.subarray(r, r + W); let last = -1e5; for (let u = 0; u < W; u++) { if (row[u]) { if (u - last > 1 && u - last <= cw) for (let k = last + 1; k < u; k++) Rc[r + k] = 1; last = u; } } } }
  const ehw = Math.max(3, Math.round(0.46 * S)), ehh = Math.max(2, Math.round(0.36 * S)), F = fillHoles(Rc, W, H, Math.round(0.6 * S * S), 1.3 * S, 0.9 * S, 0.42 * S), O = openEllipse(F, W, H, ehw, ehh), { comps: cores } = label(O.core, W, H);
  // Köpfe über ihre Kerne finden: so bleiben Kopf und ein dicht danebenstehendes Vorzeichen getrennt
  const hc = [null]; for (let k = 1; k < cores.length; k++) { const k0 = cores[k], x0 = Math.max(0, k0.x0 - ehw), x1 = Math.min(W - 1, k0.x1 + ehw), y0 = Math.max(0, k0.y0 - ehh), y1 = Math.min(H - 1, k0.y1 + ehh); let a = 0, ink = 0;
    for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) { const q = v * W + u; if (O[q]) { a++; if (R[q]) ink++; } } hc.push({ x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, a, ink, cx: k0.cx, cy: k0.cy }); }
  const headArea = Math.PI / 4 * 1.25 * S * S, heads = [], headComp = new Set();
  for (let k = 1; k < hc.length; k++) { const c = hc[k]; if (c.a < 0.3 * headArea || c.a > 2.4 * headArea || c.h > 1.5 * S || c.w > 2.4 * S || c.w < 0.8 * S || c.h < 0.55 * S) continue;
    if (c.cy < LINE(0) - 5.5 * S || c.cy > LINE(4) + 5.5 * S) continue;
    { let a = Math.round(c.cx), b = a; const r = Math.round(c.cy) * W; while (a > 0 && R[r + a - 1]) a--; while (b < W - 1 && R[r + b + 1]) b++; if (b - a > 2.6 * S) continue; } // Balken, kein Kopf
    if (c.w < 1.05 * S) { // ein Be sieht wie ein kleiner Kopf aus – aber sein Strich geht links nach oben
      let upLeft = false, right = false; for (let u = Math.max(0, c.x0 - 2); u <= c.x0 + 0.3 * S; u++) { let v = c.y0 + 2; while (v > 0 && R[(v - 1) * W + u]) v--; if (c.y0 - v >= 0.9 * S && vr[(c.y0 + 2) * W + u] >= 1.5 * S) upLeft = true; }
      for (let u = Math.round(c.x1 - 0.3 * S); u <= Math.min(W - 1, c.x1 + 2); u++) if (vr[Math.round(c.cy) * W + u] >= 1.5 * S) right = true; if (upLeft && !right) continue; }
    let en = 0, ei = 0; for (let v = Math.round(c.cy - 0.4 * S); v <= Math.round(c.cy + 0.4 * S); v++) for (let u = Math.round(c.cx - 0.5 * S); u <= Math.round(c.cx + 0.5 * S); u++) { if (u < 0 || v < 0 || u >= W || v >= H) continue; const dx = (u - c.cx) / (0.5 * S), dy = (v - c.cy) / (0.4 * S); if (dx * dx + dy * dy > 1) continue; en++; if (R[v * W + u]) ei++; }
    heads.push({ ...c, hollow: ei / Math.max(1, en) < 0.78, pos: (() => { const u = Math.min(W - 1, Math.max(0, Math.round(c.cx))), sp = (LY[4][u] - LY[0][u]) / 4; return Math.round((LY[4][u] - c.cy) / (sp / 2)); })(), comp: full[Math.round(c.cy) * W + Math.round(c.cx)] || 0 }); }
  for (const hd of heads) { if (!hd.comp) { for (let v = hd.y0; v <= hd.y1 && !hd.comp; v++) for (let u = hd.x0; u <= hd.x1; u++) if (full[v * W + u]) { hd.comp = full[v * W + u]; break; } } if (hd.comp) headComp.add(hd.comp); }
  // Taktstriche
  const bars = []; { const cols = [];
    for (let u = Math.max(0, xL - 2); u <= Math.min(W - 1, xR + 2); u++) { let v0 = LINE(0) + 1; if (!Rd[v0 * W + u] && !Rd[(v0 - 2) * W + u]) continue; if (!Rd[v0 * W + u]) v0 -= 2; while (v0 > 0 && Rd[(v0 - 1) * W + u]) v0--; let v1 = v0; while (v1 < H && Rd[v1 * W + u]) v1++;
      if (v0 > LINE(0) + 0.3 * S || v1 < LINE(4) - 0.3 * S) continue; if (!((v0 >= LINE(0) - 0.45 * S || v0 <= Math.max(bd.own0[u] + 2, LINE(0) - 3.2 * S)) && (v1 <= LINE(4) + 0.45 * S || v1 >= Math.min(bd.own1[u] - 2, LINE(4) + 3.2 * S)))) continue; // Schlüssel-Strich ragt nur etwas über die Zeile
      let c = null; for (let k = -2; k <= 2 && !c; k++) { const uu = u + k; if (uu < 0 || uu >= W) continue; c = fc[full[LINE(2) * W + uu]] || fc[full[(LINE(1) + 2) * W + uu]] || null; } if (!c || headComp.has(c.id)) continue; cols.push({ u, c }); }
    for (const { u, c } of cols) { const l = bars[bars.length - 1]; if (l && u - l.x1 <= 1) { l.x1 = u; continue; } bars.push({ x: u, x1: u, comp: c.w <= 0.9 * S ? c.id : 0 }); }
    for (let i = bars.length - 1; i >= 0; i--) { if (bars[i].x1 - bars[i].x > 0.7 * S + 4) bars.splice(i, 1); else { bars[i].x += 2; bars[i].x1 -= 2; } }
    for (let i = bars.length - 1; i > 0; i--) if (bars[i].x - bars[i - 1].x1 <= 0.6 * S) { bars[i - 1].x1 = bars[i].x1; bars.splice(i, 1); } } // Doppelstrich
  const barComp = new Set(bars.map(b => b.comp).filter(Boolean));
  // Schlüssel: der größte Fleck am Zeilenanfang
  const used = new Set();
  const free = k => k && !headComp.has(k) && !barComp.has(k);
  // über Spalten statt Flächen, weil der Schlüssel oft am Anfangsstrich hängt oder in Stücke zerfällt
  const rTop = Math.max(0, Math.round(LINE(0) - 2.6 * S)), rBot = Math.min(H - 1, Math.round(LINE(4) + 2.6 * S)), atStaff = k => { const c = fc[k]; return c && c.y1 >= LINE(0) - 0.4 * S && c.y0 <= LINE(4) + 0.4 * S; }, colInk = u => { let c = 0; for (let v = rTop; v <= rBot; v++) { const q = v * W + u; if (Rl[q] && atStaff(full[q])) c++; } return c; };
  const longCol = u => bars.some(b => u >= b.x - 3 && u <= b.x1 + 3);
  let clef = null, clefEnd = xL + 0.5 * S, cs = Math.max(0, xL - Math.round(0.5 * S));
  { const fb = bars.find(b => b.x < xL + 2.5 * S); if (fb) cs = Math.max(cs, fb.x1 + 4); } // Klammer und Anfangsstrich des Systems überspringen
  { let u = cs, start = -1, end = -1, gap = 0; // erster Tintenblock, der breit genug ist (Klammer und Anfangsstrich davor überspringen)
    for (; u < Math.min(W, xL + 6 * S); u++) { const ink = colInk(u) > 1 && !longCol(u); if (ink) { if (start < 0) start = u; end = u; gap = 0; } else if (start >= 0 && ++gap > 0.22 * S) { if (end - start >= 1.2 * S) break; start = -1; gap = 0; } }
    if (start >= 0) cs = start; else end = cs;
    if (end - cs > 3.2 * S) { // Schlüssel und erstes Vorzeichen hängen aneinander: nur die Teile nehmen, die am Anfang beginnen
      let e2 = cs; for (const c of fc) if (c && c.x0 >= cs - 2 && c.x0 <= cs + 0.8 * S && c.y1 >= LINE(0) - 0.5 * S && c.y0 <= LINE(4) + 0.5 * S && c.h > S && !barComp.has(c.id) && c.x1 - cs <= 3.2 * S) e2 = Math.max(e2, c.x1);
      for (const c of fc) if (c && c.x0 > e2 && c.x0 <= e2 + 0.5 * S && c.w < 0.6 * S && c.h < 0.6 * S) e2 = Math.max(e2, c.x1); if (e2 - cs >= 1.2 * S) end = e2; }
    if (end - cs >= 1.2 * S && end - cs <= 3.6 * S) { let y0 = H, y1 = 0; for (let x = cs; x <= end; x++) { if (longCol(x)) continue; for (let v = rTop; v <= rBot; v++) { const q = v * W + x; if (!R[q]) continue; const c = fc[full[q]]; if (c && c.y1 >= LINE(0) - 0.5 * S && c.y0 <= LINE(4) + 0.5 * S && c.h > 0.5 * S && !(c.w <= 0.7 * S && c.h >= 4 * S)) { if (v < y0) y0 = v; if (v > y1) y1 = v; } } }
      clefEnd = end; for (const c of fc) if (c && c.x0 >= cs - 2 && c.x1 <= end + 0.7 * S && !headComp.has(c.id) && !barComp.has(c.id)) { used.add(c.id); if (c.w < 0.6 * S && c.h < 0.6 * S) clefEnd = Math.max(clefEnd, c.x1); }
      if (y0 < LINE(0) - 0.6 * S && y1 > LINE(4) + 0.6 * S) clef = 'treble'; else if (y1 - y0 >= 2.3 * S && y1 - y0 <= 4.4 * S && y0 > LINE(0) - 1.2 * S && y1 < LINE(4) + 0.5 * S) clef = 'bass'; } }
  // Generalvorzeichen: Kreuze oder Bes gleich hinter dem Schlüssel
  let fifths = 0, keyEnd = clefEnd, timeEnd = clefEnd; const ks = [];
  { const cand = fc.filter(c => c && free(c.id) && c.x0 > clefEnd - 0.2 * S && c.x0 < clefEnd + 12 * S && c.y1 > LINE(0) - 2 * S && c.y0 < LINE(4) + S && c.h >= 1.4 * S).sort((a, b) => a.x0 - b.x0); let last = clefEnd;
    // Abstand von Zeichen zu Zeichen (gedruckt etwa 1,1 Linienabstände). Auf unscharfen Fotos fließen eng stehende Zeichen manchmal zusammen oder fallen weg:
    // Eine Lücke von genau zwei, drei Abständen heißt dann, dass dazwischen Zeichen gleicher Art stehen.
    const PITCH = 1.15 * S, accLike = c => c.h >= 1.8 * S && c.h <= 3.4 * S && c.w >= 0.4 * S && c.w <= 1.3 * S; let lastX0 = null;
    for (let ci = 0; ci < cand.length; ci++) { const c = cand[ci]; if (c.x0 - last > (ks.length ? 1.6 : 2.6) * S && !(ks.length && c.x0 - lastX0 < 4 * PITCH + 0.5 * S)) break; let kind = accKind(c, full, R, W);
      if (!kind && accLike(c)) { if (ks.length) kind = ks[0]; /* unscharf, aber an der Stelle der Vorzeichen: wie die anderen */ else { const nx = cand[ci + 1]; const k2 = nx && nx.x0 - c.x1 < 1.6 * S ? accKind(nx, full, R, W) : null; if (k2 === 'sharp' || k2 === 'flat') kind = k2; } }
      if (!kind || kind === 'natural') break; if (ks.length && kind !== ks[0]) break; const nextAcc = cand.find(o => o !== c && o.x0 > c.x1 - 0.2 * S && o.x0 - c.x1 < 3 * S && accLike(o) && accKind(o, full, R, W) === kind);
      if (heads.some(hd => hd.cx > c.x0 - 0.3 * S && hd.cx < c.x1 + 1.2 * S && !(nextAcc && hd.cx < nextAcc.x1 + 0.2 * S) && !(hd.cx < c.x1 && hd.cx > c.x0))) break; // „Köpfe“ zwischen zwei Vorzeichen sind verwischte Vorzeichen
      if (ks.length) { const steps = Math.round((c.x0 - lastX0) / PITCH); for (let k = 1; k < steps && ks.length < 6; k++) ks.push(kind); }
      ks.push(kind); used.add(c.id); last = c.x1; lastX0 = c.x0; keyEnd = c.x1; }
    const sharp = ks.filter(k => k === 'sharp').length, flat = ks.length - sharp; fifths = Math.min(7, ks.length) * (sharp >= flat ? 1 : -1); if (!ks.length) fifths = 0;
    // Taktangabe: zwei Ziffern übereinander (oben und unten in der Zeile) – überspringen
    timeEnd = keyEnd; const dig = fc.filter(c => c && !barComp.has(c.id) && !used.has(c.id) && c.x0 > keyEnd - 0.2 * S && c.x0 < keyEnd + 3 * S && c.h >= 1.2 * S && c.h <= 4.4 * S && c.w >= 0.7 * S && c.w <= 2.2 * S && c.a >= 0.3 * c.w * c.h && c.y0 > LINE(0) - 0.8 * S && c.y1 < LINE(4) + 0.8 * S);
    if (dig.length && Math.min(...dig.map(c => c.y0)) < LINE(1) && Math.max(...dig.map(c => c.y1)) > LINE(3)) { const x0 = Math.min(...dig.map(c => c.x0)), grp = dig.filter(c => c.x0 < x0 + 1.5 * S); { const gx1 = Math.max(...grp.map(c => c.x1)); for (const c of dig) if (!grp.includes(c) && c.x0 < gx1 - 0.2 * S) grp.push(c); } if (Math.min(...grp.map(c => c.y0)) < LINE(1) && Math.max(...grp.map(c => c.y1)) > LINE(3)) { for (const c of grp) used.add(c.id); timeEnd = Math.max(...grp.map(c => c.x1)); } } }
  const noteStart = Math.max(keyEnd, timeEnd) + 0.2 * S;
  const ev = [];
  for (const hd of heads) { if (hd.cx < noteStart) continue;
    // Hals: langer senkrechter Strich dicht neben dem Kopf
    // nur Striche, die den Kopf an seinem linken oder rechten Rand berühren (sonst erwischt man den Hals des Nachbarn)
    let best = 0, sx = -1, top = 0, bot = 0; const ry0 = Math.round(hd.cy - 0.35 * S), ry1 = Math.round(hd.cy + 0.35 * S);
    for (const [ua, ub] of [[hd.x0 - 0.25 * S, hd.x0 + 0.35 * S], [hd.x1 - 0.35 * S, hd.x1 + 0.25 * S]]) for (let u = Math.max(0, Math.round(ua)); u <= Math.min(W - 1, Math.round(ub)); u++) { if (bars.some(b => u >= b.x - 1 && u <= b.x1 + 1)) continue;
      for (let v = ry0; v <= ry1; v++) { const q = v * W + u; if (R[q] && vr[q] > best) { best = vr[q]; sx = u; let t0 = v; while (t0 > 0 && R[(t0 - 1) * W + u]) t0--; top = t0; bot = t0 + vr[q] - 1; } } }
    const stem = best >= 2.3 * S; let dur = hd.hollow ? (stem ? 2 : 4) : 1, up = true, tip = 0, beams = 0;
    if (stem) { let v = Math.round(hd.cy);
      up = (top + bot) / 2 < hd.cy; tip = up ? top : bot; hd.sx = sx; hd.up = up; void v;
      if (!hd.hollow) { let cnt = 0; for (const off of [0.45, -0.45, 0.7, -0.7]) { const u = Math.round(sx + off * S); if (u < 0 || u >= W) continue; let runs = 0, inRun = 0, len = 0; const y0 = up ? tip - 2 : tip - 2.2 * S, y1 = up ? tip + 2.2 * S : tip + 2;
          for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++) { const b = R[y * W + u] && full[y * W + u] === hd.comp; if (b) { inRun = 1; len++; } else if (inRun) { if (len >= 0.18 * S && len <= 1.1 * S) runs++; inRun = 0; len = 0; } }
          if (inRun && len >= 0.18 * S && len <= 1.1 * S) runs++; cnt = Math.max(cnt, runs); }
        beams = Math.min(3, cnt); if (beams) dur = beams >= 2 ? 0.25 : 0.5; } }
    // Punkt rechts neben dem Kopf
    { const da = Math.round(hd.cx + 0.75 * S), db = Math.round(hd.cx + 1.9 * S), dy0 = Math.round(hd.cy - 0.75 * S), dy1 = Math.round(hd.cy + 0.75 * S);
      for (const c of fc) { if (!c || c.x0 <= da || c.x1 >= db || c.y0 <= dy0 || c.y1 >= dy1) continue; if (c.h >= 0.2 * S && c.h <= 0.6 * S && c.w >= 0.2 * S && c.w <= 0.6 * S && c.a >= 0.5 * c.w * c.h) { dur *= 1.5; used.add(c.id); break; } } }
    ev.push({ type: 'note', x: hd.cx, cx: hd.cx, cy: hd.cy, pos: hd.pos, dur, sx: hd.sx, up: hd.up, stem, tip: stem ? (up ? top : bot) : null, hollow: hd.hollow, comp: hd.comp, alt: null, x0: hd.x0 }); }
  // Fähnchen sehen manchmal wie ein Kopf aus: sitzt am anderen Ende ihres Halses ein echter Kopf, ist es ein Fähnchen
  for (let i = ev.length - 1; i >= 0; i--) { const a = ev[i]; if (a.type !== 'note' || !a.stem) continue; const far = a.up ? a.tip : a.tip; // Ende des Halses weg vom Kandidaten
    if (ev.some(b => b !== a && b.type === 'note' && Math.abs(b.cy - far) < 0.8 * S && Math.abs((b.up ? b.x0 + 0 : b.x0) - a.sx) < 1.6 * S && Math.abs(b.cx - a.sx) < 1.3 * S && b.stem && b.sx != null && Math.abs(b.sx - a.sx) <= 3)) ev.splice(i, 1); }
  // Versetzungszeichen links vom Kopf
  for (const n of ev) { if (n.type !== 'note') continue; let bestC = null, bestKind = null;
    for (const c of fc) { if (!c || !free(c.id) || used.has(c.id) || c.x1 > n.x0 + 0.15 * S || c.x1 < n.x0 - 1.7 * S || c.h < 1.6 * S || c.h > 3.8 * S) continue; const kind = accKind(c, full, R, W); if (!kind) continue;
      const mid = (c.y0 + c.y1) / 2, ok = kind === 'flat' ? (c.y1 - n.cy > 0.1 * S && c.y1 - n.cy < 1.0 * S) : Math.abs(mid - n.cy) < 0.45 * S; if (!ok) continue;
      if (!bestC || c.x1 > bestC.x1) { bestC = c; bestKind = kind; } }
    if (bestC) { n.alt = bestKind === 'sharp' ? 1 : bestKind === 'flat' ? -1 : 0; used.add(bestC.id); continue; }
    // Vorzeichen, das am Kopf klebt (Fotos sind unscharf): den Ausschnitt links vom Kopf für sich ansehen, ohne die Köpfe selbst
    const x0 = Math.max(0, Math.round(n.x0 - 1.8 * S)), x1 = Math.round(n.x0 + 0.1 * S), y0 = Math.max(0, Math.round(n.cy - 2.2 * S)), y1 = Math.min(H - 1, Math.round(n.cy + 1.9 * S)), cw = x1 - x0 + 1, ch = y1 - y0 + 1; if (cw < 4) continue;
    const crop = new Uint8Array(cw * ch); for (let v = 0; v < ch; v++) for (let u = 0; u < cw; u++) { const X = x0 + u, Y = y0 + v; if (!R[Y * W + X]) continue; if (heads.some(hd => { const dx = (X - hd.cx) / (0.62 * S), dy = (Y - hd.cy) / (0.5 * S); return dx * dx + dy * dy <= 1; })) continue; crop[v * cw + u] = 1; }
    const { L: cl, comps: cc } = label(crop, cw, ch); let bk = null, bx = -1;
    for (const c of cc) { if (!c || c.h < 1.6 * S || c.h > 3.8 * S || c.x0 === 0) continue; const kind = accKind(c, cl, crop, cw); if (!kind) continue; const mid = y0 + (c.y0 + c.y1) / 2, yb = y0 + c.y1;
      const ok = kind === 'flat' ? (yb - n.cy > 0.1 * S && yb - n.cy < 1.0 * S) : Math.abs(mid - n.cy) < 0.45 * S; if (ok && c.x1 > bx) { bx = c.x1; bk = kind; } }
    if (bk) n.alt = bk === 'sharp' ? 1 : bk === 'flat' ? -1 : 0; }
  // Pausen
  for (const c of fc) { if (!c || !free(c.id) || used.has(c.id) || c.x0 < noteStart || c.x1 > xR) continue; const r = restKind(c, full, R, W); if (r) ev.push({ type: 'rest', x: c.cx, dur: r }); }
  for (const b of bars) ev.push({ type: 'bar', x: b.x });
  ev.sort((a, b) => a.x - b.x);
  return { clef, fifths, ks, events: ev, xL, xR, bars: bars.length };
}
/** Form eines Versetzungszeichens: 'sharp', 'flat', 'natural' oder null. */
function accKind(c, full, R, W) {
  const hS = c.h / S, wS = c.w / S; if (hS < 1.6 || hS > 3.8 || wS < 0.35 || wS > 1.45) return null;
  const vr = []; for (let u = c.x0; u <= c.x1; u++) { let best = 0, run = 0, top = -1, bt = -1, rt = -1; for (let v = c.y0; v <= c.y1; v++) { if (full[v * W + u] === c.id) { if (!run) top = v; run++; if (run > best) { best = run; bt = top; rt = v; } } else run = 0; } vr.push({ u, best, top: bt, bot: rt }); }
  const strokes = []; for (const s of vr) { if (s.best < 0.55 * c.h) continue; const l = strokes[strokes.length - 1]; if (l && s.u - l.u1 <= 1) { l.u1 = s.u; if (s.best > l.best) Object.assign(l, { best: s.best, top: s.top, bot: s.bot }); } else strokes.push({ u0: s.u, u1: s.u, best: s.best, top: s.top, bot: s.bot }); }
  let sy = 0, ry = 0, rn = 0; const sr = strokes.length ? strokes[0].u1 + 1 : c.x0 + c.w / 2; for (let v = c.y0; v <= c.y1; v++) for (let u = c.x0; u <= c.x1; u++) if (full[v * W + u] === c.id) { sy += v; if (u > sr) { ry += v; rn++; } } const comy = (sy / c.a - c.y0) / c.h, fill = c.a / (c.w * c.h), rcomy = rn ? (ry / rn - c.y0) / c.h : 0;
  if (strokes.length === 1 && (comy > 0.55 || rcomy > 0.62) && strokes[0].u0 - c.x0 < 0.35 * c.w && hS <= 3.1) return 'flat'; // Bauch rechts unten
  if (strokes.length >= 2) { const a = strokes[0], b = strokes[strokes.length - 1], dTop = (b.top - a.top) / c.h, dBot = (b.bot - a.bot) / c.h;
    if (dTop > 0.18 && dBot > 0.18 && wS < 0.85) return 'natural'; if (wS >= 0.6 && fill > 0.25) return 'sharp'; return wS < 0.8 ? 'natural' : 'sharp'; }
  return null;
}
/** Pausen: ganze/halbe (Balken an der Linie), Viertel (Zickzack), Achtel. Gibt die Dauer zurück oder 0. */
function restKind(c, full, R, W) {
  const hS = c.h / S, wS = c.w / S, fill = c.a / (c.w * c.h);
  if (hS >= 0.35 && hS <= 0.7 && wS >= 0.9 && wS <= 1.7 && fill > 0.8) { if (Math.abs(c.y0 - LINE(1)) < 0.25 * S) return -1; if (Math.abs(c.y1 - LINE(2)) < 0.25 * S) return 2; return 0; } // -1: ganze Pause (ganzer Takt)
  if (hS >= 2.2 && hS <= 3.3 && wS >= 0.55 && wS <= 1.25 && c.y0 > LINE(0) - 0.6 * S && c.y1 < LINE(4) + 0.6 * S && fill > 0.25 && fill < 0.6) return 1;
  if (hS >= 1.3 && hS <= 2.3 && wS >= 0.65 && wS <= 1.3 && c.y0 > LINE(0) - 0.3 * S && c.y1 < LINE(4) + 0.3 * S && fill > 0.2 && fill < 0.55) { // Achtelpause: oben links ein Knubbel
    let tl = 0, br = 0; for (let v = c.y0; v <= c.y1; v++) for (let u = c.x0; u <= c.x1; u++) if (full[v * W + u] === c.id) { if (v < c.y0 + c.h * 0.4 && u < c.x0 + c.w * 0.5) tl++; if (v > c.y0 + c.h * 0.6 && u < c.x0 + c.w * 0.5) br++; } if (tl > 2 * br) return 0.5; }
  return 0;
}

// ---------- Schritt 5: aus den Zeilen Stimmen machen ----------
function stepOf(pos, clef) { return clef === 'bass' ? pos - 10 : pos + 2; }
function keyAlt(fifths) { const a = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < Math.abs(fifths); i++) a[(fifths > 0 ? SHARPS : FLATS)[i]] = fifths > 0 ? 1 : -1; return a; }
/** Ereignisse einer Zeile in Töne umrechnen: Akkorde zusammenfassen, Vorzeichen bis zum Taktstrich merken. */
function staffNotes(r, clef) {
  const ka = keyAlt(r.fifths), out = []; let mem = {}, barSum = 0; const barSums = [];
  for (let i = 0; i < r.events.length; i++) { const e = r.events[i];
    if (e.type === 'bar') { mem = {}; barSums.push(barSum); barSum = 0; out.push({ bar: true }); continue; }
    if (e.type === 'rest') { out.push({ rest: true, dur: e.dur }); if (e.dur > 0) barSum += e.dur; continue; }
    const step = stepOf(e.pos, clef), letter = ((step % 7) + 7) % 7; let alt; if (e.alt != null) { alt = e.alt; mem[step] = alt; } else alt = step in mem ? mem[step] : ka[letter];
    const prev = out[out.length - 1]; // Akkord: gleicher Hals oder (ohne Hals) gleiche Stelle
    const chord = prev && !prev.rest && !prev.bar && ((e.stem && prev.sx != null && Math.abs(prev.sx - e.sx) <= 0.35 * S && prev.comp === e.comp) || (!e.stem && !prev.stem && Math.abs(prev.x - e.x) < 0.5 * S));
    const n = { step, alt, clef, dur: e.dur, x: e.x, sx: e.sx, stem: e.stem, comp: e.comp, chord: !!chord };
    if (chord) n.dur = prev.dur; else barSum += e.dur; out.push(n); }
  barSums.push(barSum);
  return { notes: out, barSums };
}
/** Gesamtergebnis wie parseMusicXML: { title, voices: [...] } plus Angaben für den Test. */
export function recognize(img, opts = {}) {
  const t0 = Date.now(), P = prepare(img), staves = findStaves(P);
  if (!staves.length) throw new Error('Ich finde auf dem Bild keine Notenzeilen. Fotografiere das Blatt gerade von oben, hell und scharf.');
  const res = staves.map((st, k) => readStaff(band(P, staves, k), P.t, opts));
  // Schlüssel: unklare Zeilen bekommen den Schlüssel der Nachbarzeile im gleichen Muster
  res.forEach((r, i) => { if (!r.clef) { const o = res[i - 2] || res[i + 2] || res[i - 1] || res[i + 1]; r.clef = (o && o.clef) || 'treble'; r.guessClef = true; } });
  // Generalvorzeichen: über alle Zeilen abstimmen (eine Zeile kann sich verzählen)
  const votes = {}; for (const r of res) votes[r.fifths] = (votes[r.fifths] || 0) + 1; const fifths = +Object.keys(votes).sort((a, b) => votes[b] - votes[a] || Math.abs(b) - Math.abs(a))[0]; // Gleichstand: übersehen ist wahrscheinlicher als erfunden
  for (const r of res) r.fifths = fifths; // Tonartwechsel mitten im Stück sind bei Übestücken selten
  // Klaviersystem: Violin/Bass im Wechsel → zwei Stimmen (rechte und linke Hand)
  // (auch wenn das Foto mitten im System endet oder ein Schlüssel einmal nicht erkannt wurde)
  const all = res.map((_, i) => i), sure = all.filter(i => !res[i].guessClef), fit = sure.filter(i => res[i].clef === (i % 2 ? 'bass' : 'treble')).length;
  const grand = res.length >= 2 && sure.some(i => res[i].clef === 'bass') && sure.some(i => res[i].clef === 'treble') && fit >= Math.max(2, 0.75 * sure.length);
  // Sonst nie Violin- und Bassschlüssel-Zeilen in eine Stimme mischen: Die tiefen Noten säßen sonst mit vielen Hilfslinien unter dem Violinsystem.
  const mixed = !grand && res.some(r => r.clef === 'bass') && res.some(r => r.clef === 'treble');
  const groups = grand ? [{ label: 'Obere Zeile · rechte Hand', idx: all.filter(i => i % 2 === 0) }, { label: 'Untere Zeile · linke Hand', idx: all.filter(i => i % 2 === 1) }]
    : mixed ? [{ label: 'Zeilen im Violinschlüssel', idx: all.filter(i => res[i].clef === 'treble') }, { label: 'Zeilen im Bassschlüssel', idx: all.filter(i => res[i].clef === 'bass') }] : [{ label: 'Melodie', idx: all }];
  const voices = [], allSums = grand ? res.flatMap(r => staffNotes(r, r.clef).barSums.filter(x => x > EPS)) : []; // Klaviersystem: beide Hände haben dieselbe Taktart
  for (const gr of groups) { const clefs = gr.idx.map(i => res[i].clef), clef = clefs.filter(c => c === 'bass').length > clefs.length / 2 ? 'bass' : 'treble', seq = [], sums = [];
    for (const i of gr.idx) { const sn = staffNotes(res[i], res[i].clef); seq.push(...sn.notes); sums.push(...sn.barSums.filter(s => s > EPS)); }
    // Taktart: die häufigste Taktlänge
    const cnt = {}; for (const s of (grand ? allSums : sums)) { const k = Math.round(s * 4) / 4; cnt[k] = (cnt[k] || 0) + 1; } const near = n => Object.keys(cnt).reduce((a, k) => a + (Math.abs(+k - n) <= 0.25 ? cnt[k] : 0), 0); // Fotos verzählen sich bei Notenwerten: um die üblichen Taktarten herum zählen
    let num = 4; for (const n of [3, 2, 6]) if (near(n) > near(num)) num = n; if (near(5) >= 1.5 * Math.max(1, near(num))) num = 5;
    const events = []; let on = 0, lastOn = 0;
    for (const n of seq) { if (n.bar) continue; if (n.rest) { on += n.dur < 0 ? num : n.dur; continue; } if (n.chord) { events.push(ev(n, lastOn)); continue; } lastOn = on; events.push(ev(n, on)); on += n.dur; }
    const first = sums.length ? sums[0] : 0, pickup = first > EPS && first < num - EPS && sums.length > 1 ? first : 0;
    if (events.length) voices.push({ label: gr.label, clef, num, den: 4, bpm: 80, pickup, count: new Set(events.map(e => e.on)).size, chords: hasChords(events), events, fifths }); }
  if (!voices.length) throw new Error('Ich habe Notenzeilen gefunden, aber keine Noten darin erkannt. Ist das Foto scharf und hell genug?');
  return { title: '', voices, info: { ms: Date.now() - t0, staves: res.length, angle: P.angle, scale: P.scale, fifths, clefs: res.map(r => r.clef), grand, perStaff: res.map(r => ({ clef: r.clef, fifths: r.fifths, n: r.events.filter(e => e.type === 'note').length, bars: r.bars })) } };
}
function ev(n, on) { const st = n.step, letter = ((st % 7) + 7) % 7, oct = Math.floor(st / 7) + 4; return { on, dur: n.dur, step: st, alt: n.alt, midi: 12 * (oct + 1) + SEMI[letter] + n.alt, clef: n.clef, tieStop: false, tieStart: false }; }
function hasChords(events) { const seen = new Set(); for (const e of events) { if (seen.has(e.on)) return true; seen.add(e.on); } return false; }

/** Bild um 90° drehen (dir = 1: im Uhrzeigersinn). */
function turn(img, dir) { const { w, h, g } = img, o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const nx = dir > 0 ? h - 1 - y : y, ny = dir > 0 ? x : w - 1 - x; o[ny * h + nx] = g[y * w + x]; } return { w: h, h: w, g: o }; }
/** Wie recognize, probiert aber auch hochkant/quer fotografierte Blätter (wenn gerade keine Notenzeilen zu finden sind). */
export function recognizePhoto(img) {
  let first; try { return recognize(img); } catch (e) { first = e; }
  for (const d of [1, -1]) { try { const r = recognize(turn(img, d)); r.info.turned = d; return r; } catch (e) { /* weiter */ } }
  throw first;
}
