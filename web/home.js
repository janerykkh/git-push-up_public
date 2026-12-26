// Startseite (Glaskasten + Datenblatt) und Brutstätte (Ei wählen), dazu der Hinweis „als App hinzufügen“.
import { store, MUSCLE_IDS, syllableName } from "./core.js";
import { genome, palette, Mulberry32, Traits } from "./gen.js";
import { clearingLayers, eggSprite, clutch, eggPos, beam, DEPTHS } from "./clearing.js";
import {
  h, add, C, PX, snap, label, icon, ICON, liveCanvas, everyFrame, push, pop, button, pad2, pad3, de, growColor, resonanceDraw,
} from "./ui.js";
import { tankView } from "./tank.js";

/** Aktionen, die main.js einsetzt (GO, Laborakte, …) */
export const actions = {};

// ---------------------------------------------------------------- Startseite

export function homeScreen() {
  let preview = null;
  const tank = tankView(() => {
    const c = store.state.creature;
    if (!c) return null;
    const v = cachedVitals();
    if (preview != null) {
      const p = Math.min(1, (performance.now() - preview) / 9000);
      return { seed: c.seed, g: p, traits: traitsAt(v, p), vigor: 1, sleepy: false };
    }
    return { seed: c.seed, g: v.g, traits: v.traits, vigor: v.vigor, sleepy: v.health < 0.15 || v.resting };
  });
  // Lange drücken: Zeitraffer, so wächst es bei der jetzigen Pflege
  const tag = h("div.preview.mono", { hidden: true });
  tank.append(tag);
  let press = null;
  tank.addEventListener("pointerdown", () => { press = setTimeout(() => { preview = performance.now(); if (navigator.vibrate) try { navigator.vibrate(10); } catch { /* */ } }, 600); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(e => tank.addEventListener(e, () => clearTimeout(press)));
  tank.addEventListener("contextmenu", e => e.preventDefault());
  everyFrame(tank, () => {
    if (preview == null) { tag.hidden = true; return; }
    const el = performance.now() - preview, p = Math.min(1, el / 9000);
    tag.hidden = false;
    tag.textContent = `ZEITRAFFER // TAG ${pad3(Math.round(p * 60))}`;
    if (el > 9000 + 1800) preview = null;
  }, 10);

  const sheet = h("div.sheet");
  const el = h("div.screen.flush", h("div.home", tank, sheet));
  const render = () => { vit = null; sheet.innerHTML = ""; add(sheet, sheetParts()); };
  render();
  store.listeners.add(render);
  const iv = setInterval(() => { if (el.isConnected) render(); else { clearInterval(iv); store.listeners.delete(render); } }, 10_000);
  return el;
}

let vit = null, vitAt = 0;
function cachedVitals() {
  if (!vit || performance.now() - vitAt > 10_000) { vit = store.vitals(); vitAt = performance.now(); }
  return vit;
}
/** Zeitraffer mit den jetzigen Anteilen */
const traitsAt = (v, g) => traitsFrom(v.shares, g);
const traitsFrom = (s, g) => Traits.from(Math.min(1, 3 * s.s * g), Math.min(1, 3 * s.t * g), Math.min(1, 3 * s.m * g));

function sheetParts() {
  const v = cachedVitals(), c = store.state.creature, demo = store.state.demoOn;
  const head = h("div.head",
    h("div", { style: { minWidth: 0, flex: 1 } },
      h("div.label", { style: { display: "flex", alignItems: "center", gap: "4px" } },
        h("span.muted", `${v.stage} //`), h("span", { style: { width: "6px", height: "6px", background: v.health >= 0.15 ? C.signal : C.dim, display: "inline-block" } }),
        h("span", v.healthLabel), demo ? h("span", { style: { background: C.muted, color: C.bg, padding: "1px 4px", fontSize: "8px" } }, "DEMO") : null),
      h("button.name.display.press", { type: "button", style: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%", textAlign: "left" }, onclick: () => {
        const n = window.prompt("Wie soll dein Wesen heißen?", c?.name || "");
        if (n) store.renameCreature(n);
      } }, (c?.name || "—").toUpperCase())),
    h("div.meta.mono", h("div", `ID ${c ? c.seed : "—"}`), h("div", `TAG ${pad3(v.ageDays)}`), h("div", `STUFE ${pad2(v.stageIndex)}/05`)));
  fitName(head.querySelector(".name"));

  const cell = (title, value, foot, extra = {}) => h(extra.tag || "div", { class: "cell px" + (extra.cls || ""), style: { flex: extra.flex || "1 1 0", maxWidth: extra.max }, type: extra.tag === "button" ? "button" : null, onclick: extra.onclick },
    h("span.label", title), h("span.v.display", value), foot);
  const tr = v.trend, gc = tr > 0.03 ? growColor(Math.min(1, tr)) : tr < -0.03 ? C.danger : C.muted;
  const eta = v.g >= 0.9999 ? "AUSGEWACHSEN" : v.etaDays == null || v.etaDays >= 999 ? "BIS 100 %: ----" : v.etaDays < 1 ? "BIS 100 %: < 1 TAG" : `BIS 100 %: ≈ ${Math.round(v.etaDays)} TAGE`;
  const growth = h("div.cell.px", { style: { flex: "1.4 1 0" } },
    h("div", { style: { display: "flex", justifyContent: "space-between" } }, h("span.label", "WACHSTUM"), h("span.mono.b.tiny", { style: { color: gc } }, tr > 0.03 ? "▲" : tr < -0.03 ? "▼" : "■")),
    h("span.v.display", { style: { color: gc } }, de(v.g * 100, 2) + " %"),
    h("span.mono.b.tiny", { style: { color: gc } }, eta));
  const cells = h("div.statrow",
    cell("SERIE", pad2(Math.min(99, demo ? 7 : store.streak)),
      h("span.mono.tiny" + (v.streakBonus > 0 ? ".b.signal" : ".muted"), v.streakBonus > 0 ? `BONUS +${Math.round(v.streakBonus * 100)} %` : "TAGE AM STÜCK"), { max: "92px" }),
    cell("HEUTE", pad2(Math.min(99, v.todayCount)), h("span.mono.tiny.muted", v.todayCount === 1 ? "ÜBUNG ›" : "ÜBUNGEN ›"),
      { tag: "button", cls: " press", max: "92px", onclick: () => actions.report("history") }),
    growth);

  const gauge = (n, s) => h("div.gauge",
    h("div.top", h("span.label", n), h("span.mono.b", { style: { fontSize: "10px" } }, `${pad2(Math.round(s * 100))} %`)),
    pixelBar(s));
  const gauges = h("div", { style: { display: "flex", flexDirection: "column", gap: "4px" } },
    gauge("TONUS", v.shares.s), gauge("FLEXIBILITÄT", v.shares.t), gauge("RESONANZ", v.shares.m));

  const calm = demo ? 0.78 : store.calm, hrs = demo ? 4 : store.hoursSinceKind("mind");
  const st = calm >= 0.7 ? "RUHIG" : calm >= 0.4 ? "WACH" : calm >= 0.15 ? "UNRUHIG" : "RAUSCHEN";
  const since = hrs >= 999 ? "NOCH KEINE MEDITATION" : hrs < 48 ? `MEDITATION VOR ${pad2(hrs)} H` : `MEDITATION VOR ${Math.floor(hrs / 24)} T`;
  const reso = h("div.reso.px",
    h("div", { style: { display: "flex", gap: "4px", alignItems: "baseline" } }, h("span.label", "RESONANZ"), h("span.mono.b.tiny", `// ${st}`),
      h("span.mono.tiny.muted", { style: { marginLeft: "auto" } }, since)),
    liveCanvas((ctx, W, H, t) => resonanceDraw(ctx, W, H, t, calm), 12, "wave"));

  let note = null;
  if (v.g >= 0.9999) {
    note = h("button.note.px.press", { type: "button", style: { "--bc": growColor(1) }, onclick: () => actions.release() },
      h("span.sq", { style: { background: growColor(1) } }), h("span.label", { style: { fontSize: "11px" } }, "AUSGEWACHSEN"),
      h("span.label", { style: { marginLeft: "auto", fontSize: "11px", color: growColor(1) } }, "FREILASSEN"), icon(ICON.arrow, growColor(1)));
  } else if (store.resting) {
    note = h("div.note.px", { style: { "--bc": C.dim } }, h("span.sq", { style: { background: C.dim } }), h("span.label", "RUHEMODUS"),
      h("span.mono.tiny.muted", "// SCHLÄFT · KEIN WACHSTUM, KEIN ABBAU"));
  }

  const f = store.fatigue(), tired = MUSCLE_IDS.filter(m => (f[m] ?? 0) >= 0.5).length;
  const bar = h("div.bottombar",
    h("button.go.display.pxfill.press", { type: "button", onclick: () => actions.go() }, "GO"),
    h("button.akte.pxfill.press", { type: "button", onclick: () => actions.report("top") },
      h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } }, h("span.label", { style: { fontSize: "11px" } }, "LABORAKTE"), icon(ICON.arrow, C.bg)),
      store.hasBaseline && store.recordDue ? h("span.mono.b.tiny.signal", "REKORDTAG FÄLLIG")
        : h("span.mono.tiny", { style: { opacity: 0.65 } }, `KÖRPER ${pad2(tired)}/${MUSCLE_IDS.length} BELASTET`)),
    h("button.tool.px.press", { type: "button", "aria-label": "Übung wählen", onclick: () => actions.picker() }, icon(ICON.plus, C.fg)),
    h("button.tool.px.press", { type: "button", "aria-label": "Einstellungen", onclick: () => actions.settings() }, icon(ICON.gear, C.fg)));
  return [head, cells, gauges, reso, note, bar];
}

function pixelBar(v) {
  const o = h("div", { style: { height: "8px", padding: "2px", background: C.line, marginTop: "1px" } });
  o.append(h("div", { style: { height: "4px", width: Math.round(Math.max(0, Math.min(1, v)) * 100) + "%", background: C.signal } }));
  return o;
}
/** Langer Name: Schrift verkleinern, bis er passt */
function fitName(el) {
  requestAnimationFrame(() => {
    let s = 38;
    while (s > 20 && el.scrollWidth > el.clientWidth + 1) { s -= 2; el.style.fontSize = s + "px"; }
  });
}

// ---------------------------------------------------------------- Brutstätte

export function eggScreen() {
  const app = document.getElementById("app");
  const M = 14, W = app.clientWidth, H = app.clientHeight;
  const w = Math.ceil(W / PX) + 2 * M, hh = Math.ceil(H / PX) + 2 * M;
  const seeds = clutch();
  let chosen = null, name = "";
  const scene = h("div.clearing");
  const ui = h("div.clearing-ui");
  const el = h("div.screen.flush", scene, ui);
  const m = M * PX;
  const shift = (depth, ix, iy) => [snap(-m + ix * depth * m * 0.9), snap(-m + iy * depth * m * 0.6)];
  const layers = [];
  let eggLayer = null, dust = null;

  setTimeout(() => {
    const pos = seeds.map((_, i) => eggPos(i, w, hh));
    const ls = clearingLayers(w, hh, pos).map(l => l.toCanvas());
    ls.forEach((cv, i) => {
      Object.assign(cv.style, { width: w * PX + "px", height: hh * PX + "px", left: 0, top: 0 });
      scene.append(cv); layers.push([cv, DEPTHS[i]]);
      if (i === 2) {
        dust = liveCanvas((ctx, cw, ch, t) => {
          const B = beam(w, hh), r = new Mulberry32(7);
          for (let k = 0; k < 40; k++) {
            const ty = r.next(), off = r.range(-0.4, 0.4), sp = r.range(0.01, 0.03), ph = r.range(0, 6.28);
            const tt = (ty + t * sp) % 1;
            const cx = B.top[0] + (B.bottom[0] - B.top[0]) * tt, half = (B.wTop + (B.wBottom - B.wTop) * tt) / 2;
            const x = cx + off * half * 2 + Math.sin(t * 0.7 + ph) * 2, y = B.top[1] + (B.bottom[1] - B.top[1]) * tt;
            ctx.fillStyle = `rgba(217,255,235,${0.35 + 0.35 * Math.sin(t * 2 + ph)})`;
            ctx.fillRect(snap(x * PX), snap(y * PX), PX, PX);
          }
        }, 12);
        Object.assign(dust.style, { position: "absolute", width: w * PX + "px", height: hh * PX + "px", pointerEvents: "none" });
        scene.append(dust); layers.push([dust, DEPTHS[2]]);
      }
      if (i === 3) {
        eggLayer = h("div", { style: { position: "absolute", width: w * PX + "px", height: hh * PX + "px" } });
        seeds.forEach((s, k) => {
          const [x, y] = pos[k];
          const cv = eggSprite(s).toCanvas();
          Object.assign(cv.style, { width: "32px", height: "40px", position: "absolute", left: 0, top: 0 });
          const b = h("button.egg", { type: "button", "aria-label": `Ei ${k + 1}`, style: { left: snap((x - 8) * PX) + "px", top: snap((y - 18) * PX) + "px" },
            onclick: () => { chosen = s; name = syllableName(s); renderUI(); } }, cv);
          b._seed = s;
          eggLayer.append(b);
        });
        scene.append(eggLayer); layers.push([eggLayer, DEPTHS[3]]);
      }
    });
    scene.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: "ease-out" });
  }, 40);

  everyFrame(scene, t => {
    const ix = Math.sin(t * 0.35) * 0.15, iy = Math.cos(t * 0.27) * 0.1;
    for (const [node, d] of layers) { const [x, y] = shift(d, ix, iy); node.style.transform = `translate(${x}px,${y}px)`; }
    if (eggLayer) for (const b of eggLayer.children) {
      const sel = b._seed === chosen, k = Math.floor(t * 6) % 4;
      b.style.transform = sel ? `translateX(${k === 0 ? PX : k === 2 ? -PX : 0}px)` : "";
      let mark = b.querySelector(".mark");
      if (sel && !mark) b.append(Object.assign(icon(["#####", ".###.", "..#.."], C.signal), { className: "mark", style: "position:absolute;left:11px;top:-12px" }));
      if (!sel && mark) mark.remove();
    }
  }, 30);

  const renderUI = () => {
    ui.innerHTML = "";
    ui.append(h("div", { style: { padding: "0 16px", pointerEvents: "none" } },
      h("div.display", { style: { fontSize: "30px", color: "#e9f5ee" } }, "BRUTSTÄTTE"),
      h("div.mono", { style: { fontSize: "10px", color: "#9cc6b4", marginTop: "4px" } }, "SEKTOR 7 // SECHS EIER // UNBEKANNTE ART")),
      h("div", { style: { flex: 1, pointerEvents: "none" } }));
    if (chosen == null) {
      ui.append(h("p.mono", { style: { textAlign: "center", color: "#cfe6dc", paddingBottom: "28px", pointerEvents: "none" } }, "Tippe auf ein Ei."));
      return;
    }
    const pal = palette(genome(chosen));
    const sw = [pal.a.hi, pal.a.base, pal.a.sh, pal.b.base, pal.glow.base].map(c => h("span", { style: { width: "12px", height: "12px", background: `rgb(${c[0]},${c[1]},${c[2]})` } }));
    const inp = h("input.textfield.px.display", { value: name, maxlength: "18", autocapitalize: "characters", autocomplete: "off", spellcheck: "false", "aria-label": "Name",
      style: { fontSize: "26px", textTransform: "uppercase" }, oninput: e => { name = e.target.value; }, onkeydown: e => { if (e.key === "Enter") e.target.blur(); } });
    ui.append(h("div.hatch.px",
      h("div", { style: { display: "flex", alignItems: "center", gap: "6px" } }, h("span.label", `EI ${pad2(seeds.indexOf(chosen) + 1)} // SCHEMA`), h("span", { style: { flex: 1 } }), sw),
      inp,
      h("button.btn.fill.display.press", { type: "button", style: { "--c": C.signal, fontSize: "22px", minHeight: "50px", color: "#fff" }, onclick: () => { document.activeElement?.blur(); window.scrollTo(0, 0); store.hatch(chosen, name); actions.base(); } }, "AUSBRÜTEN")));
  };
  renderUI();

  if (!store.state.installSeen && !isStandalone()) setTimeout(() => installInfo(), 900);
  return el;
}

// ---------------------------------------------------------------- Als App hinzufügen

export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; });

export function installInfo() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const close = () => { store.state.installSeen = true; store.save(); el.remove(); };
  const steps = ios
    ? h("ol.steps.small",
      h("li", "Unten in Safari auf ", h("b", "Teilen"), " tippen ", icon(ICON.share, C.fg), " (bei anderen Browsern im Menü)."),
      h("li", h("b", "„Zum Home-Bildschirm“"), " wählen, eventuell erst nach unten scrollen."),
      h("li", h("b", "Hinzufügen"), " tippen. Ab dann startet git push-up wie eine App, ohne Adressleiste."))
    : h("ol.steps.small",
      h("li", "Im Browser-Menü ", h("b", "⋮"), " auf ", h("b", "„App installieren“"), " oder ", h("b", "„Zum Startbildschirm hinzufügen“"), " tippen."),
      h("li", "Bestätigen. Ab dann startet git push-up wie eine App."));
  const el = h("div.modal", { onclick: e => { if (e.target === el) close(); } },
    h("div.card.px",
      h("div.toprow", h("span.display", { style: { fontSize: "24px" } }, "ALS APP HINZUFÜGEN"), h("button.close.press", { type: "button", "aria-label": "Schließen", onclick: close }, icon(ICON.close, C.muted))),
      h("p.small", "git push-up läuft am besten vom Home-Bildschirm aus: Vollbild, schneller Start, wie eine echte App."),
      steps,
      ios ? h("p.tiny.muted", "Am besten gleich jetzt, bevor du ein Ei ausbrütest: Die App auf dem Home-Bildschirm hat ihren eigenen Speicher, getrennt vom Safari-Tab.")
        : h("p.tiny.muted", "Am besten gleich jetzt, bevor du ein Ei ausbrütest."),
      h("p.tiny.muted", "Alle Daten bleiben auf diesem Gerät. Ein Backup in dein eigenes GitHub-Repo kannst du in den Einstellungen einrichten."),
      deferredPrompt ? button("JETZT INSTALLIEREN", async () => { try { deferredPrompt.prompt(); await deferredPrompt.userChoice; } catch { /* */ } deferredPrompt = null; close(); }, { fill: true, color: C.signal }) : null,
      button("VERSTANDEN", close, { fill: !deferredPrompt, color: C.fg })));
  document.getElementById("app").append(el);
}

// ---------------------------------------------------------------- Eingangsuntersuchung (Fitnesslevel)

import { LEVELS } from "./core.js";
export const pensumText = P => `${P.strengthSets} Kraftsätze · ${P.stretchCount}× Dehnen · ${P.neuroMinutes} Min Meditation · ${P.activeDays} Tage`;

export function levelScreen() {
  const c = store.state.creature;
  const opt = id => {
    const L = LEVELS[id];
    return h("button.px.press", { type: "button", style: { display: "block", width: "100%", textAlign: "left", padding: "14px", background: C.panel }, onclick: () => { store.setLevel(id); actions.base(); } },
      h("div.display", { style: { fontSize: "28px" } }, L.label),
      h("div.tiny.muted", { style: { marginTop: "4px" } }, "WOCHENPENSUM: " + pensumText(L.pensum).toUpperCase()));
  };
  return h("div.screen", h("div.stack", { style: { gap: "14px" } },
    h("div", label("EINGANGSUNTERSUCHUNG", ".signal"),
      h("h1.display", { style: { fontSize: "38px", margin: "6px 0 0" } }, "WIE VIELE LIEGESTÜTZE SCHAFFST DU AM STÜCK?")),
    h("p.small.muted", `Damit ${c ? c.name : "dein Wesen"} mit passenden Zielen startet. Saubere Liegestütze, ohne Pause, so wie du sie heute machen würdest.`),
    opt("low"), opt("mid"), opt("high"),
    h("p.tiny.muted", "Dein Wesen wächst auf jedem Level gleich schnell, wenn du dein Wochenpensum schaffst. Die Ziele passen sich danach jede Woche an dich an; ein Rekordtag in den Einstellungen misst es genau. Ändern geht jederzeit in den Einstellungen.")));
}
