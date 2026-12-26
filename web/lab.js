// Labor hinter dem Glaskasten: jeder Pixel schickt einen Sichtstrahl in einen 3D-Raum (Wände, Boden, Decke, Geräte).
// Dadurch stimmt die Perspektive überall. Dunst nach Entfernung und Dithering machen es schemenhaft und pixelig.
// Davor ein Glaskasten, dessen Hinterkanten zum selben Fluchtpunkt laufen. Wie in der iPhone-App.

/** Pixelbild mit einfachem Zeichnen; `opaque`: Hintergrund, sonst durchsichtige Ebene */
export class PixelCanvas {
  constructor(w, h, opaque) { this.w = w; this.h = h; this.opaque = opaque; this.d = new Uint8ClampedArray(w * h * 4); }
  set(xf, y0, c, a = 1) {
    const x = Math.round(xf), y = Math.round(y0);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d;
    if (this.opaque) {
      d[i] = d[i] * (1 - a) + c[0] * a; d[i + 1] = d[i + 1] * (1 - a) + c[1] * a; d[i + 2] = d[i + 2] * (1 - a) + c[2] * a; d[i + 3] = 255;
    } else {
      const A = d[i + 3] / 255, na = a + A * (1 - a);
      for (let k = 0; k < 3; k++) d[i + k] = na > 0 ? (c[k] * a + d[i + k] * A * (1 - a)) / na : 0;
      d[i + 3] = na * 255;
    }
  }
  rect(x0, y0, x1, y1, c, a = 1) {
    for (let y = Math.round(y0); y < Math.round(y1); y++) for (let x = Math.round(x0); x < Math.round(x1); x++) this.set(x, y, c, a);
  }
  line(x0, y0, x1, y1, c, a = 1) {
    const n = Math.floor(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; this.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, c, a); }
  }
  quad(q, c, a = 1) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of q) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, Math.ceil(x1)); x++) {
        let neg = false, pos = false;
        for (let k = 0; k < 4; k++) {
          const A = q[k], B = q[(k + 1) % 4], cr = (B[0] - A[0]) * (y + 0.5 - A[1]) - (B[1] - A[1]) * (x + 0.5 - A[0]);
          if (cr < 0) neg = true; else if (cr > 0) pos = true;
        }
        if (!(neg && pos)) this.set(x, y, c, a);
      }
  }
  toCanvas() {
    const cv = document.createElement("canvas");
    cv.width = this.w; cv.height = this.h;
    cv.getContext("2d").putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    return cv;
  }
}

export function labGeo(w, h) {
  const cx = w * 0.5, hy = h * 0.42, s = 0.8, yF = h - 3;
  const g = { cx, hy, cb0: cx - cx * s, cb1: cx + (w - cx) * s, ct: hy - hy * s, yF, yB: hy + (yF - hy) * s };
  g.feetY = Math.round(g.yB + (g.yF - g.yB) * 0.5);
  return g;
}

const SLATE = [62, 70, 77], ORANGE = [240, 78, 35], GREY = [154, 154, 150], WHITE = [255, 255, 255];
const ROOM = { x0: -4.2, x1: 4.2, floor: 1.5, ceil: -2.1, back: 24 };
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

function objects() {
  const O = [];
  const box = (x0, x1, y0, y1, z0, z1, col, glow = false) => O.push({ t: "box", x0, x1, y0, y1, z0, z1, col, glow });
  const cyl = (x, z, r, y0, y1, col, lamp = false) => O.push({ t: "cyl", x, z, r, y0, y1, col, lamp });
  const sph = (x, y, z, r, col) => O.push({ t: "sph", x, y, z, r, col });
  const c3 = (r, g, b) => [Math.min(255, Math.max(0, r)), Math.min(255, Math.max(0, g)), Math.min(255, Math.max(0, b))];
  const plant = (x, yBase, z, s, L) => {
    cyl(x, z, 0.15 * s, yBase - 0.26 * s, yBase, [226, 226, 222]);
    cyl(x, z, 0.16 * s, yBase - 0.28 * s, yBase - 0.24 * s, [200, 200, 196]);
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + x * 3 + z, out = 0.35 + ((k * 37) % 10) / 25, up = 0.55 + ((k * 53) % 10) / 22;
      for (let t = 0.15; t <= 1.001; t += 0.12) {
        const sh = (k % 3) * 18 - 18 + t * 20;
        sph(x + Math.cos(a) * t * out * s, yBase - 0.26 * s - (t * up - t * t * 0.35) * s, z + Math.sin(a) * t * out * s,
          (0.075 - 0.03 * t) * s, c3(L[0] + Math.trunc(sh), L[1] + Math.trunc(sh), L[2] + Math.trunc(sh * 0.6)));
      }
    }
  };
  const scope = (x, yb, z) => {
    box(x - 0.14, x + 0.14, yb - 0.04, yb, z - 0.12, z + 0.12, [60, 66, 72]);
    box(x + 0.06, x + 0.11, yb - 0.42, yb - 0.04, z - 0.04, z + 0.04, [70, 76, 82]);
    cyl(x - 0.02, z, 0.045, yb - 0.5, yb - 0.22, [230, 232, 234]);
    box(x - 0.1, x + 0.08, yb - 0.2, yb - 0.17, z - 0.1, z + 0.1, [200, 204, 206]);
    sph(x - 0.02, yb - 0.52, z, 0.05, [40, 44, 48]);
  };
  const vivid = [[236, 120, 80], [90, 200, 180], [176, 130, 230], [240, 206, 90], [120, 190, 240]];
  // Links: Laborbank mit Pflanzen, Mikroskopen, Kolben, Gläsern, Reagenzgläsern
  box(-4.2, -2.9, 0.62, 1.5, 3.5, 15, [150, 158, 164]);
  box(-4.2, -2.85, 0.55, 0.62, 3.5, 15, [236, 236, 233]);
  ["plant", "flask", "scope", "jar", "plant2", "tubes", "flask", "scope", "plant", "jar"].forEach((it, i) => {
    const z = 4.3 + i * 1.08;
    if (it === "plant") plant(-3.45, 0.55, z, 1, [96, 168, 120]);
    else if (it === "plant2") plant(-3.45, 0.55, z, 1.2, [110, 150, 190]);
    else if (it === "scope") scope(-3.5, 0.55, z);
    else if (it === "flask") { cyl(-3.5, z, 0.07, 0.05, 0.55, [226, 234, 234]); sph(-3.5, 0.38, z, 0.2, [[230, 120, 60], [90, 190, 170], [160, 120, 220]][i % 3]); }
    else if (it === "jar") { cyl(-3.55, z, 0.16, 0.12, 0.55, [[240, 200, 80], [230, 110, 90], [110, 200, 190]][i % 3]); cyl(-3.55, z, 0.17, 0.07, 0.12, [60, 66, 72]); }
    else {
      const tc = [[240, 90, 60], [90, 200, 170], [170, 120, 230], [240, 200, 70]];
      for (let k = 0; k < 4; k++) cyl(-3.75 + k * 0.13, z, 0.04, 0.2, 0.55, tc[k]);
      box(-3.82, -3.3, 0.38, 0.44, z - 0.06, z + 0.06, [200, 204, 206]);
    }
  });
  box(-4.2, -3.4, -0.95, -0.88, 3.5, 15, [200, 200, 196]);
  for (let z = 4.2; z < 14; z += 0.7) cyl(-3.8, z, 0.09, -1.28, -0.95, vivid[Math.round(z * 10) % 5]);
  // Rechts: Kryotanks mit Kuppel, farbigem Sichtfenster und Lämpchen
  for (const tz of [7, 9.6, 12.2]) {
    cyl(3.2, tz, 0.6, -0.6, 1.5, [178, 186, 190]);
    sph(3.2, -0.6, tz, 0.6, [196, 202, 206]);
    box(2.56, 2.62, -0.35, 0.95, tz - 0.22, tz + 0.22, [200, 210, 212]);
    box(2.55, 2.62, 0.15, 0.95, tz - 0.2, tz + 0.2, [[90, 200, 180], [240, 150, 70], [170, 120, 230]][Math.round(tz) % 3]);
    box(2.56, 2.62, -0.25, -0.15, tz - 0.06, tz + 0.06, ORANGE);
  }
  box(2.75, 4.2, -1.3, 1.5, 14, 15.6, [78, 86, 92]);
  box(3.5, 4.2, -1.42, -1.36, 5, 13.5, [200, 200, 196]);
  for (let z = 5.3; z < 13.3; z += 0.55) cyl(3.85, z, 0.1, -1.75, -1.42, vivid[Math.round(z * 7) % 5]);
  // Zuchtregal hinten links unter violettem Licht
  for (const y of [-0.9, 0.2]) {
    box(-4.2, -3.0, y, y + 0.06, 15.6, 18.8, [180, 186, 190]);
    box(-4.2, -3.0, y - 0.95, y - 0.9, 15.6, 18.8, [236, 130, 230], true);
    for (let pz = 16; pz < 18.6; pz += 0.6) plant(-3.6, y, pz, 0.8, [120, 200, 140]);
  }
  plant(-2.5, 1.5, 7.2, 1.7, [70, 150, 100]);
  plant(2.2, 1.5, 14.6, 2, [80, 160, 150]);
  // Ringscanner mit Liege, Säulen, Rohre, Lampen
  O.push({ t: "ring", x: 0, y: -0.05, z: 16, r0: 1.1, r1: 1.5, col: [150, 156, 160] });
  box(-0.7, 0.7, 1.15, 1.5, 15.6, 16.4, [180, 184, 186]);
  box(-0.45, 0.45, 0.72, 0.86, 13.2, 18.5, [230, 230, 228]);
  box(-0.1, 0.1, 0.86, 1.5, 13.6, 13.8, [170, 174, 176]);
  box(-0.1, 0.1, 0.86, 1.5, 18, 18.2, [170, 174, 176]);
  box(-4.2, -3.5, ROOM.ceil, 1.5, 19.5, 20.3, [222, 222, 219]);
  box(3.5, 4.2, ROOM.ceil, 1.5, 19.5, 20.3, [214, 214, 211]);
  O.push({ t: "pipe", x: -1.9, y: -1.85, r: 0.16, col: [200, 204, 206] });
  O.push({ t: "pipe", x: -1.5, y: -1.9, r: 0.09, col: [214, 216, 218] });
  O.push({ t: "pipe", x: 2.3, y: -1.88, r: 0.12, col: [196, 200, 202] });
  for (const lz of [6, 11, 16]) { cyl(0, lz, 0.03, -2.1, -1.45, [150, 150, 148]); cyl(0, lz, 0.28, -1.45, -1.32, [240, 240, 238], true); }
  return O;
}

function shadeRoom(s, x, y, z) {
  if (s === "floor") {
    const fx = x - Math.floor(x), fz = z - Math.floor(z);
    let c = [206, 206, 202];
    if (fx < 0.03 * Math.max(1, z * 0.25) || fz < 0.05) c = [186, 186, 182];
    if (Math.abs(Math.abs(x) - 2.35) < 0.05 && z > 2) c = ORANGE;
    return c;
  }
  if (s === "ceil") {
    if (Math.abs(x) < 0.9 && z % 3.2 < 1.4) return WHITE;
    if (z % 1.6 < 0.05) return [220, 220, 218];
    return [236, 236, 234];
  }
  if (s === "left" || s === "right") {
    let c = s === "left" ? [224, 224, 221] : [214, 214, 211];
    const m = z % 2.4;
    if (m < 0.06) c = [200, 200, 197];
    if (Math.abs(y + 0.2) < 0.025) c = [204, 204, 200];
    if (s === "right" && y > -0.2 && y < 0.5 && m > 1 && m < 2.1) c = [200, 206, 208];
    return c;
  }
  if (Math.abs(x) < 2.6 && y > -1.6 && y < 0.4) {
    if ((x + 2.6) % 1.3 < 0.05 || (y + 1.6) % 1 < 0.05) return [196, 200, 202];
    return y > 0.25 ? [214, 218, 220] : [244, 247, 248];
  }
  return [226, 226, 223];
}

function trace(ox, oy, dx, dy, O) {
  const dz = 1;
  let bestZ = 1e9, col = [230, 230, 228], n = [0, 0, -1], room = true, lamp = false, glow = false;
  const cand = [
    ["floor", dy > 0 ? (ROOM.floor - oy) / dy : 1e9, [0, -1, 0]], ["ceil", dy < 0 ? (ROOM.ceil - oy) / dy : 1e9, [0, 1, 0]],
    ["left", dx < 0 ? (ROOM.x0 - ox) / dx : 1e9, [1, 0, 0]], ["right", dx > 0 ? (ROOM.x1 - ox) / dx : 1e9, [-1, 0, 0]], ["back", ROOM.back, [0, 0, -1]],
  ];
  for (const [s, t, nn] of cand) if (t > 0 && t * dz < bestZ) { bestZ = t * dz; col = shadeRoom(s, ox + dx * t, oy + dy * t, t * dz); n = nn; }
  for (const o of O) {
    let t = 1e9, nn = [0, 0, -1];
    if (o.t === "box") {
      let tmin = -1e9, tmax = 1e9, hitN = [0, 0, -1], ok = true;
      for (const [p, d, a, b, na, nb] of [[ox, dx, o.x0, o.x1, [-1, 0, 0], [1, 0, 0]], [oy, dy, o.y0, o.y1, [0, -1, 0], [0, 1, 0]], [0, dz, o.z0, o.z1, [0, 0, -1], [0, 0, 1]]]) {
        if (Math.abs(d) < 1e-9) { if (p < a || p > b) { ok = false; break; } continue; }
        let t1 = (a - p) / d, t2 = (b - p) / d, n1 = na;
        if (t1 > t2) { [t1, t2] = [t2, t1]; n1 = nb; }
        if (t1 > tmin) { tmin = t1; hitN = n1; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { ok = false; break; }
      }
      if (ok && tmin > 0) { t = tmin; nn = hitN; }
    } else if (o.t === "cyl") {
      const px = ox - o.x, pz = -o.z, a = dx * dx + dz * dz, b = 2 * (px * dx + pz * dz), c = px * px + pz * pz - o.r * o.r, D = b * b - 4 * a * c;
      if (D >= 0) {
        const tt = (-b - Math.sqrt(D)) / (2 * a), yy = oy + dy * tt;
        if (tt > 0 && yy >= o.y0 && yy <= o.y1) { t = tt; nn = [(px + dx * tt) / o.r, 0, (pz + dz * tt) / o.r]; }
        else if (dy !== 0) {
          const t2 = (o.y0 - oy) / dy, xx = ox + dx * t2 - o.x, zz = dz * t2 - o.z;
          if (t2 > 0 && xx * xx + zz * zz <= o.r * o.r) { t = t2; nn = [0, -1, 0]; }
        }
      }
    } else if (o.t === "sph") {
      const px = ox - o.x, py = oy - o.y, pz = -o.z, a = dx * dx + dy * dy + dz * dz, b = px * dx + py * dy + pz * dz;
      const D = b * b - a * (px * px + py * py + pz * pz - o.r * o.r);
      if (D >= 0) { const tt = (-b - Math.sqrt(D)) / a; if (tt > 0) { t = tt; nn = [(px + dx * tt) / o.r, (py + dy * tt) / o.r, (pz + dz * tt) / o.r]; } }
    } else if (o.t === "ring") {
      const tt = o.z / dz, xx = ox + dx * tt - o.x, yy = oy + dy * tt - o.y, r = Math.hypot(xx, yy);
      if (r >= o.r0 && r <= o.r1) { t = tt; const m = (r - (o.r0 + o.r1) / 2) / ((o.r1 - o.r0) / 2); nn = [xx / r * m * 0.8, yy / r * m * 0.8, -Math.sqrt(Math.max(0, 1 - m * m * 0.64))]; }
    } else {
      const px = ox - o.x, py = oy - o.y, a = dx * dx + dy * dy, b = 2 * (px * dx + py * dy), D = b * b - 4 * a * (px * px + py * py - o.r * o.r);
      if (D >= 0 && a > 0) { const tt = (-b - Math.sqrt(D)) / (2 * a); if (tt > 0) { t = tt; nn = [(px + dx * tt) / o.r, (py + dy * tt) / o.r, 0]; } }
    }
    if (t < 1e9 && t * dz < bestZ) { bestZ = t * dz; col = o.col; n = nn; room = false; lamp = !!o.lamp; glow = !!o.glow; }
  }
  if (lamp) return [WHITE, bestZ];
  if (glow) return [col, bestZ];
  const L = [-0.35, -0.8, -0.45], ll = Math.hypot(...L);
  const lam = Math.max(0, -(n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ll);
  const k = room ? 0.9 + 0.1 * lam : 0.72 + 0.34 * lam;
  return [[Math.min(255, Math.trunc(col[0] * k)), Math.min(255, Math.trunc(col[1] * k)), Math.min(255, Math.trunc(col[2] * k))], bestZ];
}

export function labBackdrop(w, h) {
  const c = new PixelCanvas(w, h, true), G = labGeo(w, h), F = w * 0.85, O = objects(), haze = [238, 238, 235];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [col, z] = trace(0.25, 0, (i + 0.5 - G.cx) / F, (j + 0.5 - G.hy) / F, O);
    const f = Math.min(0.66, 1 - Math.exp(-(z - 2) / 22)), q = (BAYER[j & 3][i & 3] / 16 - 0.5) * 10, p = (j * w + i) * 4;
    for (let k = 0; k < 3; k++) c.d[p + k] = Math.round((col[k] * (1 - f) + haze[k] * f + q) / 8) * 8;
    c.d[p + 3] = 255;
  }
  for (let y = Math.ceil(G.yB); y < h; y++) {
    const f = (y - G.hy) / (G.yF - G.hy), xl = G.cx - G.cx * f, xr = G.cx + (w - G.cx) * f;
    for (let x = Math.max(0, Math.floor(xl)); x < Math.min(w, Math.ceil(xr)); x++) c.set(x, y, [247, 247, 245], 0.92);
  }
  for (let k = 1; k < 8; k++) { const t = k / 8; c.line(G.cb0 + (G.cb1 - G.cb0) * t, G.yB, w * t, G.yF, [228, 228, 225]); }
  c.line(G.cb0, G.yB, G.cb1, G.yB, [178, 180, 182]);
  c.line(G.cb0, G.ct, G.cb0, G.yB, [170, 174, 178], 0.8);
  c.line(G.cb1, G.ct, G.cb1, G.yB, [170, 174, 178], 0.8);
  c.line(G.cb0, G.ct, G.cb1, G.ct, [170, 174, 178], 0.8);
  return c;
}

export function labGlass(w, h) {
  const c = new PixelCanvas(w, h, false), G = labGeo(w, h);
  c.quad([[0, 0], [G.cb0, G.ct], [G.cb0, G.yB], [0, G.yF]], [196, 212, 218], 0.09);
  c.quad([[w, 0], [w, G.yF], [G.cb1, G.yB], [G.cb1, G.ct]], [196, 212, 218], 0.13);
  c.quad([[0, 0], [w, 0], [G.cb1, G.ct], [G.cb0, G.ct]], [206, 218, 224], 0.1);
  c.line(0, 0, G.cb0, G.ct, [120, 128, 134]);
  c.line(w - 1, 0, G.cb1, G.ct, [120, 128, 134]);
  c.line(0, G.yF, G.cb0, G.yB, [150, 156, 160], 0.8);
  c.line(w - 1, G.yF, G.cb1, G.yB, [150, 156, 160], 0.8);
  for (let y = 4; y < G.yF - 1; y++) {
    const x = Math.round(w * 0.16 + (G.yF - y) * 0.42);
    c.rect(x, y, x + 3, y + 1, WHITE, 0.33); c.rect(x + 6, y, x + 7, y + 1, WHITE, 0.22);
    if (y < G.yF * 0.55) { const x2 = Math.round(w * 0.78 + (G.yF * 0.55 - y) * 0.42); c.rect(x2, y, x2 + 2, y + 1, WHITE, 0.22); }
  }
  c.rect(0, 0, w, 2, [226, 226, 223]); c.rect(0, 2, w, 3, SLATE); c.rect(0, 0, w, 1, WHITE, 0.8);
  c.rect(0, 0, 2, G.yF, [226, 226, 223]); c.rect(2, 3, 3, G.yF, SLATE);
  c.rect(w - 2, 0, w, G.yF, [226, 226, 223]); c.rect(w - 3, 3, w - 2, G.yF, SLATE);
  c.rect(0, G.yF, w, h, [214, 216, 214]); c.rect(0, G.yF, w, G.yF + 1, [170, 174, 176]);
  for (let x = 10; x < w - 8; x += 12) c.rect(x, 0, x + 2, 1, GREY);
  c.rect(4, 4, 6, 6, ORANGE); c.rect(w - 6, 4, w - 4, 6, ORANGE);
  return c;
}
