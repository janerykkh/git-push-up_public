// Laborakte: Wochenpensum, Pflege, drehendes Körpermodell, Gewebeanalyse, Messwerte, Ziele, Verlauf, Archiv.
import { store, EX, MUSCLES, MUSCLE_IDS, muscleLabel, CAT_LABEL, CAT_COLOR, startOfDay } from "./core.js";
import { h, C, PX, label, block, segBar, button, closeBtn, liveCanvas, pixelStroke, pop, pad2, resonanceDraw, addKids } from "./ui.js";
import { runExercise } from "./views.js";
import { creatureStill } from "./tank.js";

const pct = v => Math.round(Math.min(1, v) * 100) + " %";
const u = ex => ex?.unit === "sec" ? " s" : "";
const GROUPS = [
  ["OBERKÖRPER", ["chest", "frontDelt", "rearDelt", "upperBack", "lats", "biceps", "triceps"]],
  ["RUMPF", ["abs", "obliques", "lowerBack"]],
  ["BEINE", ["glutes", "quads", "hamstrings", "adductors", "calves"]],
];
const PERIODS = [["day", "TAG"], ["week", "WOCHE"], ["month", "MONAT"], ["year", "JAHR"]];

export function reportView(jump = "top") {
  let selected = null;
  if (jump === "history") { store.state.period = "day"; }
  const el = h("div.screen");
  const scanBox = bodyScan(() => selected, m => { selected = selected === m ? null : m; render(true); });
  const run = ex => runExercise({ ex, boss: false }, { onSkip: null });

  const render = (keepScroll = false) => {
    const top = el.scrollTop;
    const f = store.fatigue(), bio = store.biomarkers();
    el.innerHTML = "";
    addKids(el, 
      h("div.toprow", { style: { marginBottom: "14px" } },
        h("div", h("div.display", { style: { fontSize: "26px", letterSpacing: ".08em" } }, "LABORAKTE"), label("MESSWERTE · KÖRPER · VERLAUF", ".dim")),
        closeBtn(() => pop())),
      weekly(bio), care(),
      h("div#scanTop"),
      scanBox,
      selected ? muscleInfo(selected, f) : null,
      tissue(f),
      tabs(), ...stats(),
      store.state.archive.length ? block("ARCHIV", { trailing: `${store.state.archive.length} FREIGELASSEN` }, archive()) : null,
      h("p.label.dim", { style: { textAlign: "center", marginTop: "8px" } }, "LABOR-PROTOKOLL · ALLE DATEN BLEIBEN AUF DIESEM GERÄT"));
    if (keepScroll) el.scrollTop = top;
  };

  const muscleInfo = (m, f) => {
    const v = f[m] ?? 0, hrs = store.hoursToRecover(m, v);
    const hitters = store.strengthPool.filter(e => (e.muscles[m] ?? 0) > 0).sort((a, b) => b.muscles[m] - a.muscles[m]);
    const stretch = store.pool.find(e => e.relieves.includes(m)), best = store.best(m);
    const parts = hitters.map(e => `${e.name} (${e.muscles[m] >= 1 ? "Haupt" : e.muscles[m] >= 0.5 ? "Neben" : "hilft mit"})`);
    const txt = (parts.length ? "Trainiert durch: " + parts.join(", ") + "." : "Keine Kraftübung im Pool trifft diesen Muskel.") + ` Volle Erholung dauert etwa ${MUSCLES[m][1]} h.`;
    return h("div.block.px", { style: { "--bc": C.signal } },
      h("div.toprow", h("span.display", { style: { fontSize: "22px", color: C.signal } }, muscleLabel(m).toUpperCase()), closeBtn(() => { selected = null; render(true); })),
      h("div", { style: { display: "flex", alignItems: "baseline", gap: "10px", margin: "4px 0 8px" } },
        h("span.mono.b", { style: { fontSize: "34px" } }, pct(v)), label(hrs > 0 ? `BELASTET · ERHOLT IN CA. ${hrs} H` : "ERHOLT · BEREIT")),
      segBar(v, 24, C.fg),
      h("p.small.muted", { style: { margin: "10px 0" } }, txt),
      h("div.row", best ? button("KRAFT: " + best.name.toUpperCase(), () => run(best), { fill: true, color: C.fg }) : null,
        stretch ? button("DEHNEN", () => run(stretch), { fill: true, color: CAT_COLOR.dehnen }) : null));
  };

  const tissue = f => block("GEWEBEANALYSE", { trailing: "BELASTUNG JETZT", accent: C.signal },
    ...GROUPS.map(([g, ms]) => [
      h("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "8px" } }, label(g), h("span.mono.b.small", pct(ms.reduce((a, m) => a + Math.min(1, f[m] ?? 0), 0) / ms.length))),
      ...ms.map(m => {
        const v = f[m] ?? 0, hrs = store.hoursToRecover(m, v);
        return h("button.press", { type: "button", style: { display: "block", width: "100%", textAlign: "left", padding: "6px 0" }, onclick: () => { selected = selected === m ? null : m; render(true); el.querySelector("#scanTop")?.scrollIntoView({ behavior: "smooth" }); } },
          h("div", { style: { display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "3px", color: selected === m ? C.signal : C.fg } },
            h("span", muscleLabel(m)), h("span.mono.muted.tiny", hrs > 0 ? `${pct(v)} · ${hrs} H` : pct(v))),
          segBar(v, 22, selected === m ? C.signal : C.wire, 4));
      })]));

  const tabs = () => h("div.tabs", { id: "verlaufTabs" }, ...PERIODS.map(([p, l]) => h("button" + (store.state.period === p ? ".on" : ""), { type: "button", onclick: () => { store.state.period = p; store.save(); render(true); } }, l)));

  const stats = () => {
    const p = store.state.period, s = store.periodStart(p), entries = store.state.log.filter(l => l.ts >= s);
    const kind = l => EX[l.ex]?.kind;
    const strength = entries.filter(l => !l.test && kind(l) === "strength");
    const doneN = strength.filter(l => l.done).length;
    const reps = Math.round(entries.filter(l => kind(l) === "strength").reduce((a, l) => a + store.units(l), 0));
    const med = Math.floor(entries.filter(l => kind(l) === "mind").reduce((a, l) => a + l.actual, 0) / 60);
    const days = new Set(entries.map(l => startOfDay(l.ts))).size;
    const kpi = (v, l) => h("div", h("div.v.mono", v), label(l));
    const cats = Object.keys(CAT_LABEL).map(c => [c, entries.filter(l => l.cat === c).length]);
    const cmax = Math.max(1, ...cats.map(c => c[1]));
    const recent = entries.slice(-40).reverse();
    const T = store.state.trainer;
    return [
      block("MESSWERTE", {},
        h("div.kpis", kpi(entries.length, "PROBEN"), kpi(strength.length ? Math.round(doneN / strength.length * 100) + "%" : "–", "GESCHAFFT"), kpi(reps, "WDH.*"),
          kpi(entries.filter(l => kind(l) === "stretch").length, "DEHNEN"), kpi(med, "MIN. GEIST"), kpi(days, "TAGE AKTIV")),
        h("p.tiny.dim", { style: { marginTop: "10px" } }, "* Halteübungen: 1 Wdh. pro 3 s · Übungen pro Seite zählen doppelt")),
      block(p === "day" ? "AKTIVITÄT NACH UHRZEIT" : p === "year" ? "PROBEN PRO MONAT" : "PROBEN PRO TAG", {}, chart(entries, p, s)),
      block("KATEGORIEN", { accent: C.signal }, ...cats.map(([c, n]) => h("div", { style: { display: "flex", alignItems: "center", gap: "10px", margin: "4px 0" } },
        h("span.label", { style: { width: "74px" } }, CAT_LABEL[c].toUpperCase()), h("div", { style: { flex: 1 } }, segBar(n / cmax, 22, CAT_COLOR[c])),
        h("span.mono.small.muted", { style: { width: "28px", textAlign: "right" } }, n)))),
      block("ZIELE & REKORDE", { accent: C.signal, trailing: store.hasBaseline ? `Anpassung in ${store.nextReviewDays} T\nRekordtag in ${store.daysToRecord} T` : "Noch kein Rekordtag" },
        ...store.pool.filter(e => e.kind !== "mind").map(ex => {
          const all = store.state.log.filter(l => l.ex === ex.id && !l.test);
          const rate = all.length ? Math.round(all.filter(l => l.done).length / all.length * 100) + "% geschafft" : "noch nicht gemacht";
          const ch = T.targets[ex.id]?.change ?? 0, rec = T.baseline?.[ex.id];
          return h("button.list-row.press", { type: "button", onclick: () => run(ex) },
            h("span.dot", { style: { background: CAT_COLOR[ex.cat] } }),
            h("span", { style: { flex: 1 } }, h("div", { style: { fontSize: "13px" } }, ex.name),
              h("div.tiny.muted", `${all.length}× · ${rate}`, rec != null ? h("span.signal", ` · Rekord ${rec}${u(ex)}`) : null)),
            h("span.mono", { style: { fontSize: "12px" } }, `${store.perTime(ex)}${u(ex)}${ex.side ? "/S" : ""}`,
              ch > 0 ? h("span", ` ▲${ch}`) : ch < 0 ? h("span.signal", ` ▼${-ch}`) : null));
        })),
      block("VERLAUF", { id: "verlauf" }, recent.length ? recent.map(logRow)
        : h("p.small.muted", `Noch keine Proben ${p === "day" ? "heute" : "in diesem Zeitraum"}.`)),
    ];
  };

  render();
  const onChange = () => { if (!el.isConnected) { store.listeners.delete(onChange); return; } render(true); };
  store.listeners.add(onChange);
  if (jump === "history") setTimeout(() => el.querySelector("#verlaufTabs")?.scrollIntoView({ block: "start" }), 60);
  if (jump === "muscle") setTimeout(() => el.querySelector("#scanTop")?.scrollIntoView({ block: "start" }), 60);
  return el;
}

function weekly(b) {
  const TARGETS = store.pensum;
  const row = (name, v, t, unit) => h("div", { style: { margin: "6px 0" } },
    h("div", { style: { display: "flex", justifyContent: "space-between", marginBottom: "3px" } }, label(name),
      h("span.mono.small" + (v >= t ? ".b.signal" : ""), `${Math.min(v, 999)}/${t}${unit}${v >= t ? " ✓" : ""}`)),
    segBar(v / t, t, v >= t ? C.signal : C.fg, 5));
  return block("WOCHENPENSUM", { trailing: "LETZTE 7 TAGE · JE ZIEL +BONUS", accent: C.signal },
    row("KRAFTSÄTZE", b.strengthSets, TARGETS.strengthSets, ""), row("DEHNEN", b.stretchCount, TARGETS.stretchCount, ""),
    row("MEDITATION", b.neuroMinutes, TARGETS.neuroMinutes, " MIN"), row("AKTIVE TAGE", b.activeDays, TARGETS.activeDays, ""));
}

function care() {
  const pts = store.carePoints(14), max = Math.max(3, ...pts.map(p => p ?? 0));
  const bars = h("div.chart", { style: { height: "48px" } }, ...pts.map(p => h("i", { style: { height: p == null ? "2px" : Math.max(2, Math.round(p / max * 24) * 2) + "px", background: p == null ? C.line : p > 0 ? C.fg : C.dim } })));
  const days = ["SO", "MO", "DI", "MI", "DO", "FR", "SA"];
  const lab = h("div.chart-labels.mono.tiny.muted", ...pts.map((_, i) => h("span", { style: { flex: 1, textAlign: "center" } }, i % 2 === 1 ? days[new Date(Date.now() - (13 - i) * 86400000).getDay()] : "")));
  return block("PFLEGE", { trailing: "14 TAGE" }, bars, lab);
}

function chart(entries, p, start) {
  const d0 = new Date(start);
  let n, lab, idx;
  if (p === "day") { n = 24; lab = i => String(i); idx = l => new Date(l.ts).getHours(); }
  else if (p === "week") { n = 7; lab = i => ["MO", "DI", "MI", "DO", "FR", "SA", "SO"][i]; idx = l => Math.round((startOfDay(l.ts) - start) / 86400000); }
  else if (p === "month") { n = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate(); lab = i => String(i + 1); idx = l => new Date(l.ts).getDate() - 1; }
  else { n = 12; lab = i => ["JAN", "FEB", "MÄR", "APR", "MAI", "JUN", "JUL", "AUG", "SEP", "OKT", "NOV", "DEZ"][i]; idx = l => new Date(l.ts).getMonth(); }
  const counts = Array(n).fill(0);
  for (const l of entries) { const i = idx(l); if (i >= 0 && i < n) counts[i]++; }
  const max = Math.max(1, ...counts), every = p === "day" ? 6 : p === "week" ? 1 : p === "month" ? 7 : 2;
  return h("div",
    h("div.chart", ...counts.map(c => h("i", { style: { height: Math.round(c / max * 58) * 2 + "px" } }))),
    h("div.chart-labels.mono.tiny.muted", ...counts.map((_, i) => h("span", { style: { flex: 1, textAlign: "left", overflow: "visible", whiteSpace: "nowrap" } }, i % every === 0 ? lab(i) : ""))),
    h("div.tiny.dim", { style: { textAlign: "right" } }, `MAX ${max}`));
}

function logRow(l) {
  const ex = EX[l.ex];
  const d = new Date(l.ts), today = startOfDay() === startOfDay(l.ts);
  const time = (today ? "heute " : d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }) + " ") + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  let right;
  if (l.test) right = h("span.b.signal", `REKORD ${l.actual}${u(ex)}`);
  else if (l.boss) right = h("span.b.signal", `BOSS ${l.actual}${u(ex)}`);
  else if (ex?.kind === "mind") right = h("span", { style: { color: C.mind } }, `${Math.floor(l.actual / 60)} MIN`);
  else if (l.manual) right = h("span", { style: { color: C.wire } }, `+ ${l.actual}${u(ex)}`);
  else if (l.done) right = h("span", `✓ ${l.target}${u(ex)}`);
  else right = h("span.muted", `${l.actual} / ${l.target}${u(ex)}`);
  return h("div.list-row", h("span.dot", { style: { background: CAT_COLOR[l.cat] || C.muted } }),
    h("span", { style: { flex: 1 } }, h("div", { style: { fontSize: "13px" } }, ex?.name || l.ex), h("div.tiny.muted", time)),
    h("span.mono", { style: { fontSize: "12px" } }, right));
}

function archive() {
  return h("div.archive", ...store.state.archive.slice().reverse().map(a => h("div",
    (() => { const c = creatureStill(a.seed, a.shareS, a.shareT, a.shareM); c.className = "px"; return c; })(),
    h("div.mono.b.small", { style: { marginTop: "4px" } }, a.name.toUpperCase()),
    h("div.tiny.muted", `${a.days} TAGE · ${new Date(a.released).toLocaleDateString("de-DE")}`))));
}

// ---------------------------------------------------------------- Körpermodell

const RAW = [
  [null, 0, 32, 0, 15, 18, 16, false], [null, 0, 55, 0, 7, 8, 7, false],
  [null, 56, 160, 0, 6, 21, 6, true], [null, 59, 190, 0, 5, 7, 4, true],
  [null, 0, 182, 0, 25, 11, 15, false],
  [null, 13, 305, 3, 8, 29, 8, true], [null, 14, 342, 7, 7, 4, 13, true],
  ["chest", 16, 94, 15, 15, 12, 7, true], ["frontDelt", 36, 79, 6, 10, 11, 9, true], ["rearDelt", 36, 79, -7, 10, 11, 8, true],
  ["biceps", 48, 118, 5, 7, 18, 6, true], ["triceps", 48, 118, -5, 7, 18, 6, true],
  ["abs", 0, 140, 16, 12, 31, 6, false], ["obliques", 22, 143, 10, 7, 22, 8, true],
  ["upperBack", 0, 88, -14, 25, 22, 8, false], ["lats", 20, 126, -12, 11, 24, 8, true], ["lowerBack", 0, 152, -15, 12, 17, 6, false],
  ["glutes", 12, 190, -12, 13, 15, 10, true], ["quads", 13, 233, 6, 12, 37, 10, true], ["hamstrings", 13, 244, -6, 11, 31, 9, true],
  ["calves", 13, 302, -6, 9, 25, 8, true], ["adductors", 6, 224, 1, 6, 27, 7, true],
];
const PARTS = RAW.flatMap(p => {
  const a = { m: p[0], c: [p[1], p[2], p[3]], r: [p[4], p[5], p[6]] };
  return p[7] ? [a, { m: p[0], c: [-p[1], p[2], p[3]], r: a.r }] : [a];
});
const RINGS = (() => {
  const seg = 14, rs = [];
  for (const lat of [-0.55, 0, 0.55]) {
    const y = Math.sin(lat * Math.PI / 2), rr = Math.cos(lat * Math.PI / 2);
    rs.push(Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * 2 * Math.PI; return [Math.cos(a) * rr, y, Math.sin(a) * rr]; }));
  }
  for (let k = 0; k < 3; k++) {
    const lon = k / 3 * Math.PI;
    rs.push(Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * 2 * Math.PI; return [Math.cos(a) * Math.cos(lon), Math.sin(a), Math.cos(a) * Math.sin(lon)]; }));
  }
  return rs;
})();
const TC = Math.cos(0.18), TS = Math.sin(0.18);
function project(p, ang, sc, cx, cy) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const x = p[0] * ca + p[2] * sa, z = -p[0] * sa + p[2] * ca, y = p[1] - 185;
  const y2 = y * TC - z * TS, z2 = y * TS + z * TC, f = 700 / (700 - z2 * 1.2);
  return [cx + x * sc * f, cy + y2 * sc * f, z2];
}
const frame = (W, H) => [Math.min(W / 260, H / 400), W / 2, H * 0.5];
function style(p, f, sel) {
  if (!p.m) return [C.wire, 0.2, 0];
  if (p.m === sel) return [C.signal, 0.95, 1];
  const r = Math.min(1, f[p.m] ?? 0);
  if (r <= 0.02) return [C.wire, 0.34, 0];
  const k = Math.min(1, 0.3 + r);
  return [`rgb(${Math.round(17 + 196 * k)},${Math.round(128 - 33 * k)},${Math.round(111 - 71 * k)})`, 0.45 + 0.5 * r, r];
}

function bodyScan(getSel, onPick) {
  let drag = 0, base = null, sx = 0, sy = 0, moved = false, f = store.fatigue(), fAt = 0;
  const t0 = performance.now() / 1000;
  const angle = () => -0.5 + (performance.now() / 1000 - t0) * 0.32 + drag;
  const rot = h("span.mono.tiny.muted");
  const cv = liveCanvas((ctx, W, H, t) => {
    if (t - fAt > 30) { f = store.fatigue(); fAt = t; }
    const ang = angle(), [sc, cx, cy] = frame(W, H), sel = getSel();
    const grid = [];
    for (let i = -4; i <= 4; i++) {
      const d = i * 25;
      for (const [a, b] of [[[d, 350, -100], [d, 350, 100]], [[-100, 350, d], [100, 350, d]]]) {
        const p = project(a, ang, sc, cx, cy), q = project(b, ang, sc, cx, cy);
        grid.push([[p[0], p[1]], [q[0], q[1]]]);
      }
    }
    ctx.globalAlpha = 0.14; pixelStroke(ctx, grid, C.wire); ctx.globalAlpha = 1;
    const sorted = PARTS.map(p => [p, project(p.c, ang, sc, cx, cy)[2]]).sort((a, b) => a[1] - b[1]);
    for (const [p, zc] of sorted) {
      const [col, alpha, glow] = style(p, f, sel);
      const back = [], front = [];
      for (const ring of RINGS) {
        let cur = null, curF = null;
        for (const uu of ring) {
          const q = project([p.c[0] + uu[0] * p.r[0], p.c[1] + uu[1] * p.r[1], p.c[2] + uu[2] * p.r[2]], ang, sc, cx, cy);
          const isF = q[2] > zc - 0.5;
          if (isF !== curF || !cur) { cur = [[q[0], q[1]]]; (isF ? front : back).push(cur); curF = isF; } else cur.push([q[0], q[1]]);
        }
      }
      ctx.globalAlpha = alpha * 0.3; pixelStroke(ctx, back, col);
      ctx.globalAlpha = alpha; pixelStroke(ctx, front, col, glow > 0.5 ? PX * 2 : PX);
      ctx.globalAlpha = 1;
    }
    const deg = ((Math.round(ang * 180 / Math.PI) % 360) + 360) % 360;
    rot.textContent = `ROT ${String(deg).padStart(3, "0")}°`;
  }, 15);
  const calm = store.calm;
  const wave = liveCanvas((ctx, W, H, t) => resonanceDraw(ctx, W, H, t, calm, C.mind), 12);
  wave.style.cssText = "width:110px;height:16px;display:block";
  const box = h("div.scan.px", cv,
    h("div.ov", { style: { left: 0, top: 0 } }, label("KÖRPERSCAN"), h("div.tiny.muted", "WISCHEN DREHT · TIPPEN WÄHLT")),
    h("div.ov", { style: { right: 0, top: 0, textAlign: "right" } }, h("span.label", { style: { color: C.mind } }, "RESONANZ"), wave),
    h("div.ov", { style: { right: 0, bottom: 0 } }, rot),
    h("div.ov", { style: { left: 0, bottom: 0 } }, h("span.tiny.muted", "■ ", h("span", { style: { color: "rgb(213,95,40)" } }, "■"), " BELASTET")));
  box.style.marginBottom = "14px";
  box.addEventListener("pointerdown", e => { sx = e.clientX; sy = e.clientY; base = drag; moved = false; });
  box.addEventListener("pointermove", e => {
    if (base == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) moved = true;
    if (!moved && Math.abs(dy) > 8) { base = null; return; }
    if (moved) drag = base + dx * 0.012;
  });
  box.addEventListener("pointerup", e => {
    if (base != null && !moved) {
      const r = cv.getBoundingClientRect(), m = pick(e.clientX - r.left, e.clientY - r.top, r.width, r.height, angle());
      if (m) onPick(m);
    }
    base = null;
  });
  box.addEventListener("pointercancel", () => { base = null; });
  return box;
}

function pick(x, y, W, H, ang) {
  const [sc, cx, cy] = frame(W, H);
  let best = null;
  for (const p of PARTS) {
    if (!p.m) continue;
    const c = project(p.c, ang, sc, cx, cy), rx = Math.max(p.r[0], p.r[2]) * sc + 6, ry = p.r[1] * sc + 6;
    const d = ((x - c[0]) / rx) ** 2 + ((y - c[1]) / ry) ** 2;
    if (d > 1) continue;
    if (!best || c[2] > best.z + 4 || (Math.abs(c[2] - best.z) <= 4 && d < best.d)) best = { m: p.m, z: c[2], d };
  }
  return best?.m ?? null;
}
