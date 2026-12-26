// Brutstätte: eine fremde Lichtung, ein Lichtstrahl fällt auf ein Moosbett mit sechs Eiern.
// Fünf Ebenen (Hintergrund, Lichtstrahl, mittlere Pflanzen, Moosbett, vordere Wedel), die leicht gegeneinander atmen.
// Jedes Ei trägt die Farben eines möglichen Wesens.
import { Mulberry32, genome, palette, clamp } from "./gen.js";
import { PixelCanvas } from "./lab.js";

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

export const beam = (w, h) => ({ top: [w * 0.64, -4], bottom: [w * 0.5, h * 0.74], wTop: w * 0.10, wBottom: w * 0.36 });
export const moundCenter = (w, h) => [w * 0.5, h * 0.77, w * 0.44, h * 0.075];
/** Tiefe der Ebenen (0 = ganz hinten, >1 = vor den Eiern) */
export const DEPTHS = [0.15, 0.3, 0.55, 0.8, 1.3];
export const EGG_SPOTS = [[-0.62, -0.1], [-0.36, 0.25], [-0.1, -0.25], [0.14, 0.2], [0.4, -0.15], [0.64, 0.22]];

export function eggPos(i, w, h) {
  const [mx, my, rx, ry] = moundCenter(w, h), p = EGG_SPOTS[i];
  return [mx + p[0] * rx * 0.95, my + p[1] * ry * 1.6];
}

export function clearingLayers(w, h, eggs) {
  const rnd = new Mulberry32(90210);
  const frond = (c, bx, by, ang, len, col, curl, leaf = 1) => {
    let x = bx, y = by, a = ang;
    const steps = Math.trunc(len);
    for (let i = 0; i < steps; i++) {
      const t = i / steps, nx = x + Math.cos(a), ny = y + Math.sin(a);
      c.line(x, y, nx, ny, col);
      if (i % 2 === 0 && t > 0.08) {
        const l = (1 - t) * 7 * leaf + 1;
        for (const side of [-1, 1]) { const la = a + side * 1.1 - curl * 0.3; c.line(nx, ny, nx + Math.cos(la) * l, ny + Math.sin(la) * l, col); }
      }
      a += curl / steps; x = nx; y = ny;
    }
  };
  const bulb = (c, bx, by, hgt, lean, glow) => {
    const tx = bx + lean, ty = by - hgt;
    c.line(bx, by, tx, ty, [34, 70, 62]);
    c.rect(tx - 1, ty - 1, tx + 2, ty + 2, glow);
    c.set(tx, ty - 2, glow, 0.5); c.set(tx - 2, ty, glow, 0.4); c.set(tx + 2, ty, glow, 0.4);
    c.set(tx, ty, [255, 255, 255], 0.7);
  };

  const far = new PixelCanvas(w, h, true);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = clamp(y / h + (BAYER[y & 3][x & 3] / 16 - 0.5) * 0.08, 0, 1);
    far.set(x, y, [Math.trunc(26 - 20 * k), Math.trunc(60 - 46 * k), Math.trunc(66 - 50 * k)]);
  }
  const farCols = [[28, 66, 66], [34, 74, 70], [40, 62, 76]];
  for (let i = 0; i < 26; i++) {
    const side = rnd.next() < 0.5;
    const bx = side ? rnd.range(-10, w * 0.3) : rnd.range(w * 0.7, w + 10), by = rnd.range(-10, h * 0.55);
    const ang = side ? rnd.range(-0.4, 0.9) : Math.PI - rnd.range(-0.4, 0.9);
    frond(far, bx, by, ang, rnd.range(25, 55), farCols[Math.trunc(rnd.next() * 3)], rnd.range(-0.8, 0.8), 1.2);
  }
  for (let i = 0; i < 18; i++) { const bx = rnd.range(-10, w + 10); frond(far, bx, -6, rnd.range(0.6, 2.5), rnd.range(25, 50), [22, 54, 50], rnd.range(-1, 1), 1.4); }

  const beamL = new PixelCanvas(w, h, false), B = beam(w, h);
  for (let y = 0; y < h; y++) {
    const t = clamp((y - B.top[1]) / (B.bottom[1] - B.top[1]), 0, 1.15);
    const cx = B.top[0] + (B.bottom[0] - B.top[0]) * t, half = (B.wTop + (B.wBottom - B.wTop) * t) / 2;
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - cx) / half;
      if (d >= 1) continue;
      let a = (1 - d * d) * 0.42 * (0.75 + 0.25 * Math.sin(x * 0.9 + y * 0.12)) * (t > 1 ? Math.max(0, 1 - (t - 1) * 8) : 1);
      a += (BAYER[y & 3][x & 3] / 16 - 0.5) * 0.12;
      if (a > 0.02) beamL.set(x, y, [200, 255, 228], Math.min(0.6, Math.round(a * 10) / 10));
    }
  }

  const mid = new PixelCanvas(w, h, false);
  const midCols = [[52, 128, 104], [70, 150, 120], [96, 84, 150], [44, 110, 120]];
  for (let i = 0; i < 14; i++) {
    const left = i % 2 === 0;
    const bx = left ? rnd.range(-6, w * 0.32) : rnd.range(w * 0.68, w + 6), by = rnd.range(h * 0.45, h * 0.82);
    const ang = left ? rnd.range(-1.4, -0.5) : -Math.PI + rnd.range(0.5, 1.4);
    frond(mid, bx, by, ang, rnd.range(28, 60), midCols[Math.trunc(rnd.next() * 4)], left ? rnd.range(0.4, 1.2) : -rnd.range(0.4, 1.2));
  }
  const glows = [[120, 255, 220], [240, 140, 255], [255, 210, 120]];
  for (let i = 0; i < 9; i++) {
    const bx = i % 2 === 0 ? rnd.range(w * 0.05, w * 0.3) : rnd.range(w * 0.7, w * 0.95);
    bulb(mid, bx, rnd.range(h * 0.7, h * 0.86), rnd.range(10, 26), rnd.range(-4, 4), glows[i % 3]);
  }

  const bed = new PixelCanvas(w, h, false), [mx, my, rx, ry] = moundCenter(w, h);
  for (let y = Math.max(0, Math.trunc(my - ry * 1.4)); y < Math.min(h, Math.trunc(my + ry * 3)); y++) for (let x = 0; x < w; x++) {
    const dx = (x - mx) / rx, dy = (y - my) / ry;
    const top = dy < 0 ? dx * dx + dy * dy : dx * dx + (dy / 2.2) ** 2;
    if (top > 1) continue;
    const lit = Math.max(0, 1 - Math.hypot(dx * 1.6, dy * 0.9)), q = BAYER[y & 3][x & 3] / 16;
    let col = [22, 44, 38];
    if (lit > 0.15 + q * 0.3) col = [40, 80, 64];
    if (lit > 0.45 + q * 0.3) col = [70, 124, 92];
    if (lit > 0.75 + q * 0.2) col = [120, 170, 120];
    if (dy < 0 && top > 0.82) col = [Math.trunc(col[0] / 2) + 40, Math.trunc(col[1] / 2) + 70, Math.trunc(col[2] / 2) + 54];
    if (dy > 0.6) col = dy > 1.4 ? [10, 22, 20] : [14, 30, 26];
    bed.set(x, y, col);
  }
  for (const e of eggs)
    for (let yy = -2; yy <= 2; yy++) for (let xx = -8; xx <= 8; xx++)
      if (xx * xx / 64 + yy * yy / 5 <= 1) bed.set(e[0] - 2 + xx, e[1] + 1 + yy, [6, 16, 14], 0.55);
  for (let i = 0; i < 70; i++) {
    const a = rnd.range(-Math.PI, 0), x = mx + Math.cos(a) * rx * rnd.range(0.7, 1.02), y = my + Math.sin(a) * ry * rnd.range(0.4, 1);
    bed.line(x, y, x + rnd.range(-2, 2), y - rnd.range(2, 6), [60, 120, 90]);
  }

  const front = new PixelCanvas(w, h, false), frontCols = [[14, 36, 32], [20, 44, 40], [26, 34, 50]];
  for (let i = 0; i < 16; i++) {
    const left = i % 2 === 0, bx = left ? rnd.range(-12, w * 0.35) : rnd.range(w * 0.65, w + 12);
    frond(front, bx, h + 4, left ? rnd.range(-1.3, -0.6) : -Math.PI + rnd.range(0.6, 1.3), rnd.range(40, 80),
      frontCols[i % 3], left ? rnd.range(0.3, 0.9) : -rnd.range(0.3, 0.9), 1.6);
  }
  return [far, beamL, mid, bed, front];
}

/** Ein Ei in den Farben eines Wesens */
export function eggSprite(seed, w = 16, h = 20) {
  const pal = palette(genome(seed)), c = new PixelCanvas(w, h, false), r = new Mulberry32(seed + 77);
  const spots = Array.from({ length: 5 }, () => [r.range(-0.6, 0.6), r.range(-0.7, 0.5), r.range(0.12, 0.22)]);
  const inside = (x, y) => { const u = x / (w / 2), v = y / (h / 2), rxv = v < 0 ? 1 - 0.22 * (-v) : 1; return (u / rxv) ** 2 + v * v <= 1; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i + 0.5 - w / 2, y = j + 0.5 - h / 2;
    if (!inside(x, y)) continue;
    const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
    let col = pal.a.base;
    if (!inside(x + 1.6, y - 1.6)) col = pal.a.hi; else if (!inside(x - 1.8, y + 1.8)) col = pal.a.sh;
    const u = x / (w / 2), v = y / (h / 2);
    for (const s of spots) if (Math.hypot(u - s[0], (v - s[1]) * 0.9) < s[2]) col = pal.b.base;
    if (edge) col = pal.a.line;
    c.set(i, j, col);
  }
  c.set(w * 0.66, h * 0.25, [255, 255, 250]);
  return c;
}

/** Sechs Samen mit deutlich verschiedenen Grundfarben */
export function clutch() {
  const seeds = [], hues = [];
  for (let tries = 1; seeds.length < 6 && tries <= 400; tries++) {
    const s = 1 + Math.floor(Math.random() * 999998), h = genome(s).hue;
    if (hues.every(o => Math.min(Math.abs(o - h), 360 - Math.abs(o - h)) > 32) || tries > 300) { seeds.push(s); hues.push(h); }
  }
  return seeds;
}
