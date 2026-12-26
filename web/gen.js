// Prozedurales Wesen. Gleicher Generator wie in der iPhone-App: derselbe Samen ergibt dasselbe Wesen.
// Alles in normierten Koordinaten (-1…1), am Ende auf ein N×N-Pixelraster gerastert.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const jsRound = x => Math.floor(x + 0.5);

/** mulberry32, bitgleich zur Swift-Version */
export class Mulberry32 {
  constructor(seed) { this.a = Number(BigInt.asUintN(32, BigInt(seed) * 9973n + 17n)); }
  next() {
    this.a = (this.a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a) >>> 0;
    t = ((t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(lo, hi) { return lo + (hi - lo) * this.next(); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
}

// ---------------------------------------------------------------- Erbgut

export function genome(seed) {
  const r = new Mulberry32(seed);
  const G = { seed };
  G.hue = r.next() * 360;
  G.hue2 = (G.hue + r.pick([45, -45, 150, 180, 200, -160]) + 360) % 360;
  G.sym = r.next() < 0.25;
  G.posture = r.pick(["stehend", "stehend", "liegend", "liegend", "hockend"]);
  G.facing = r.next() < 0.5 ? 1 : -1;
  if (G.posture === "stehend") G.baseAng = -Math.PI / 2 + r.range(-0.3, 0.3);
  else if (G.posture === "liegend") G.baseAng = (G.facing > 0 ? 0 : Math.PI) + r.range(-0.25, 0.15) * G.facing;
  else G.baseAng = (G.facing > 0 ? -Math.PI / 4 : -3 * Math.PI / 4) + r.range(-0.2, 0.2);
  const nS = r.pick([1, 2, 2, 3, 3, 4, 5]);
  G.profile = r.pick(["kopflastig", "bauchig", "verjuengt", "gleich"]);
  G.spine = [];
  for (let i = 0; i < nS; i++) {
    const bend = r.range(-0.7, 0.7), rr = r.range(0.82, 1.2), sx = r.range(0.82, 1.22), gap = r.range(0.5, 0.75);
    G.spine.push({ bend, r: rr, sx, gap });
  }
  G.harm = [2, 3, 4, 5, 7].map(k => { const a = r.range(0, k < 4 ? 0.14 : 0.06), p = r.range(0, 6.283); return { k, a, p }; });
  const wa = r.range(0.4, 1.3), f1 = r.range(4, 9), f2 = r.range(4, 9), p1 = r.next() * 6.28, p2 = r.next() * 6.28;
  G.warp = { a: wa, f1, f2, p1, p2 };
  G.apps = [];
  const nA = r.pick([2, 3, 3, 4, 4, 5, 6]);
  for (let i = 0; i < nA; i++) {
    const kind = r.pick(["tentakel", "tentakel", "bein", "bein", "fuehler", "flosse"]);
    const ball = kind === "fuehler" ? nS - 1 : Math.floor(r.next() * nS);
    let th;
    if (kind === "fuehler") th = r.range(-2.6, -0.5);
    else if (kind === "bein") th = Math.PI / 2 + r.range(-0.55, 0.55);
    else if (kind === "flosse") th = r.next() < 0.5 ? r.range(-0.6, 0.5) : Math.PI + r.range(-0.5, 0.6);
    else th = r.range(0.2, 2.9);
    const len = r.range(0.3, 0.6), thick = r.range(0.05, 0.095), curl = r.range(-1, 1);
    const phase = r.range(0, 6.28), sprout = r.range(0.28, 0.72);
    const ap = { kind, ball, th, len, thick, curl, phase, sprout };
    G.apps.push(ap);
    if (G.sym && Math.abs(Math.cos(th)) > 0.25) G.apps.push({ ...ap, th: Math.PI - th, curl: -curl });
  }
  G.eyes = [];
  const nE = r.pick([1, 2, 2, 3, 3, 4, 5]);
  for (let tries = 0; G.eyes.length < nE && tries < 60; tries++) {
    const u = r.range(-0.6, 0.6), v = r.range(-0.62, 0.15);
    const s = r.range(0.14, 0.3) * (G.eyes.length === 0 ? 1.2 : 1);
    const stalk = r.next() < 0.22, at = r.range(0.08, 0.6);
    const e = { u, v, s, stalk, at };
    if (G.eyes.length === 0) { e.at = 0.08; if (G.sym) e.u = 0; }
    if (G.eyes.every(o => Math.hypot(o.u - e.u, o.v - e.v) > o.s + e.s + 0.06)) G.eyes.push(e);
  }
  G.sat = r.range(20, 46);
  G.light = r.range(50, 66);
  G.eyeStyle = r.pick(["glanz", "glanz", "iris", "facette", "ring"]);
  G.mouth = r.pick(["spalt", "poren", "keiner", "mandibeln", "strich", "spalt"]);
  G.mouthW = r.range(0.12, 0.26);
  G.mouthU = G.sym ? 0 : r.range(-0.2, 0.2);
  G.top = r.pick(["keiner", "keiner", "kamm", "knospen"]);
  G.topSize = r.range(0.8, 1.25);
  G.pattern = r.pick(["keins", "flecken", "adern", "adern", "bauch", "leuchtpunkte"]);
  G.pat = r.next() * 1000;
  G.glowSpots = [];
  for (let i = 0; i < 7; i++) { const a = r.range(-0.7, 0.7), b = r.range(-0.6, 0.6); G.glowSpots.push([a, b]); }
  return G;
}

// ---------------------------------------------------------------- Pflege → Ausprägung

export const Traits = {
  /** Jeder Wert zählt absolut, dazu der Abstand zum Mittelwert, verstärkt je besser alles gepflegt ist.
   *  Schweben nur, wenn Geist anteilig klar vorn liegt. */
  from(a, b, c) {
    const mean = (a + b + c) / 3, gain = 0.6 + 1.4 * mean, sum = a + b + c;
    const e = v => clamp(0.65 * v + (v - mean) * gain, 0, 1);
    const share = sum > 0 ? c / sum : 0;
    return { s: e(a), t: e(b), m: e(c), f: clamp((share - 0.4) * 2.2, 0, 1) * smoothstep(0.2, 0.6, c) };
  },
};

// ---------------------------------------------------------------- Farben

export function hsl(h0, s0, l0) {
  const h = ((h0 % 360) + 360) % 360, s = clamp(s0, 0, 100) / 100, l = clamp(l0, 0, 100) / 100;
  const a = s * Math.min(l, 1 - l);
  const f = n => { const k = (n + h / 30) % 12; return clamp(jsRound((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255), 0, 255); };
  return [f(0), f(8), f(4)];
}
const ramp = (h, s, l) => ({ hi: hsl(h - 10, s - 4, l + 13), base: hsl(h, s, l), sh: hsl(h + 18, s + 6, l - 16), deep: hsl(h + 24, s - 2, l - 30), line: hsl(h + 26, s - 12, 12) });

export function palette(G, vigor = 1) {
  const v = clamp(vigor, 0, 1);
  const sat = G.sat * (0.45 + 0.55 * v), light = lerp(62, G.light, 0.5 + 0.5 * v);
  return {
    a: ramp(G.hue, sat, light), b: ramp(G.hue2, sat + 10 * v, Math.min(78, light + 6)), bone: ramp(48, 22, 80),
    glow: ramp(G.hue2, 80 * (0.4 + 0.6 * v), 66),
    eyeW: hsl(G.hue2, 30, 88), pupil: [20, 18, 26], iris: hsl(G.hue2, 62, 48), shine: [250, 252, 246],
    mouth: hsl(G.hue + 26, 30, 16), glowHue: G.hue2,
  };
}

// ---------------------------------------------------------------- Formen

function sdEll(x, y, cx, cy, rx, ry) { const u = (x - cx) / rx, v = (y - cy) / ry; return (Math.sqrt(u * u + v * v) - 1) * Math.min(rx, ry); }
function sdSeg(x, y, ax, ay, bx, by, r0, r1) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
  return Math.hypot(ax + dx * t - x, ay + dy * t - y) - (r0 + (r1 - r0) * t);
}
function sdChain(x, y, pts, r0, r1) {
  let d = 1e9; const n = pts.length - 1;
  for (let i = 0; i < n; i++) d = Math.min(d, sdSeg(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n));
  return d;
}
function sdLimb(x, y, pts, r0, r1, bulge) {
  let d = 1e9; const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const ra = r0 + (r1 - r0) * i / n, rb = r0 + (r1 - r0) * (i + 1) / n, rm = (ra + rb) / 2 * (1 + bulge);
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d = Math.min(d, sdSeg(x, y, pts[i][0], pts[i][1], mx, my, ra, rm), sdSeg(x, y, mx, my, pts[i + 1][0], pts[i + 1][1], rm, rb));
  }
  return d;
}
function smin(a, b, k) { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); }
function profileMul(p, i, n) {
  if (n === 1) return 1;
  const f = i / (n - 1);
  return p === "kopflastig" ? 0.75 + 0.5 * f : p === "verjuengt" ? 1.2 - 0.5 * f : p === "bauchig" ? 0.8 + 0.45 * Math.sin(Math.PI * f) : 1;
}
function bounds(pts, pad) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}
const part = (z, order, ramp, box, sdf, extra = {}) => ({ z, order, ramp, x0: box[0], y0: box[1], x1: box[2], y1: box[3], sdf, ...extra });
const inside = (p, x, y) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1 && p.sdf(x, y) < 0;

// ---------------------------------------------------------------- Bauplan zu einem Alter

function build(G, g, T, time) {
  const k = smoothstep(0.45, 1, g);
  const s = T.s * k, t = T.t * k, m = T.m * k, float = T.f * k;
  const morph = smoothstep(0.04, 0.5, g);
  const n = G.spine.length;
  let ang = G.baseAng, x = 0, y = 0, prevR = 0;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const S = G.spine[i], head = i === n - 1 && n > 1;
    let R = 0.34 * profileMul(G.profile, i, n) * S.r * (1 + 0.15 * s);
    if (head) R *= 1 + 0.28 * m;
    if (i > 0) { ang += S.bend * 0.55; const step = (prevR + R) * S.gap * (1 + 0.22 * t); x += Math.cos(ang) * step; y += Math.sin(ang) * step; }
    raw.push({ x, y, rx: R * S.sx, ry: R / S.sx, i });
    prevR = R;
  }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const b of raw) { x0 = Math.min(x0, b.x - b.rx); x1 = Math.max(x1, b.x + b.rx); y0 = Math.min(y0, b.y - b.ry); y1 = Math.max(y1, b.y + b.ry); }
  const sc = Math.min(1, 1.45 / Math.max(x1 - x0, y1 - y0));
  const lift = G.posture === "liegend" ? 0.22 : G.posture === "hockend" ? 0.1 : -0.02;
  const oy = lerp(0.12, lift - 0.25 * float + Math.sin(time * 0.8) * 0.03 * float, morph);
  const balls = raw.map(b => ({ i: b.i, x: lerp(0, (b.x - (x0 + x1) / 2) * sc, morph), y: oy + lerp(0, (b.y - (y0 + y1) / 2) * sc, morph),
    rx: lerp(0.5, b.rx * sc, morph), ry: lerp(0.5, b.ry * sc, morph) }));
  const W = G.warp, wa = W.a * 0.045 * morph * (1 + 0.15 * Math.sin(time * 0.7));
  const st1 = W.p1 + time * 0.5, st2 = W.p2 + time * 0.4;
  const sdBall = (px, py, b) => {
    const dx = (px - b.x) / b.rx, dy = (py - b.y) / b.ry, th = Math.atan2(dy, dx);
    let c = 1;
    for (const h of G.harm) c += h.a * morph * Math.sin(h.k * th + h.p + b.i * 1.7);
    return (Math.hypot(dx, dy) - c) * Math.min(b.rx, b.ry);
  };
  const body = (px, py) => {
    const wx = px + wa * Math.sin(py * W.f1 + st1), wy = py + wa * Math.sin(px * W.f2 + st2);
    let d = 1e9;
    for (const b of balls) d = smin(d, sdBall(wx, wy, b), 0.17);
    return d;
  };
  let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
  for (const b of balls) { bx0 = Math.min(bx0, b.x - b.rx); bx1 = Math.max(bx1, b.x + b.rx); by0 = Math.min(by0, b.y - b.ry); by1 = Math.max(by1, b.y + b.ry); }
  const maxR = balls.reduce((a, b) => Math.max(a, b.rx, b.ry), 0), pad = maxR * 0.5 + 0.12;
  const parts = [part(5, 0, "a", [bx0 - pad, by0 - pad, bx1 + pad, by1 + pad], body, { core: true })];
  const hb = balls[n - 1];
  const big = balls.reduce((a, b) => (a.rx * a.ry > b.rx * b.ry ? a : b), balls[0]);
  const face = n === 1 ? { x: hb.x, y: hb.y - hb.ry * 0.25, r: Math.min(hb.rx, hb.ry) * 0.85 } : { x: hb.x, y: hb.y, r: Math.min(hb.rx, hb.ry) };

  for (const A of G.apps) {
    const gr = smoothstep(A.sprout, A.sprout + 0.35, g);
    if (gr < 0.03) continue;
    const B = balls[Math.min(A.ball, n - 1)], kind = A.kind;
    let th = A.th;
    if (float > 0 && (kind === "tentakel" || kind === "bein")) th = lerp(th, Math.PI / 2, 0.5 * float);
    const c = Math.cos(th), sn = Math.sin(th);
    const ax = B.x + c * B.rx * 0.82, ay = B.y + sn * B.ry * 0.82;
    let len = A.len * gr * (1 + 0.75 * t), th0 = A.thick * (1 + 0.5 * s) * lerp(0.6, 1, gr);
    if (kind === "bein") len *= 1 - 0.85 * float;
    if (kind === "tentakel") len *= 1 + 0.35 * float;
    if (kind === "flosse") len *= 0.5;
    if (kind === "fuehler") { len *= 1 + 0.8 * m; th0 *= 1 + 0.3 * m; }
    const N2 = 5, pts = [[ax, ay]];
    let a2 = th;
    for (let i = 1; i <= N2; i++) {
      if (kind === "bein") a2 = lerp(a2, Math.PI / 2, 0.35);
      a2 += A.curl * 0.32 * (kind === "fuehler" ? 0.5 : 1);
      if (kind === "tentakel") a2 += Math.sin(time * 1.3 + A.phase + i * 0.9) * (0.16 + 0.1 * float);
      if (kind === "fuehler") a2 += Math.sin(time * 0.9 + A.phase + i) * 0.05;
      const p = pts[pts.length - 1];
      pts.push([p[0] + Math.cos(a2) * len / N2, p[1] + Math.sin(a2) * len / N2]);
    }
    const end = pts[N2], bulge = 0.45 * s, z = sn < -0.2 ? 3 : (sn > 0.55 ? 4 : 9), thk = th0;
    let sdf;
    if (kind === "tentakel") sdf = (px, py) => sdLimb(px, py, pts, thk, thk * 0.25, bulge);
    else if (kind === "bein") sdf = (px, py) => Math.min(sdLimb(px, py, pts, thk, thk * 0.8, bulge), sdEll(px, py, end[0], end[1] + 0.02, thk * 1.3, thk * 0.8));
    else if (kind === "fuehler") sdf = (px, py) => Math.min(sdChain(px, py, pts, thk * 0.45, thk * 0.3), sdEll(px, py, end[0], end[1], thk * (1.1 + 0.8 * m), thk * (1.1 + 0.8 * m)));
    else sdf = (px, py) => sdChain(px, py, pts, thk * 1.9, thk * 0.2);
    parts.push(part(z, parts.length, kind === "flosse" ? "b" : "a", bounds(pts, thk * 2.6 + 0.04), sdf, { limb: true }));
  }

  const hg = smoothstep(0.48, 0.85, g) * G.topSize * (1 + 0.7 * m), topY = face.y - face.r * 0.85, f = face;
  if (G.top === "kamm" && hg > 0.02) {
    const spikes = [[-0.18, 0.16], [-0.04, 0.27], [0.1, 0.21], [0.22, 0.12]];
    parts.push(part(3, parts.length, "b", [f.x - f.r - 0.2, topY - 0.5 * hg - 0.1, f.x + f.r + 0.2, topY + 0.2], (px, py) => {
      let d = 1e9;
      for (const [o, h] of spikes) d = Math.min(d, sdSeg(px, py, f.x + o * f.r * 2, topY + 0.08, f.x + o * f.r * 2.4, topY - h * hg, 0.06, 0.01));
      return d;
    }));
  }
  if (G.top === "knospen" && hg > 0.02) {
    const buds = [[-0.2, 0.1, 0.07], [0.05, 0.17, 0.09], [0.24, 0.08, 0.06]];
    parts.push(part(3, parts.length, "b", [f.x - f.r - 0.3, topY - 0.4 * hg - 0.2, f.x + f.r + 0.3, topY + 0.2], (px, py) => {
      let d = 1e9;
      for (const [o, h, rr] of buds) d = Math.min(d, sdEll(px, py, f.x + o * f.r * 2, topY - h * hg, rr * hg, rr * hg));
      return d;
    }));
  }
  const eyes = [];
  for (const E of G.eyes) {
    const eg = smoothstep(E.at, E.at + 0.2, g);
    if (eg <= 0) continue;
    const er = E.s * face.r * (1 + 0.6 * m) * lerp(0.4, 1, eg);
    let ex = face.x + E.u * face.r, ey = face.y + E.v * face.r;
    if (E.stalk && g > 0.4) {
      const sg = smoothstep(0.4, 0.75, g) * (1 + 0.6 * m), bx = ex, by = ey;
      ex += E.u * 0.12 * sg; ey -= 0.3 * sg;
      const tx = ex, ty = ey;
      parts.push(part(11, parts.length, "a", [Math.min(bx, tx) - er * 1.3 - 0.06, Math.min(by, ty) - er * 1.3 - 0.06, Math.max(bx, tx) + er * 1.3 + 0.06, Math.max(by, ty) + er * 1.3 + 0.06],
        (px, py) => Math.min(sdSeg(px, py, bx, by, tx, ty, 0.045, 0.035), sdEll(px, py, tx, ty, er * 1.25, er * 1.2))));
    }
    eyes.push({ x: ex, y: ey, r: er });
  }
  const mg = smoothstep(0.25, 0.42, g);
  const mx = face.x + G.mouthU * face.r, my = face.y + face.r * 0.5, mw = G.mouthW * face.r * 2 * mg;
  if (G.mouth === "mandibeln" && mg > 0.05) {
    parts.push(part(15, parts.length, "bone", [mx - mw - 0.08, my - 0.1, mx + mw + 0.08, my + 0.25], (px, py) => Math.min(
      sdSeg(px, py, mx - mw * 0.35, my - 0.02, mx - mw * 0.1, my + 0.14 * mg, 0.04, 0.01),
      sdSeg(px, py, mx + mw * 0.35, my - 0.02, mx + mw * 0.1, my + 0.14 * mg, 0.04, 0.01))));
  }
  return { parts, eyes, face, belly: big, box: { x: (bx0 + bx1) / 2, y: (by0 + by1) / 2, rx: (bx1 - bx0) / 2, ry: (by1 - by0) / 2 },
    mouth: { x: mx, y: my, w: mw, g: mg }, m, s, float };
}

// ---------------------------------------------------------------- Pixel rendern

export const frameSpan = g => lerp(1.5, 2.5, smoothstep(0, 0.5, g));

/** Rendert das Wesen auf ein n×n-Raster. Rückgabe: { n, rgba (Uint8ClampedArray), top, bottom, float } */
export function renderCreature(G, g, T, time, blink, vigor = 1, nIn) {
  const N = Math.max(6, nIn || jsRound(8 + 72 * Math.pow(g, 1.05)));
  const C = build(G, g, T, time), pal = palette(G, vigor);
  const span = frameSpan(g), px = span / N, h0 = span / 2;
  const parts = C.parts.slice().sort((a, b) => a.z - b.z || a.order - b.order);
  const top = new Int16Array(N * N).fill(-1);
  const col = new Array(N * N);
  const L = 0.075, S = 0.095 * (1 + 0.5 * C.s), det = g > 0.66, pg = smoothstep(0.5, 0.8, g);
  for (let j = 0; j < N; j++) {
    const y = -h0 + (j + 0.5) * px;
    for (let i = 0; i < N; i++) {
      const x = -h0 + (i + 0.5) * px, idx = j * N + i;
      let hit = -1;
      for (let pi = parts.length - 1; pi >= 0; pi--) if (inside(parts[pi], x, y)) { hit = pi; break; }
      if (hit < 0) continue;
      const p = parts[hit];
      let rk = p.ramp, tone = 0;
      if (p.core) {
        const B = C.belly;
        if (G.pattern === "bauch" && pg > 0 && sdEll(x, y, B.x, B.y + B.ry * 0.25, B.rx * 0.6 * pg, B.ry * 0.55 * pg) < 0) rk = "b";
        if (G.pattern === "flecken" && pg > 0) {
          const cs = 0.22, cx = Math.floor(x / cs), cyy = Math.floor(y / cs);
          const h = Math.sin(cx * 127.1 + cyy * 311.7 + G.pat) * 43758.5453, f = h - Math.floor(h);
          if (f > 0.5) {
            const ox = (cx + 0.25 + 0.5 * f) * cs, oy = (cyy + 0.25 + 0.5 * ((((h * 7) % 1) + 1) % 1)) * cs;
            if (Math.hypot((x - ox) * 1.3, y - oy) < 0.06 * pg * (0.7 + f)) rk = "b";
          }
        }
        const veins = (G.pattern === "adern" ? 0.09 * pg : 0) + 0.07 * Math.max(0, C.s - 0.25);
        if (veins > 0 && Math.abs(Math.sin(x * 6.5 + Math.sin(y * 4.3 + G.pat) * 1.8 + y * 2.2)) < veins) tone = 1;
        if (G.pattern === "leuchtpunkte" && pg > 0) {
          const cs = 0.2, cx = Math.floor((x + 5) / cs), cyy = Math.floor((y + 5) / cs);
          const h = Math.sin(cx * 91.3 + cyy * 47.9 + G.pat) * 9999.1, f = h - Math.floor(h);
          if (f > 0.72 && Math.hypot(x + 5 - (cx + 0.5) * cs, y + 5 - (cyy + 0.5) * cs) < 0.035 * pg) rk = "glow";
        }
        if (C.m > 0.15) {
          const gr = 0.05 * smoothstep(0.15, 0.6, C.m);
          for (const [gx, gy] of G.glowSpots) if (Math.hypot(x - (C.box.x + gx * C.box.rx), y - (C.box.y + gy * C.box.ry)) < gr) { rk = "glow"; break; }
        }
      }
      if (p.limb && C.s > 0.2 && Math.abs(Math.sin(x * 11 + Math.sin(y * 9 + G.pat) * 2.2 + y * 4)) < 0.16 * C.s) tone = 1;
      const r = pal[rk];
      const lit = p.sdf(x - L, y - L * 1.25) >= 0, dark = p.sdf(x + S, y + S * 1.25) >= 0;
      let c = tone === 1 ? r.sh : (lit ? r.hi : (dark ? r.sh : r.base));
      if (rk === "glow") c = lit ? r.hi : hsl(pal.glowHue, 80, 56 + 16 * (0.5 + 0.5 * Math.sin(time * 2.4 + x * 3)));
      col[idx] = c;
      top[idx] = hit;
    }
  }
  for (let j = 0; j < N; j++) {
    const y = -h0 + (j + 0.5) * px;
    for (let i = 0; i < N; i++) {
      const idx = j * N + i;
      if (top[idx] < 0) continue;
      const x = -h0 + (i + 0.5) * px;
      for (const e of C.eyes) {
        const rpx = e.r / px, dx = (x - e.x) / e.r, dy = (y - e.y) / (e.r * 1.08), d = dx * dx + dy * dy;
        if (d >= 1) continue;
        if (blink) { if (Math.abs(y - e.y) < px * 0.75) col[idx] = pal.pupil; continue; }
        if (rpx < 1.8) { col[idx] = pal.pupil; continue; }
        let c = pal.pupil;
        if (G.eyeStyle === "iris") c = (Math.abs(dy) < 0.2 && Math.abs(dx) < 0.55) ? pal.pupil : (d < 0.72 ? pal.iris : pal.eyeW);
        else if (G.eyeStyle === "ring") c = d < 0.3 ? pal.pupil : (d < 0.6 ? pal.eyeW : pal.iris);
        else if (G.eyeStyle === "facette") c = ((i + j) % 2 === 0 && d < 0.75) ? pal.iris : pal.pupil;
        if (rpx >= 2.6 && d > 0.78) c = pal.pupil;
        if (det && rpx >= 2.2 && Math.hypot(x - (e.x - e.r * 0.32), y - (e.y - e.r * 0.34)) < Math.max(px * 0.7, e.r * 0.2)) c = pal.shine;
        col[idx] = c;
      }
      const M = C.mouth;
      if (M.g > 0.05 && M.w > 0) {
        const th = Math.max(px * 0.55, 0.02), u = (x - M.x) / M.w;
        if (G.mouth === "spalt" && Math.abs(x - M.x) < th && Math.abs(y - M.y) < M.w * 0.45) col[idx] = pal.mouth;
        if (G.mouth === "strich" && Math.abs(y - M.y - u * u * M.w * 0.06) < th && Math.abs(u) < 0.55) col[idx] = pal.mouth;
        if (G.mouth === "poren") for (const o of [-0.5, 0, 0.5]) if (Math.hypot(x - (M.x + o * M.w * 0.7), y - (M.y + Math.abs(o) * 0.04)) < Math.max(px * 0.6, 0.028)) col[idx] = pal.mouth;
      }
    }
  }
  const out = new Uint8ClampedArray(N * N * 4);
  let bottom = 0, topRow = N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const idx = j * N + i, me = top[idx];
    if (me < 0) continue;
    const mp = parts[me];
    let edge = false, inner = false;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= N || jj >= N || top[jj * N + ii] < 0) { edge = true; break; }
      const o = top[jj * N + ii];
      if (o !== me && parts[o].z < mp.z && !(mp.core && parts[o].core && N < 20)) inner = true;
    }
    const rr = pal[mp.ramp];
    let c = col[idx];
    if (edge) c = N < 18 ? rr.sh : (N < 26 ? rr.deep : rr.line); else if (inner && N >= 16) c = rr.deep;
    out[idx * 4] = c[0]; out[idx * 4 + 1] = c[1]; out[idx * 4 + 2] = c[2]; out[idx * 4 + 3] = 255;
    bottom = Math.max(bottom, j); topRow = Math.min(topRow, j);
  }
  return { n: N, rgba: out, top: topRow, bottom, float: C.float };
}
