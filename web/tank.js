// Glaskasten: Pixel-Labor (einmal pro Größe gerechnet), das Wesen etwa 10 Bilder pro Sekunde, Glas davor.
import { genome, renderCreature, frameSpan, Traits } from "./gen.js";
import { labGeo, labBackdrop, labGlass } from "./lab.js";
import { h, PX, snap, everyFrame } from "./ui.js";

const sceneCache = new Map();
const toCanvas = (d, w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").putImageData(new ImageData(d, w, h), 0, 0); return c; };
/** Labor einmal pro Größe rechnen, möglichst in einem Worker */
function scene(w, h) {
  const k = w + "x" + h;
  if (!sceneCache.has(k)) sceneCache.set(k, new Promise(resolve => {
    const sync = () => resolve({ bg: labBackdrop(w, h).toCanvas(), glass: labGlass(w, h).toCanvas() });
    try {
      const wk = new Worker(new URL("./labworker.js", import.meta.url), { type: "module" });
      wk.onmessage = e => { resolve({ bg: toCanvas(e.data.bg, w, h), glass: toCanvas(e.data.gl, w, h) }); wk.terminate(); };
      wk.onerror = () => { wk.terminate(); sync(); };
      wk.postMessage({ w, h });
    } catch { sync(); }
  }));
  return sceneCache.get(k);
}
const cssPx = (cv, w, hh) => { cv.style.width = w * PX + "px"; cv.style.height = hh * PX + "px"; return cv; };

/**
 * get(): { seed, g, traits, vigor, sleepy } – wird bei jedem Bild neu gefragt (Zeitraffer, Demo, Pflege)
 */
export function tankView(get) {
  const el = h("div.tank", h("div.loading.label", "LABOR WIRD BELEUCHTET …"));
  const cv = h("canvas"), shadow = h("div", { style: { position: "absolute", height: PX * 2 + "px", background: "rgba(0,0,0,.08)" } });
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, floorPt = 0, ceilPt = 0, built = false, layers = [];
  let n = 0, topF = 0.4, botF = 0.6, fl = 0, lastSeed = -1, G0 = null, nextBlink = 0, blinkUntil = 0, wantN = 8, gen = 0;

  /** Größe messen; das Labor wird für jede neue Größe einmal gerechnet */
  const setup = () => {
    const r = el.getBoundingClientRect(), nw = Math.round(r.width), nh = Math.round(r.height);
    if (nw < 16 || nh < 16 || (nw === W && nh === H)) return;
    W = nw; H = nh;
    const w = Math.ceil(W / PX), hh = Math.ceil(H / PX), G = labGeo(w, hh), my = ++gen;
    floorPt = G.feetY * PX; ceilPt = G.ct * PX;
    scene(w, hh).then(s => {
      if (my !== gen) return;
      layers.forEach(l => l.remove());
      layers = [cssPx(copy(s.bg), w, hh), cssPx(copy(s.glass), w, hh)];
      el.querySelector(".loading")?.remove();
      el.prepend(layers[0], shadow, cv, layers[1]);
      built = true;
    });
  };
  if (window.ResizeObserver) new ResizeObserver(setup).observe(el);

  everyFrame(el, t => {
    setup();
    if (!built) return;
    const p = get();
    if (!p) return;
    if (!G0 || G0.seed !== p.seed) G0 = genome(p.seed);
    if (t > nextBlink) {
      blinkUntil = t + (p.sleepy ? 2.5 + Math.random() * 2.5 : 0.14);
      nextBlink = blinkUntil + (p.sleepy ? 0.6 + Math.random() * 0.8 : 2.5 + Math.random() * 3.5);
    }
    const blink = t < blinkUntil && p.g > 0.15;
    // gewünschte Größe: wächst mit dem Alter, passt immer in den Kasten
    const avail = floorPt - ceilPt - PX * 2;
    const want = avail * 1.25 * ((0.3 + 0.62 * p.g) * frameSpan(p.g) / 2.5);
    const content = Math.max(0.05, botF - topF);
    wantN = Math.max(6, Math.floor(Math.min(want, avail / content, W * 0.9) / PX));
    const useN = (Math.abs(wantN - n) >= 2 || p.seed !== lastSeed || p.g < 0.02) ? wantN : n;
    const f = renderCreature(G0, p.g, p.traits, t, blink, p.vigor, useN);
    const jump = p.seed !== lastSeed || f.n !== n;
    lastSeed = p.seed;
    n = f.n;
    const tf = f.top / n, bf = (f.bottom + 1) / n;
    topF = jump ? tf : topF + (tf - topF) * 0.2;
    botF = jump ? bf : botF + (bf - botF) * 0.2;
    fl = f.float;
    if (cv.width !== n) { cv.width = n; cv.height = n; }
    ctx.putImageData(new ImageData(f.rgba, n, n), 0, 0);
    const size = n * PX, contentH = size * Math.max(0.05, botF - topF);
    const hover = Math.min(fl * avail * 0.15, Math.max(0, avail - contentH));
    const bob = Math.sin(t * 1.1 * (p.sleepy ? 0.5 : 1)) * (fl > 0.05 ? avail * 0.025 * fl : 0);
    cv.style.width = cv.style.height = size + "px";
    cv.style.left = snap((W - size) / 2) + "px";
    cv.style.top = snap(floorPt - hover + bob - size * botF) + "px";
    const sw = snap(size * 0.45 * (1 - 0.4 * fl));
    Object.assign(shadow.style, { width: sw + "px", left: snap((W - sw) / 2) + "px", top: snap(floorPt) + "px", opacity: String(1 - 0.6 * fl) });
  }, 10);
  return el;
}

function copy(src) {
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  c.getContext("2d").drawImage(src, 0, 0);
  return c;
}

/** Standbild eines Wesens (Archiv): ausgewachsen, mit den Anteilen von damals */
export function creatureStill(seed, s, t, m, N = 44) {
  const tr = Traits.from(Math.min(1, 3 * s), Math.min(1, 3 * t), Math.min(1, 3 * m));
  const f = renderCreature(genome(seed), 1, tr, 1.3, false, 1, N);
  const cv = document.createElement("canvas");
  cv.width = cv.height = f.n;
  cv.getContext("2d").putImageData(new ImageData(f.rgba, f.n, f.n), 0, 0);
  return cv;
}
