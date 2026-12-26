// Bildschirme, die über der Startseite liegen: Übung, Meditation, Übung wählen, Rekordtag, Freilassen.
import { store, EX, MARKERS, CAT_LABEL, CAT_COLOR, muscleLabel } from "./core.js";
import {
  h, C, PX, label, block, button, closeBtn, liveCanvas, pixelStroke, everyFrame, push, pop, replaceTop, flash,
  gong, beep, unlockAudio, keepAwake, pad2, resonanceDraw, addKids,
} from "./ui.js";

const unitWord = ex => ex.unit === "sec" ? "SEKUNDEN HALTEN" + (ex.side ? " PRO SEITE" : "") : "WIEDERHOLUNGEN" + (ex.side ? " PRO SEITE" : "");
const u = ex => ex.unit === "sec" ? " s" : "";

// ---------------------------------------------------------------- Strichfigur

const LIMBS = [[1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [1, 7], [7, 8], [1, 9], [9, 10]];
function stickFigure(ex) {
  const per = ex.unit === "sec" ? 4.2 : 2.4;
  let t0 = null;
  return liveCanvas((ctx, W, H, t) => {
    if (t0 == null) t0 = t;
    const s = W / 240, pt = (x, y) => [x * s, y * s];
    const floor = [];
    for (let x = 10; x <= 230; x += 20) floor.push([pt(x, 152), pt(120 + (x - 120) * 1.6, 165)]);
    pixelStroke(ctx, floor, C.line);
    pixelStroke(ctx, [[pt(6, 152), pt(234, 152)]], C.line2);
    const props = (ex.prop || []).filter(l => l.length === 4).map(l => [pt(l[0], l[1]), pt(l[2], l[3])]);
    ctx.globalAlpha = 0.45; pixelStroke(ctx, props, C.wire, PX * 2); ctx.globalAlpha = 1;
    const ph = ((t - t0) % per) / per;
    let k;
    if (ex.unit === "sec") { const q = ph < 0.2 ? ph / 0.2 : ph < 0.8 ? 1 : 1 - (ph - 0.8) / 0.2; k = (1 - Math.cos(q * Math.PI)) / 2; }
    else k = (1 - Math.cos(ph * 2 * Math.PI)) / 2;
    if (!ex.a || !ex.b || ex.a.length !== 11) return;
    const P = ex.a.map((a, i) => { const b = ex.b[i]; return [(a[0] + (b[0] - a[0]) * k) * s, (a[1] + (b[1] - a[1]) * k) * s]; });
    const body = LIMBS.map(([a, b]) => [P[a], P[b]]);
    const [nx, ny] = P[1], [hx, hy] = P[0], d = Math.max(0.001, Math.hypot(hx - nx, hy - ny));
    const hc = [nx + (hx - nx) / d * 11 * s, ny + (hy - ny) / d * 11 * s], r = 9 * s;
    const head = [Array.from({ length: 25 }, (_, i) => { const a = i / 24 * 2 * Math.PI; return [hc[0] + Math.cos(a) * r, hc[1] + Math.sin(a) * r]; })];
    const col = CAT_COLOR[ex.cat] || C.fg;
    pixelStroke(ctx, body, col, PX * 2);
    pixelStroke(ctx, head, col, PX * 2);
  }, 15, "figure.px");
}

// ---------------------------------------------------------------- Übung

/** Startet eine Übung. onSkip: "passt gerade nicht" (null = einfach schließen) */
export function runExercise(pick, { onSkip, replace = false } = {}) {
  const el = pick.ex.kind === "mind" ? meditationView(pick, onSkip) : exerciseView(pick, onSkip);
  return replace ? replaceTop(el, el._cleanup) : push(el, el._cleanup);
}

function finish(info) { pop(); setTimeout(() => flash(info), 30); }

function exerciseView({ ex, boss }, onSkip) {
  const target = boss ? store.bossTarget(ex) : store.perTime(ex);
  const done = (ok, actual) => {
    store.logResult(ex, target, actual, ok, boss);
    const side = ex.side ? " pro Seite" : "";
    if (boss) {
      const record = store.checkBossRecord(ex, actual);
      finish({ stamp: record ? "NEUER REKORD" : "BOSS BESIEGT", text: `${actual}${u(ex)} ${ex.name}${side}`, partly: false });
    } else {
      finish({
        stamp: ok ? (ex.kind === "stretch" ? "GEWEBE GELÖST" : "PROBE ERFASST") : "TEILPROBE",
        text: ok ? `${target}${u(ex)} ${ex.name}${side}` : `${actual} von ${target}${u(ex)} ${ex.name}`, partly: !ok,
      });
    }
  };
  const col = CAT_COLOR[ex.cat] || C.fg;
  const actions = h("div.stack", { style: { gap: "10px" } });
  const showButtons = () => {
    actions.innerHTML = "";
    if (ex.kind === "stretch") actions.append(button("FERTIG", () => done(true, target), { fill: true, color: col }));
    else if (boss) actions.append(h("div.row", button(`GENAU ${target}`, () => done(true, target), { fill: true, color: C.signal }), button("ANDERE ZAHL", askNumber)));
    else actions.append(h("div.row", button("GESCHAFFT", () => done(true, target), { fill: true, color: C.fg }), button("NICHT GESCHAFFT", askNumber)));
    if (onSkip !== null) actions.append(h("button.linkbtn.press", { type: "button", style: { justifyContent: "center", width: "100%" }, onclick: () => onSkip ? onSkip() : pop() }, "passt gerade nicht"));
  };
  const askNumber = () => {
    const inp = h("input.textfield.px.mono", { type: "number", inputmode: "numeric", min: "0", value: boss ? String(target) : "", placeholder: "0" });
    const save = () => {
      const v = Math.max(0, Math.round(Number(inp.value) || 0));
      done(boss ? v >= target * 0.9 : v >= target, v);
    };
    actions.innerHTML = "";
    actions.append(
      h("p.small.muted", boss ? "Wie viele saubere waren es?" : `Wie ${ex.unit === "sec" ? "lange (Sekunden)" : "viele"} hast du geschafft?`),
      inp, h("div.row", button("ZURÜCK", showButtons), button("SPEICHERN", save, { fill: true, color: C.fg })));
    setTimeout(() => inp.focus(), 50);
  };
  showButtons();

  // Timer für Halteübungen
  let timerRow = null;
  if (ex.unit === "sec") {
    const big = h("span.mono.b", { style: { fontSize: "22px" } }, `${target} s`);
    let end = 0;
    const btn = button("▶ TIMER", () => {
      unlockAudio();
      if (end) { end = 0; btn.textContent = "▶ TIMER"; big.textContent = `${target} s`; return; }
      end = performance.now() + target * 1000; btn.textContent = "■ STOPP";
    }, { color: C.wire });
    btn.style.minWidth = "130px";
    timerRow = h("div.row.px", { style: { alignItems: "center", padding: "8px 12px", background: C.panel } }, big, btn);
    everyFrame(timerRow, () => {
      if (!end) return;
      const left = Math.ceil((end - performance.now()) / 1000);
      if (left <= 0) { end = 0; big.textContent = "ZEIT UM" + (ex.side ? " · SEITE WECHSELN" : ""); btn.textContent = "▶ TIMER"; beep(); return; }
      big.textContent = `${left} s`;
    }, 8);
  }

  return h("div.screen", h("div.stack",
    h("div.toprow",
      h("span.tag", { style: { background: boss ? C.signal : col, color: "#fff" } }, boss ? "BOSS-SATZ" : (CAT_LABEL[ex.cat] || "").toUpperCase()),
      closeBtn(() => pop())),
    h("h1.display", { style: { fontSize: "40px", margin: "0" } }, ex.name.toUpperCase()),
    boss ? h("div.px", { style: { padding: "10px 12px", "--bc": C.signal } },
      h("p.small", "Diesmal richtig: so viele saubere Wiederholungen wie möglich, bis noch etwa zwei gehen würden. Das Ziel ist eine Hausnummer, mehr ist besser.")) : null,
    stickFigure(ex),
    h("div.bigtarget", h("span.n.mono", String(target)), label(unitWord(ex))),
    ex.cue ? h("p.b", ex.cue) : null,
    ex.note ? h("p.small.muted", ex.note) : null,
    h("p.tiny.muted", store.why(ex)),
    timerRow,
    actions));
}

// ---------------------------------------------------------------- Meditation

function meditationView({ ex }, onSkip) {
  const total = 300;
  let start = 0, finished = false;
  const elapsed = () => start ? Math.min(total, (Date.now() - start) / 1000) : 0;
  const state = h("span.label.muted", "BEREIT");
  const time = h("div.mono.b", { style: { fontSize: "46px" } }, "5:00");
  const hint = h("p.mono.muted", { style: { textAlign: "center", fontSize: "13px" } },
    "Hinsetzen, aufrecht, Augen zu. Beim Start klingt ein Gong, nach fünf Minuten wieder.");
  const warn = h("div.px", { style: { padding: "10px 12px", "--bc": C.signal, background: C.panel } },
    h("p.small", h("b", "Bildschirm anlassen. "), "Im Browser kann der Gong ausbleiben, wenn das Handy gesperrt ist. Leg es einfach neben dich, die App hält den Bildschirm wach, soweit der Browser das erlaubt."));
  const ring = liveCanvas((ctx, W, H) => {
    const cx = W / 2, cy = H / 2, r = Math.min(W, H) / 2 - PX * 3, rest = 1 - elapsed() / total;
    const all = [], left = [];
    for (let i = 0; i <= 160; i++) {
      const f = i / 160, a = -Math.PI / 2 + f * 2 * Math.PI, p = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      all.push(p); if (f <= rest) left.push(p);
    }
    pixelStroke(ctx, [all], C.line);
    pixelStroke(ctx, [left], C.mind, PX * 2);
  }, 8);
  ring.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  const wave = liveCanvas((ctx, W, H, t) => resonanceDraw(ctx, W, H, t, start ? 0.4 + 0.6 * elapsed() / total : 0.3, C.mind), 12);
  wave.style.cssText = "position:absolute;left:56px;right:56px;top:calc(50% - 30px);height:40px;width:auto";
  const actions = h("div.stack", { style: { gap: "10px" } });

  const end = complete => {
    if (finished) return;
    finished = true;
    const secs = Math.round(elapsed());
    state.textContent = "ABGESCHLOSSEN";
    if (complete) gong();
    keepAwake.wanted = false; keepAwake(false);
    setTimeout(() => {
      if (secs >= 60) {
        store.logResult(ex, 300, secs, complete);
        finish({ stamp: "RESONANZ", text: `${Math.floor(secs / 60)} Minuten Meditation`, partly: !complete });
      } else pop();
    }, complete ? 3500 : 100);
  };
  const begin = () => {
    unlockAudio(); gong();
    keepAwake.wanted = true; keepAwake(true);
    start = Date.now();
    state.textContent = "SITZEN";
    hint.textContent = "Augen zu. Der Gong holt dich zurück.";
    actions.innerHTML = "";
    actions.append(button("FRÜHER BEENDEN", () => end(false), { color: C.muted }));
  };
  actions.append(button("GONG · START", begin, { fill: true, color: C.mind }));
  if (onSkip !== null) actions.append(h("button.linkbtn.press", { type: "button", style: { justifyContent: "center", width: "100%" }, onclick: () => onSkip ? onSkip() : pop() }, "passt gerade nicht"));

  const el = h("div.screen", h("div.stack", { style: { gap: "18px", minHeight: "100%" } },
    h("div.toprow", label("RESONANZ · GEIST", ".mind"), closeBtn(() => { finished = true; pop(); })),
    h("h1.display", { style: { fontSize: "42px", margin: 0 } }, "MEDITATION"),
    h("div", { style: { position: "relative", aspectRatio: "1", margin: "0 8px" } }, ring, wave,
      h("div", { style: { position: "absolute", left: 0, right: 0, top: "calc(50% + 20px)", textAlign: "center" } }, time, state)),
    hint, warn, actions));
  el.querySelector(".mind").style.color = C.mind;
  everyFrame(el, () => {
    const left = Math.ceil(total - elapsed());
    time.textContent = `${Math.floor(left / 60)}:${pad2(left % 60)}`;
    if (start && !finished && elapsed() >= total) end(true);
  }, 4);
  el._cleanup = () => { finished = true; keepAwake.wanted = false; keepAwake(false); };
  return el;
}

// ---------------------------------------------------------------- Übung wählen (+)

export function pickerView() {
  const section = (title, kind, acc) => block(title, { accent: acc },
    ...store.pool.filter(e => e.kind === kind).map(ex => h("button.list-row.press", { type: "button", onclick: () => runExercise({ ex, boss: false }, { onSkip: null, replace: true }) },
      h("span.dot", { style: { background: CAT_COLOR[ex.cat] } }),
      h("span", { style: { flex: 1 } }, h("div", { style: { fontSize: "13px" } }, ex.name),
        h("div.tiny.muted", ex.kind === "strength" ? ex.primary.map(muscleLabel).join(" · ") : ex.kind === "stretch" ? "entlastet " + ex.relieves.map(muscleLabel).join(", ") : "5 Minuten Stille")),
      h("span.mono", { style: { fontSize: "12px" } }, ex.kind === "mind" ? "5 MIN" : `${store.perTime(ex)}${u(ex)}${ex.side ? "/S" : ""}`))));
  return h("div.screen",
    h("div.toprow", { style: { marginBottom: "12px" } },
      h("div", h("div.display", { style: { fontSize: "24px" } }, "ÜBUNG WÄHLEN"), label("ANTIPPEN UND SOFORT LOSLEGEN", ".dim")),
      closeBtn(() => pop())),
    section("KRAFT", "strength", C.signal), section("DEHNEN", "stretch", C.wire), section("GEIST", "mind", C.mind));
}

// ---------------------------------------------------------------- Rekordtag

export function recordView() {
  const el = h("div.screen");
  let current = null, tStart = 0;
  const render = () => {
    const p = store.state.trainer.pending;
    el.innerHTML = "";
    const n = MARKERS.filter(m => p[m.id] != null).length;
    addKids(el, 
      h("div.toprow", { style: { marginBottom: "12px" } }, h("button.linkbtn.press", { type: "button", onclick: () => pop() }, "← ZURÜCK"),
        h("span.mono.b", { style: { color: C.wire, letterSpacing: ".1em" } }, "REKORDTAG")),
      h("p.small.muted", { style: { marginBottom: "14px" } }, "Fünf kurze Tests, jeder so viel wie sauber geht. Daraus rechnet das Labor deine Ziele. Zwischen den Tests ruhig ein paar Minuten Pause."),
      block("TESTS", { trailing: `${n}/${MARKERS.length}`, accent: C.signal },
        ...MARKERS.map(m => {
          const old = store.state.trainer.baseline?.[m.id], now = p[m.id];
          return h("button.list-row.press", { type: "button", onclick: () => { current = m; tStart = 0; render(); } },
            h("span.dot", { style: { background: now != null ? C.fg : C.line } }),
            h("span", { style: { flex: 1 } }, m.label, h("div.tiny.muted", old != null ? `Bisher ${old}${m.unit === "sec" ? " s" : ""}` : "noch kein Wert")),
            h("span.mono.b", { style: { color: now != null ? (old != null && now > old ? C.signal : C.fg) : C.dim } },
              now != null ? `✓ ${now}${old != null && now > old ? " NEU!" : ""}` : "offen"));
        })),
      current ? testPanel(current) : null,
      n > 0 ? button(n < MARKERS.length ? `MIT ${n}/${MARKERS.length} TESTS ABSCHLIESSEN` : "REKORDTAG ABSCHLIESSEN", () => {
        store.finishRecordDay(); pop(); setTimeout(() => flash({ stamp: "BASELINE", text: "Neue Ziele sind berechnet.", partly: false }), 30);
      }, { fill: true, color: C.signal }) : null);
  };
  const testPanel = m => {
    const inp = h("input.textfield.px.mono", { type: "number", inputmode: "numeric", min: "0", placeholder: m.unit === "sec" ? "Sekunden" : "Wiederholungen" });
    let row = null;
    if (m.unit === "sec") {
      const shown = h("span.mono.b", { style: { fontSize: "22px" } }, "0 s");
      const b = button("▶ STOPPUHR", () => {
        if (tStart) { inp.value = String(Math.round((performance.now() - tStart) / 1000)); tStart = 0; b.textContent = "▶ STOPPUHR"; return; }
        tStart = performance.now(); b.textContent = "■ STOPP";
      }, { color: C.wire });
      row = h("div.row", { style: { alignItems: "center" } }, shown, b);
      everyFrame(row, () => { if (tStart) shown.textContent = Math.floor((performance.now() - tStart) / 1000) + " s"; }, 8);
    }
    return block(m.label.toUpperCase(), { accent: C.wire },
      h("p.small", { style: { marginBottom: "10px" } }, m.how), row, h("div", { style: { height: "10px" } }), inp, h("div", { style: { height: "10px" } }),
      button("SPEICHERN", () => {
        const v = Math.round(Number(inp.value) || 0);
        if (v <= 0) return;
        store.saveTest(m, v);
        const next = MARKERS.find(x => store.state.trainer.pending[x.id] == null);
        current = next || null;
        render();
      }, { fill: true, color: C.fg }));
  };
  render();
  return el;
}

// ---------------------------------------------------------------- Freilassen

export function releaseView(onReleased) {
  const c = store.state.creature, v = store.vitals();
  return h("div.screen", h("div.stack",
    h("div.toprow", label("AUSGEWACHSEN"), closeBtn(() => pop())),
    h("h1.display", { style: { fontSize: "40px", margin: 0 } }, `${(c?.name || "").toUpperCase()} FREILASSEN?`),
    h("p", `${c?.name} ist ausgewachsen: ${v.ageDays} Tage, Tonus ${Math.round(v.shares.s * 100)} %, Flexibilität ${Math.round(v.shares.t * 100)} %, Resonanz ${Math.round(v.shares.m * 100)} %.`),
    h("p.muted.small", "Freigelassen kommt es ins Archiv in der Laborakte, so wie es jetzt aussieht. Danach wählst du ein neues Ei. Dein Protokoll und deine Ziele bleiben."),
    h("p.muted.small", "Du kannst es auch einfach weiter behalten, es bleibt dann ausgewachsen."),
    button("FREILASSEN", () => { store.releaseCreature(); onReleased(); }, { fill: true, color: growGreen }),
    button("NOCH BEHALTEN", () => pop())));
}
const growGreen = "#1f9a3e";
