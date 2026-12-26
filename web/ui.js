// Bausteine der Oberfläche: DOM-Helfer, Pixel-Zeichnen, Bildschirm-Stapel, Animationsschleife.
export const PX = 2;
export const snap = v => Math.floor(v / PX) * PX;

export const C = {
  bg: "#e9e9e6", panel: "#f1f1ee", line: "#d0d0cc", line2: "#1c1c1c", fg: "#181818", muted: "#6a6a66", dim: "#a0a09c",
  wire: "#3e464d", signal: "#f04e23", danger: "#d4351c", mind: "#5b6190", stretch: "#5f8a84",
};

/** Grün für Wachstum: von Grau (kaum) bis kräftigem Grün (stark) */
export function growColor(k) {
  const a = [0x6a, 0x6a, 0x66], b = [0x1f, 0x9a, 0x3e], t = 0.35 + 0.65 * Math.max(0, Math.min(1, k));
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

/** h("div.a.b", {props}, ...kinder) */
export function h(sel, props, ...kids) {
  if (props == null || typeof props !== "object" || props instanceof Node || Array.isArray(props)) { if (props != null) kids.unshift(props); props = {}; }
  const [head, ...cls] = sel.split(".");
  const [tag, id] = head.split("#");
  const el = document.createElement(tag || "div");
  if (id) el.id = id;
  if (cls.length) el.className = cls.join(" ");
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") { for (const [sk, sv] of Object.entries(v)) if (sv != null) { if (sk.startsWith("--")) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k === "html") el.innerHTML = v;
    else if (k === "value" || k === "checked" || k === "disabled") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  add(el, kids);
  return el;
}
export const addKids = (el, ...kids) => add(el, kids);
export function add(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

/** Pixelsymbol aus Zeilen ("#" = Pixel) als SVG */
export function icon(rows, color = "currentColor", px = PX) {
  const w = rows[0].length, hh = rows.length;
  let r = "";
  rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === "#") r += `<rect x="${x * px}" y="${y * px}" width="${px}" height="${px}"/>`; }));
  const s = h("span", { html: `<svg width="${w * px}" height="${hh * px}" viewBox="0 0 ${w * px} ${hh * px}" fill="${color}" shape-rendering="crispEdges">${r}</svg>` });
  s.style.display = "inline-flex";
  return s;
}
export const ICON = {
  plus: ["...#...", "...#...", "...#...", "#######", "...#...", "...#...", "...#..."],
  gear: ["...#.#...", ".#######.", ".##...##.", "###...###", ".#.....#.", "###...###", ".##...##.", ".#######.", "...#.#..."],
  arrow: ["....#...", ".....#..", "########", ".....#..", "....#..."],
  close: ["#.....#", ".#...#.", "..#.#..", "...#...", "..#.#..", ".#...#.", "#.....#"],
  back: ["...#....", "..#.....", "########", "..#.....", "...#...."],
  share: ["...#...", "..###..", ".#.#.#.", "...#...", "#.....#", "#.....#", "#######"],
};

/** Linien auf dem Pixelraster malen. lines: [[[x,y],[x,y],…], …] in CSS-Pixeln */
export function pixelStroke(ctx, lines, color, size = PX) {
  ctx.fillStyle = color;
  const seen = new Set();
  for (const poly of lines) {
    for (let i = 0; i < poly.length - 1; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[i + 1];
      const n = Math.max(1, Math.floor(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / PX));
      for (let s = 0; s <= n; s++) {
        const t = s / n, x = snap(ax + (bx - ax) * t), y = snap(ay + (by - ay) * t), key = x * 100003 + y;
        if (seen.has(key)) continue;
        seen.add(key);
        ctx.fillRect(x, y, size, size);
      }
    }
  }
}

/** Canvas, das sich an seine CSS-Größe anpasst und pro Bild neu gemalt wird */
export function liveCanvas(draw, fps = 15, cls = "") {
  const cv = h("canvas" + (cls ? "." + cls : ""));
  let W = 0, H = 0, ctx = null;
  const fit = () => {
    const r = cv.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (Math.round(r.width) !== W || Math.round(r.height) !== H || !ctx) {
      W = Math.round(r.width); H = Math.round(r.height);
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx = cv.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }
    return true;
  };
  everyFrame(cv, t => { if (!fit()) return; ctx.clearRect(0, 0, W, H); draw(ctx, W, H, t); }, fps);
  return cv;
}

// ---------------------------------------------------------------- Animationsschleife

const ticks = new Set();
const T0 = performance.now();
/** fn(t in Sekunden) läuft, solange el im obersten Bildschirm hängt */
export function everyFrame(el, fn, fps = 15) { ticks.add({ el, fn, gap: 1000 / fps - 2, last: -1e9 }); }
function loop(nowMs) {
  const top = stackTop();
  for (const k of ticks) {
    if (!k.el.isConnected) { if (k.seen) ticks.delete(k); continue; }
    k.seen = true;
    if (top && !top.contains(k.el)) continue;
    if (nowMs - k.last < k.gap) continue;
    k.last = nowMs;
    try { k.fn((nowMs - T0) / 1000); } catch (e) { console.error(e); ticks.delete(k); }
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------------------------------------------------------------- Bildschirme

let root = null;
const stack = [];
export function mount(el) { root = el; }
export function stackTop() { return stack.length ? stack[stack.length - 1].el : root?.firstElementChild; }
/** Grundbildschirm (Brutstätte oder Startseite) ersetzen; schließt alles darüber */
export function setBase(el) {
  while (stack.length) pop();
  root.querySelectorAll(":scope > .base").forEach(n => n.remove());
  el.classList.add("base");
  root.prepend(el);
}
/** Bildschirm darüberlegen */
export function push(el, onClose) {
  el.classList.add("over");
  root.append(el);
  stack.push({ el, onClose });
  return el;
}
export function pop() {
  const s = stack.pop();
  if (!s) return;
  s.el.remove();
  s.onClose?.();
}
/** Obersten Bildschirm austauschen, ohne kurz den darunter zu zeigen */
export function replaceTop(el, onClose) {
  const s = stack.pop();
  if (s) { s.el.remove(); s.onClose?.(); }
  return push(el, onClose);
}

// ---------------------------------------------------------------- kleine Bausteine

export const label = (t, cls = "") => h("span.label" + cls, t);
export function block(title, opts, ...kids) {
  const { trailing, accent = C.wire, id } = opts || {};
  return h("section.block.px", { id, style: { "--acc": accent } },
    h("div.block-head", h("span.sq"), h("span.t", title), trailing ? h("span.r.mono", trailing) : null),
    ...kids);
}
export function segBar(value, segments, color = C.signal, height = 6) {
  const b = h("div.bar.px", { style: { height: height + 4 + "px", "--c": color } });
  const on = Math.round(Math.max(0, Math.min(1, value)) * segments);
  for (let i = 0; i < segments; i++) b.append(h("i" + (i < on ? ".on" : "")));
  return b;
}
export function pixelBar(value, color = C.signal, height = 4) {
  const outer = h("div", { style: { height: height + 4 + "px", padding: "2px", background: C.line } });
  outer.append(h("div", { style: { height: height + "px", width: snap(Math.max(0, Math.min(1, value)) * 1000) / 10 + "%", background: color } }));
  return outer;
}
export function button(text, onclick, { color = C.fg, fill = false, cls = "" } = {}) {
  return h("button.btn.press" + (fill ? ".fill" : ".px") + cls, { type: "button", onclick, style: { "--c": color, "--bc": color, ...(fill ? {} : { color }) } }, text);
}
export function closeBtn(onclick, label = "Schließen") {
  return h("button.close.press", { type: "button", "aria-label": label, onclick }, icon(ICON.close, C.muted));
}
export function toggle(text, on, onchange) {
  const t = h("button.toggle" + (on ? ".on" : ""), { type: "button", onclick: () => onchange(!on) }, h("span", text), h("span.sw"));
  return t;
}
export const pad2 = n => String(Math.max(0, Math.floor(n))).padStart(2, "0");
export const pad3 = n => String(Math.max(0, Math.floor(n))).padStart(3, "0");
export const de = (x, d) => x.toFixed(d).replace(".", ",");

/** Kurzer Stempel nach einer Übung */
export function flash(info) {
  const color = info.partly ? C.muted : C.signal;
  const el = h("div.flash", { onclick: () => el.remove() },
    h("div.stamp.display", { style: { color } }, info.stamp),
    h("p.mono", { style: { fontSize: "15px", textAlign: "center", padding: "0 24px" } }, info.text));
  root.append(el);
  if (navigator.vibrate) try { navigator.vibrate(info.partly ? [40, 60, 40] : 30); } catch { /* egal */ }
  setTimeout(() => { el.style.transition = "opacity .25s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 260); }, 1600);
}

// ---------------------------------------------------------------- Ton

let audio = null;
/** Muss aus einem Tippen heraus aufgerufen werden (Browser erlauben Ton sonst nicht) */
export function unlockAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
  } catch { audio = null; }
  return audio;
}
/** Klangschale: einige leicht verstimmte Teiltöne, die lang ausklingen */
export function gong() {
  const a = unlockAudio();
  if (!a) return;
  const t = a.currentTime + 0.02, out = a.createGain();
  out.gain.value = 0.32;
  out.connect(a.destination);
  [[196, 1, 7], [196 * 2.76, 0.45, 5], [196 * 5.4, 0.22, 3.2], [196 * 8.93, 0.1, 2], [197.5, 0.6, 7]].forEach(([f, g, d]) => {
    const o = a.createOscillator(), v = a.createGain();
    o.type = "sine"; o.frequency.value = f;
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(g, t + 0.015);
    v.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(v); v.connect(out);
    o.start(t); o.stop(t + d + 0.1);
  });
}
export function beep() {
  const a = unlockAudio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  [0, 0.22].forEach(off => {
    const o = a.createOscillator(), v = a.createGain();
    o.frequency.value = 880; v.gain.setValueAtTime(0.25, t + off); v.gain.exponentialRampToValueAtTime(0.001, t + off + 0.18);
    o.connect(v); v.connect(a.destination); o.start(t + off); o.stop(t + off + 0.2);
  });
  if (navigator.vibrate) try { navigator.vibrate([80, 60, 80]); } catch { /* egal */ }
}

/** Bildschirm wach halten, solange es geht */
let lock = null;
export async function keepAwake(on) {
  try {
    if (on && "wakeLock" in navigator) { lock = await navigator.wakeLock.request("screen"); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { lock = null; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && lock === null && keepAwake.wanted) keepAwake(true); });

/** Resonanz-Welle: kurz nach einer Meditation ruhig und gleichmäßig, je länger her, desto unruhiger */
export function resonanceDraw(ctx, W, H, t, calm, color = C.fg) {
  const mid = H / 2, A = H / 2, c = Math.max(0, Math.min(1, calm)), pts = [];
  for (let x = 0; x <= W; x += PX) {
    const u = x + t * 28;
    const alpha = Math.sin(u * 0.22) * (0.35 + 0.45 * c);
    const beta = (Math.sin(u * 0.91 + 1.3) * 0.5 + Math.sin(u * 1.73 + 0.4) * 0.35 + Math.sin(u * 2.9) * 0.25) * (1 - c) * 0.55;
    const k = Math.sin(u * 0.037) * Math.sin(u * 0.053 + 2);
    const spike = (k > 0.93 ? (k - 0.93) * 12 : 0) * (1 - c) * Math.sin(u * 3.1);
    pts.push([x, mid - (alpha + beta + spike) * A * 0.85]);
  }
  pixelStroke(ctx, [pts], color);
}

// Fehler nicht still schlucken: kurz unten einblenden (hilft beim Testen auf dem Handy)
function showError(msg) {
  if (!root) return;
  const el = h("div", { style: { position: "absolute", left: "8px", right: "8px", bottom: "calc(env(safe-area-inset-bottom) + 8px)", zIndex: 99,
    background: C.danger, color: "#fff", padding: "8px 10px", fontSize: "11px", fontFamily: "var(--mono)" }, onclick: () => el.remove() }, "FEHLER: " + msg);
  root.append(el);
  setTimeout(() => el.remove(), 8000);
}
window.addEventListener("error", e => showError(e.message || String(e.error)));
window.addEventListener("unhandledrejection", e => showError(String(e.reason?.message || e.reason)));
