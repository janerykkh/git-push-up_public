// Kern der Web-App: Datenmodell, Speicher, Trainer, Übungswahl, Wachstum des Wesens, Backup.
// Übertragen aus der iPhone-App (Swift). Gleiches Datenformat, damit das GitHub-Backup zwischen beiden passt.
import { EXERCISES, MARKERS } from "./data.js";
import { Mulberry32, Traits, clamp, smoothstep } from "./gen.js";

export const hourMs = 3_600_000, dayMs = 86_400_000;
export const now = () => Date.now();

// ---------------------------------------------------------------- Muskeln, Übungen

export const MUSCLES = {
  chest: ["Brust", 48], frontDelt: ["Schulter vorne", 36], rearDelt: ["Schulter hinten", 36],
  biceps: ["Bizeps", 36], triceps: ["Trizeps", 36], upperBack: ["Oberer Rücken", 48], lats: ["Latissimus", 48],
  abs: ["Bauch", 24], obliques: ["Seitlicher Bauch", 24], lowerBack: ["Unterer Rücken", 36], glutes: ["Po", 48],
  quads: ["Oberschenkel vorne", 48], hamstrings: ["Oberschenkel hinten", 48], calves: ["Waden", 30], adductors: ["Adduktoren", 48],
};
export const MUSCLE_IDS = Object.keys(MUSCLES);
export const muscleLabel = m => MUSCLES[m][0];
const recoveryHours = m => MUSCLES[m][1];

export const CAT_LABEL = { beine: "Beine", druecken: "Drücken", ziehen: "Ziehen", rumpf: "Rumpf", dehnen: "Dehnen", geist: "Geist" };
export const CAT_COLOR = { beine: "#181818", druecken: "#f04e23", ziehen: "#3e464d", rumpf: "#8c8c88", dehnen: "#5f8a84", geist: "#5b6190" };

const MODEL = { workFraction: 0.6, fullEffort: 1.8, recordEveryDays: 28, secondsPerRep: 3 };

for (const e of EXERCISES) {
  e.kind = e.cat === "dehnen" ? "stretch" : e.cat === "geist" ? "mind" : "strength";
  e.muscles = e.muscles || {};
  e.relieves = e.relieves || [];
  e.prop = e.prop || [];
  const vals = Object.values(e.muscles);
  const top = vals.length ? Math.max(...vals) : 1;
  e.primary = Object.keys(e.muscles).filter(m => e.muscles[m] >= top - 0.001).sort();
}
export const EX = Object.fromEntries(EXERCISES.map(e => [e.id, e]));
export { EXERCISES, MARKERS };

// ---------------------------------------------------------------- Speicher

const KEY = "gpu-state-v3";
const TOKEN_KEY = "gpu-token";

export function newId() {
  return Date.now().toString(36) + Math.floor(Math.random() * 2 ** 32).toString(36);
}

function defaults() {
  return {
    log: [], deleted: [], trainer: { baseline: null, baselineDate: 0, pending: {}, targets: {}, updated: 0 },
    lastCat: null, lastEx: null, period: "day", backupRepo: "", lastBackup: 0, muscleScale: {}, protein: [],
    creature: null, rests: [], archive: [],
    demoOn: false, demoG: 0.85, demoS: 0.4, demoT: 0.25, demoM: 0.35, installSeen: false, level: null,
  };
}

const extend = (o, src) => Object.defineProperties(o, Object.getOwnPropertyDescriptors(src));

export const store = {
  state: defaults(),
  skipped: {},
  listeners: new Set(),

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.state = Object.assign(defaults(), JSON.parse(raw));
      this.state.trainer = Object.assign(defaults().trainer, this.state.trainer || {});
    } catch { /* leer anfangen */ }
  },
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* voll oder gesperrt */ }
    this.listeners.forEach(f => f());
  },
  saveTrainer() { this.state.trainer.updated = now(); this.save(); },
  get token() { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } },
  set token(v) { try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch {} },

  get pool() { return EXERCISES.filter(e => !e.retired && !e.equipment); },
  get strengthPool() { return this.pool.filter(e => e.kind === "strength"); },

  logResult(ex, target, actual, done, boss = false) {
    const before = this.fatigue();
    if (!boss) this.calibrate(ex, target, actual, done, before);
    this.state.log.push({ id: newId(), ex: ex.id, cat: ex.cat, target, actual, done, ts: now(), ...(boss ? { boss: true } : {}) });
    this.state.lastCat = ex.cat;
    this.state.lastEx = ex.id;
    this.skipped = {};
    this.save();
    this.autoBackup();
  },

  // ------------------------------------------------------------ Trainer: Maximum und Ziele

  markerValue(id) {
    const b = this.state.trainer.baseline;
    if (b && b[id] != null) return b[id];
    return (MARKERS.find(m => m.id === id) || { fallback: 10 }).fallback * level().scale;
  },
  get pensum() { return level().pensum; },
  /** Level setzen; ohne Rekordtag werden die Ziele daraus neu berechnet */
  setLevel(id) {
    this.state.level = id;
    if (!this.hasBaseline) this.recomputeTargets(true);
    this.saveTrainer();
  },
  estMax(ex) {
    if (!ex.marker) return ex.base / MODEL.workFraction * (ex.kind === "strength" ? level().scale : 1);
    return Math.max(1, this.markerValue(ex.marker) * (ex.factor ?? 1));
  },
  roundTarget(ex, v) {
    if (ex.unit === "sec") return Math.max(10, Math.round(v / 5) * 5);
    return Math.max(1, Math.round(v));
  },
  targetFor(ex) {
    const st = this.state.trainer.targets[ex.id];
    if (st) return st.t;
    return this.roundTarget(ex, this.estMax(ex) * MODEL.workFraction);
  },
  /** Passt ein Ziel nicht in etwa eine Minute (cap), kommt pro Mal nur ein Satz */
  perTime(ex) {
    if (ex.kind === "stretch") return ex.base;
    if (ex.kind === "mind") return 300;
    const target = this.targetFor(ex);
    if (!ex.cap || target <= ex.cap) return target;
    const n = Math.ceil(target / ex.cap);
    let per = Math.ceil(target / n);
    if (ex.unit === "sec") per = Math.ceil(per / 5) * 5;
    return per;
  },
  /** Einmal pro Woche: fast immer geschafft → +10 %, mehrmals nicht geschafft → −10 % */
  weeklyReview() {
    const t0 = now();
    let changed = false;
    for (const ex of this.strengthPool) {
      const st = this.state.trainer.targets[ex.id];
      if (!st) { this.state.trainer.targets[ex.id] = { t: this.targetFor(ex), reviewed: t0, change: 0 }; changed = true; continue; }
      if (t0 - st.reviewed < 7 * dayMs) continue;
      const recent = this.state.log.filter(l => l.ex === ex.id && !l.test && l.ts >= st.reviewed);
      const succ = recent.filter(l => l.done).length, fail = recent.length - succ, old = st.t;
      if (recent.length >= 2 && succ / recent.length >= 0.8) {
        const cap = this.roundTarget(ex, this.estMax(ex) * 0.85);
        const step = ex.unit === "sec" ? 5 : 1;
        st.t = Math.max(old, Math.min(cap, this.roundTarget(ex, Math.max(st.t * 1.1, st.t + step))));
      } else if (fail >= 2) {
        st.t = this.roundTarget(ex, st.t * 0.9);
      }
      st.change = st.t - old;
      st.reviewed = t0;
      changed = true;
    }
    if (changed) this.saveTrainer();
  },
  get hasBaseline() { return this.state.trainer.baselineDate > 0; },
  get recordDue() { return !this.hasBaseline || now() - this.state.trainer.baselineDate >= MODEL.recordEveryDays * dayMs; },
  get daysToRecord() { return Math.max(0, Math.ceil((this.state.trainer.baselineDate + MODEL.recordEveryDays * dayMs - now()) / dayMs)); },
  recomputeTargets(keepReview) {
    const t0 = now();
    for (const ex of this.pool) {
      const reviewed = keepReview ? (this.state.trainer.targets[ex.id]?.reviewed ?? t0) : t0;
      this.state.trainer.targets[ex.id] = { t: this.roundTarget(ex, this.estMax(ex) * MODEL.workFraction), reviewed, change: 0 };
    }
  },
  saveTest(marker, value) {
    const ex = EX[marker.id];
    if (!ex) return;
    this.state.trainer.pending[marker.id] = value;
    this.state.log.push({ id: newId(), ex: ex.id, cat: ex.cat, target: 0, actual: value, done: true, test: true, ts: now() });
    this.saveTrainer();
  },
  finishRecordDay() {
    const b = Object.assign({}, this.state.trainer.baseline || {}, this.state.trainer.pending);
    this.state.trainer.baseline = b;
    this.state.trainer.baselineDate = now();
    this.state.trainer.pending = {};
    this.recomputeTargets(false);
    this.saveTrainer();
    this.autoBackup(true);
  },
  setRecords(values) {
    const b = Object.assign({}, this.state.trainer.baseline || {});
    for (const [k, v] of Object.entries(values)) if (v > 0) b[k] = v;
    this.state.trainer.baseline = b;
    if (!this.hasBaseline) this.state.trainer.baselineDate = now();
    this.recomputeTargets(true);
    this.saveTrainer();
    this.autoBackup(true);
  },

  // ------------------------------------------------------------ Erschöpfung

  /** Jeder Satz erschöpft einen Muskel relativ zum Maximum; danach klingt das ab (nach recoveryHours noch 10 %) */
  fatigue(t = now()) {
    const f = Object.fromEntries(MUSCLE_IDS.map(m => [m, 0]));
    const log = this.state.log;
    for (let i = log.length - 1; i >= 0; i--) {
      const l = log[i];
      if (t - l.ts > 7 * dayMs) break;
      if (l.ts > t) continue;
      const ex = EX[l.ex];
      if (!ex) continue;
      const rel = l.actual / this.estMax(ex), h = (t - l.ts) / hourMs;
      for (const [m, w] of Object.entries(ex.muscles))
        f[m] += (w * rel * this.scale(m) / MODEL.fullEffort) * Math.pow(10, -h / recoveryHours(m));
    }
    return f;
  },
  scale(m) { return this.state.muscleScale[m] ?? 1; },
  calibrate(ex, target, actual, done, f) {
    if (target <= 0) return;
    for (const m of ex.primary) {
      const v = f[m] ?? 0;
      let k = this.scale(m);
      if (!done && v < 0.5) k *= 1 + 0.12 * clamp(1 - actual / target, 0, 1);
      else if (done && v >= 0.8) k *= 0.96;
      else continue;
      this.state.muscleScale[m] = clamp(k, 0.6, 1.8);
    }
  },
  weeklyLoad(t = now()) {
    const load = Object.fromEntries(MUSCLE_IDS.map(m => [m, 0]));
    const log = this.state.log;
    for (let i = log.length - 1; i >= 0; i--) {
      const l = log[i];
      if (t - l.ts > 7 * dayMs) break;
      const ex = EX[l.ex];
      if (!ex) continue;
      const effort = Math.pow(Math.min(1.2, l.actual / this.estMax(ex)), 1.5);
      for (const [m, w] of Object.entries(ex.muscles)) load[m] += w * effort;
    }
    for (const m of MUSCLE_IDS) load[m] /= 6;
    return load;
  },
  hoursToRecover(m, f) { return f <= 0.1 ? 0 : Math.ceil(recoveryHours(m) * Math.log10(f / 0.1)); },

  // ------------------------------------------------------------ Boss-Satz

  hoursSinceBoss(m) {
    const l = [...this.state.log].reverse().find(l => l.boss && EX[l.ex]?.primary.includes(m));
    return l ? (now() - l.ts) / hourMs : 999;
  },
  get bossToday() { const s = startOfDay(); return this.state.log.some(l => l.boss && l.ts >= s); },
  bossTarget(ex) {
    const mx = this.estMax(ex);
    return this.roundTarget(ex, Math.max(mx * 0.6, mx - (ex.unit === "sec" ? 10 : 2)));
  },
  shouldBoss(ex, f) {
    if (ex.kind !== "strength" || !this.hasBaseline || this.bossToday) return false;
    const mx = this.estMax(ex);
    if (ex.unit === "reps" && mx > 40) return false;
    if (ex.unit === "sec" && mx > 120) return false;
    const week = this.weeklyLoad();
    if (ex.primary.some(m => (f[m] ?? 0) >= 0.3)) return false;
    return ex.primary.some(m => (week[m] ?? 0) < 0.6 || this.hoursSinceBoss(m) > 72);
  },
  checkBossRecord(ex, actual) {
    if (!ex.marker || ex.marker !== ex.id) return false;
    if (actual <= this.markerValue(ex.marker)) return false;
    this.state.trainer.baseline = Object.assign({}, this.state.trainer.baseline || {}, { [ex.marker]: actual });
    this.recomputeTargets(true);
    this.saveTrainer();
    return true;
  },

  // ------------------------------------------------------------ Auswahl (GO)

  hoursSince(id) {
    const l = [...this.state.log].reverse().find(l => l.ex === id && !l.test);
    return l ? (now() - l.ts) / hourMs : 96;
  },
  hoursSinceKind(k) {
    const l = [...this.state.log].reverse().find(l => !l.test && EX[l.ex]?.kind === k);
    return l ? (now() - l.ts) / hourMs : 999;
  },
  score(ex, f) {
    let sum = 0, wsum = 0, pen = 0;
    for (const [m, w] of Object.entries(ex.muscles)) {
      const v = Math.min(1, f[m] ?? 0);
      sum += w * (1 - v); wsum += w;
      if (ex.primary.includes(m) && v >= 0.8) pen += 0.6;
    }
    if (wsum <= 0) return 0;
    let s = sum / wsum - pen;
    if (ex.cat === this.state.lastCat) s -= 0.1;
    const h = this.hoursSince(ex.id);
    s += 0.25 * Math.min(1, h / 48);
    if (h < 1) s -= 0.5;
    return s;
  },
  kindTargets() {
    const w = { strength: 0.6, stretch: 0.25, mind: 0.15 };
    const f = this.fatigue();
    const avgF = MUSCLE_IDS.reduce((a, m) => a + Math.min(1, f[m]), 0) / MUSCLE_IDS.length;
    w.strength *= Math.max(0.15, 1 - avgF * 1.2);
    w.stretch *= 1 + avgF;
    const hm = this.hoursSinceKind("mind");
    if (hm < 3) w.mind = 0.001; else if (hm > 20) w.mind *= 1.8;
    const hour = new Date().getHours();
    if (hour >= 19 || hour < 6) { w.mind *= 1.5; w.stretch *= 1.3; w.strength *= 0.7; }
    if (this.state.lastEx && EX[this.state.lastEx]?.kind === "stretch") w.stretch *= 0.4;
    return w;
  },
  kindOrder() {
    const since = now() - 7 * dayMs;
    const recent = this.state.log.filter(l => l.ts >= since && !l.test);
    const t = this.kindTargets();
    return ["strength", "stretch", "mind"]
      .map(k => [k, t[k] / (recent.filter(l => EX[l.ex]?.kind === k).length + 1)])
      .sort((a, b) => b[1] - a[1]).map(x => x[0]);
  },
  stretchRanking(f) {
    return this.pool.filter(e => e.kind === "stretch")
      .map(ex => {
        const relief = ex.relieves.reduce((a, m) => a + Math.min(1, f[m] ?? 0), 0);
        return [ex, Math.min(1, this.hoursSince(ex.id) / 24) + 0.6 * relief - (ex.id === this.state.lastEx ? 2 : 0)];
      })
      .sort((a, b) => b[1] - a[1]).map(x => x[0]);
  },
  /** Alle Kandidaten in der Reihenfolge, in der GO sie anbieten würde */
  ranking() {
    const f = this.fatigue();
    const out = [];
    for (const k of this.kindOrder()) {
      if (k === "strength") {
        let ranked = this.strengthPool.filter(e => e.id !== this.state.lastEx).map(e => [e, this.score(e, f)]).sort((a, b) => b[1] - a[1]);
        if (!ranked.length) ranked = this.strengthPool.map(e => [e, 0]);
        if (ranked.length) {
          const best = ranked[0][1];
          const i = ranked.findIndex(r => r[1] >= best - 0.2 && this.shouldBoss(r[0], f));
          if (i >= 0) { out.push({ ex: ranked[i][0], boss: true }); ranked.splice(i, 1); }
        }
        ranked.forEach(r => out.push({ ex: r[0], boss: false }));
      } else if (k === "stretch") {
        this.stretchRanking(f).forEach(ex => out.push({ ex, boss: false }));
      } else {
        out.push({ ex: EX.meditation, boss: false });
      }
    }
    return out;
  },
  /** Beste Übung jetzt. `excluding`: "passt gerade nicht", die Übung bleibt 45 Minuten draußen */
  pick(excluding) {
    const t = now();
    if (excluding) this.skipped[excluding] = t;
    for (const [k, v] of Object.entries(this.skipped)) if (t - v >= 45 * 60_000) delete this.skipped[k];
    const r = this.ranking();
    return r.find(x => !this.skipped[x.ex.id]) || r[0] || { ex: EXERCISES[0], boss: false };
  },
  why(ex) {
    if (ex.kind === "stretch") {
      const r = ex.relieves.map(muscleLabel).join(" + ");
      return r ? `LABOR: entlastet ${r}.` : "LABOR: Beweglichkeit.";
    }
    const f = this.fatigue();
    const tired = ex.primary.filter(m => f[m] >= 0.8).map(muscleLabel);
    const fresh = ex.primary.filter(m => f[m] < 0.3).map(muscleLabel);
    if (tired.length) return `LABOR: ${tired.join(", ")} noch erschöpft, mach es locker.`;
    if (fresh.length) return `LABOR: ${fresh.join(" + ")} ${fresh.length > 1 ? "sind" : "ist"} frisch.`;
    return "LABOR: gute Verteilung für jetzt.";
  },
  best(m) {
    const c = this.pool.filter(e => (e.muscles[m] ?? 0) > 0);
    if (!c.length) return null;
    const top = Math.max(...c.map(e => e.muscles[m]));
    return c.filter(e => e.muscles[m] === top).sort((a, b) => this.hoursSince(b.id) - this.hoursSince(a.id))[0];
  },

  // ------------------------------------------------------------ Statistik

  get streak() {
    const days = new Set(this.state.log.map(l => startOfDay(l.ts)));
    let d = startOfDay();
    if (!days.has(d)) d = startOfDay(d - 12 * hourMs);
    let n = 0;
    while (days.has(d)) { n++; d = startOfDay(d - 12 * hourMs); }
    return n;
  },
  periodStart(p) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (p === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    if (p === "month") d.setDate(1);
    if (p === "year") { d.setMonth(0); d.setDate(1); }
    return d.getTime();
  },
  units(l) {
    const ex = EX[l.ex];
    if (!ex) return 0;
    let u = ex.unit === "sec" ? l.actual / MODEL.secondsPerRep : l.actual;
    return ex.side ? u * 2 : u;
  },
  biomarkers() {
    const since = now() - 7 * dayMs;
    const recent = this.state.log.filter(l => l.ts >= since);
    return {
      strengthSets: recent.filter(l => EX[l.ex]?.kind === "strength").length,
      stretchCount: recent.filter(l => EX[l.ex]?.kind === "stretch").length,
      neuroMinutes: Math.floor(recent.filter(l => EX[l.ex]?.kind === "mind").reduce((a, l) => a + l.actual, 0) / 60),
      activeDays: new Set(recent.map(l => startOfDay(l.ts))).size,
    };
  },
};

export const TARGETS = { strengthSets: 15, stretchCount: 7, neuroMinutes: 35, activeDays: 7 };

/**
 * Fitnesslevel (nach dem Ausbrüten gefragt): setzt die Startwerte (angenommenes Maximum ohne Rekordtag)
 * und das Wochenpensum. Das Wachstum bleibt gleich: Punkte werden so umgerechnet, dass das eigene Pensum
 * auf jedem Level gleich viel bringt.
 */
export const LEVELS = {
  low: { label: "UNTER 5", scale: 0.45, pensum: { strengthSets: 10, stretchCount: 5, neuroMinutes: 20, activeDays: 5 } },
  mid: { label: "5 BIS 20", scale: 1, pensum: TARGETS },
  high: { label: "MEHR ALS 20", scale: 1.6, pensum: { strengthSets: 20, stretchCount: 10, neuroMinutes: 50, activeDays: 7 } },
};
const level = () => LEVELS[store.state.level] || LEVELS.mid;

export function startOfDay(t = now()) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
function isoWeekKey(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4);
  return d.getFullYear() + "-" + (1 + Math.round(((d - w1) / dayMs - 3 + ((w1.getDay() + 6) % 7)) / 7));
}

// ---------------------------------------------------------------- Das Wesen: Wachstum und Zustand

export const CM = {
  growthGoal: 420, goodRate: 7, absorbMs: 1.5 * hourMs, shareMemoryMs: 30 * dayMs, healthMs: 36 * hourMs,
  upkeepPerDay: 0.4, graceMs: 6 * dayMs, decayPerDay: 0.006 * 420, weeklyBonus: 3,
  mix: { strength: 0.6, stretch: 0.25, mind: 0.15 },
};

function rawCareWeight(l) {
  const ex = EX[l.ex];
  if (!ex) return ["strength", 0];
  if (l.test) return ["strength", 1];
  if (ex.kind === "strength") return ["strength", l.boss ? 1.2 : (l.done ? 1 : 0.6)];
  if (ex.kind === "stretch") return ["stretch", l.done ? 1 : 0.6];
  return ["mind", Math.min(1.2, l.actual / 300)];
}
/** Pflegepunkte, umgerechnet aufs eigene Wochenpensum (Standard-Level = unverändert) */
function careWeight(l) {
  const [k, w] = rawCareWeight(l), P = level().pensum;
  const f = k === "strength" ? TARGETS.strengthSets / P.strengthSets : k === "stretch" ? TARGETS.stretchCount / P.stretchCount : TARGETS.neuroMinutes / P.neuroMinutes;
  return [k, w * f];
}

/** Feste Streuung pro Eintrag (0,85…1,15), damit sich nichts genau vorhersagen lässt */
function jitter(id) {
  let h = 2166136261 >>> 0;
  for (const b of new TextEncoder().encode(id)) h = Math.imul(h ^ b, 16777619) >>> 0;
  return 0.85 + 0.3 * (h % 10000) / 10000;
}

export function syllableName(seed) {
  const r = new Mulberry32(seed + 4242);
  const on = ["k", "v", "z", "th", "m", "r", "sh", "x", "l", "n", "q", "dr", "ph", "y", "gr", "b"];
  const nu = ["a", "o", "u", "e", "i", "y", "ae", "oo", "ia", "ui"];
  const co = ["", "", "", "n", "x", "l", "sk", "th", "m", "r"];
  const count = r.next() < 0.6 ? 2 : (r.next() < 0.7 ? 1 : 3);
  let s = "";
  for (let i = 0; i < count; i++) {
    s += r.pick(on) + r.pick(nu);
    if (i === count - 1 || r.next() < 0.3) s += r.pick(co);
  }
  return s[0].toUpperCase() + s.slice(1);
}

extend(store, {
  get needsHatching() { return !(this.state.creature && this.state.creature.hatched); },
  get resting() { const r = this.state.rests; return r.length > 0 && r[r.length - 1].end == null; },

  hatch(seed, name) {
    const n = (name || "").trim() || syllableName(seed);
    const t = now();
    this.state.creature = { seed, born: t, name: n.slice(0, 18), updated: t, hatched: true };
    this.save();
  },
  layNewEgg() { this.state.creature = null; this.save(); },
  renameCreature(name) {
    const n = (name || "").trim();
    if (!n || !this.state.creature) return;
    this.state.creature.name = n.slice(0, 18);
    this.state.creature.updated = now();
    this.save();
  },
  setResting(on) {
    if (on && !this.resting) this.state.rests.push({ start: now(), end: null });
    if (!on && this.resting) this.state.rests[this.state.rests.length - 1].end = now();
    this.save();
  },
  releaseCreature() {
    const c = this.state.creature;
    if (!c) return;
    const v = this.vitals();
    this.state.archive.push({ id: newId(), seed: c.seed, name: c.name, born: c.born, released: now(), days: v.ageDays,
      shareS: v.shares.s, shareT: v.shares.t, shareM: v.shares.m });
    this.state.creature = null;
    this.save();
  },

  /** Wachstumspunkte zu einem Zeitpunkt, durchgerechnet ab dem Schlüpfen */
  simulateGrowth(until) {
    const c = this.state.creature;
    if (!c) return { points: 0, kind: {}, pending: 0 };
    let G = 0, pending = 0, last = c.born, lastDay = null, run = 0;
    const kind = { strength: 0, stretch: 0, mind: 0 };
    const dayUnits = {}, streakAt = {}, week = {};
    let recentCat = [];
    const rests = this.state.rests;
    const restMs = (a, b) => rests.reduce((s, r) => s + Math.max(0, Math.min(b, r.end ?? until) - Math.max(a, r.start)), 0);
    const idle = (from, to) => {
      if (to <= from) return;
      const active = (to - from) - restMs(from, to);
      if (active <= 0) return;
      G -= CM.upkeepPerDay * active / dayMs;
      if (active > CM.graceMs) {
        for (let t = CM.graceMs; t < active;) {
          const step = Math.min(6 * hourMs, active - t);
          const f = Math.min(2.5, 1 + (t - CM.graceMs) / (3 * dayMs));
          G -= CM.decayPerDay * f * step / dayMs;
          t += step;
        }
      }
      G = Math.max(0, G);
    };
    for (const l of this.state.log) {
      if (l.ts < c.born || l.ts > until) continue;
      const [k, w] = careWeight(l);
      const ex = EX[l.ex];
      if (w <= 0 || !ex) continue;
      idle(last, l.ts);
      last = l.ts;
      const day = startOfDay(l.ts);
      if (streakAt[day] == null) {
        run = (lastDay != null && addDays(lastDay, 1) === day) ? run + 1 : 1;
        streakAt[day] = run;
        lastDay = day;
      }
      const load = Object.values(ex.muscles).reduce((a, b) => a + b, 0);
      const difficulty = k === "strength" ? 0.85 + 0.15 * Math.min(2, load) : 1;
      recentCat = recentCat.filter(r => l.ts - r[0] <= 8 * hourMs);
      const same = recentCat.filter(r => r[1] === ex.cat).length;
      const preload = 1 / (1 + 0.3 * same);
      recentCat.push([l.ts, ex.cat]);
      const u = dayUnits[day] ?? 0;
      dayUnits[day] = u + w;
      const dayF = u < 5 ? 1 : 0.3 / (1 + 0.25 * (u - 5));
      const streakF = 1 + Math.min(0.5, 0.05 * ((streakAt[day] ?? 1) - 1));
      let pts = w * difficulty * preload * dayF * streakF * jitter(l.id);
      const key = isoWeekKey(l.ts);
      const W = week[key] ?? (week[key] = { s: 0, t: 0, m: 0, days: new Set(), done: new Set() });
      if (k === "strength") W.s++; else if (k === "stretch") W.t++; else W.m += Math.floor(l.actual / 60);
      W.days.add(day);
      const PT = level().pensum;
      [W.s >= PT.strengthSets, W.t >= PT.stretchCount, W.m >= PT.neuroMinutes, W.days.size >= PT.activeDays]
        .forEach((ok, i) => { if (ok && !W.done.has(i)) { W.done.add(i); pts += CM.weeklyBonus; } });
      G += pts;
      kind[k] += pts * Math.exp(-(until - l.ts) / CM.shareMemoryMs);
      pending += pts * (1 - smoothstep(0, CM.absorbMs, until - l.ts));
    }
    idle(last, until);
    return { points: Math.min(CM.growthGoal, G), kind, pending };
  },

  vitals(t = now()) {
    const c = this.state.creature;
    const base = { g: 0, ratePerDay: 0, etaDays: null, shares: { s: 1 / 3, t: 1 / 3, m: 1 / 3 }, health: 1, ageDays: 0, todayCount: 0, streakBonus: 0, resting: false };
    if (!c) return withDerived(base);
    if (this.state.demoOn) return withDerived(this.demoVitals(c, t));
    const sim = this.simulateGrowth(t);
    const shown = Math.max(0, sim.points - sim.pending);
    const span = Math.min(5 * dayMs, Math.max(dayMs, t - c.born));
    const before = this.simulateGrowth(t - span);
    const rate = (sim.points - (t - span < c.born ? 0 : before.points)) / (span / dayMs);
    const eta = rate > 0.05 ? Math.max(0, (CM.growthGoal - sim.points) / rate) : null;
    const rel = {};
    for (const [k, m] of Object.entries(CM.mix)) rel[k] = (sim.kind[k] ?? 0) / m;
    const tot = rel.strength + rel.stretch + rel.mind;
    const shares = tot > 0 ? { s: rel.strength / tot, t: rel.stretch / tot, m: rel.mind / tot } : base.shares;
    let hp = 4 * Math.exp(-Math.max(0, t - c.born) / CM.healthMs);
    const todayStart = startOfDay(t);
    let today = 0;
    for (const l of this.state.log) {
      if (l.ts > t || t - l.ts >= 7 * dayMs) continue;
      hp += careWeight(l)[1] * smoothstep(0, 0.25 * hourMs, t - l.ts) * Math.exp(-(t - l.ts) / CM.healthMs);
      if (l.ts >= todayStart) today++;
    }
    const bonus = Math.min(0.5, 0.05 * Math.max(0, this.streak - (today > 0 ? 1 : 0)));
    return withDerived({
      g: shown / CM.growthGoal, ratePerDay: rate, etaDays: eta, shares, health: Math.min(1, hp / 4.5),
      ageDays: Math.max(0, Math.floor((t - c.born) / dayMs)), todayCount: today, streakBonus: bonus, resting: this.resting,
    });
  },

  demoVitals(c, t) {
    const s = this.state, g = clamp(s.demoG, 0, 1);
    const tot = Math.max(0.001, s.demoS + s.demoT + s.demoM);
    const rate = CM.goodRate * 0.85;
    return {
      g, ratePerDay: rate, etaDays: g >= 1 ? null : (1 - g) * CM.growthGoal / rate,
      shares: { s: s.demoS / tot, t: s.demoT / tot, m: s.demoM / tot }, health: 0.9,
      ageDays: Math.max(Math.round(g * 60), Math.floor((t - c.born) / dayMs)),
      todayCount: Math.max(3, this.state.log.filter(l => l.ts >= startOfDay()).length), streakBonus: 0.3, resting: false,
    };
  },

  /** Pflegepunkte pro Tag, die letzten n Tage, ältester zuerst; null = vor dem Schlüpfen */
  carePoints(n) {
    const today = startOfDay();
    const born = this.state.creature ? startOfDay(this.state.creature.born) : today;
    const sums = {};
    const from = addDays(today, -(n - 1));
    for (const l of this.state.log) if (l.ts >= from) { const d = startOfDay(l.ts); sums[d] = (sums[d] ?? 0) + careWeight(l)[1]; }
    return Array.from({ length: n }, (_, i) => { const d = addDays(today, i - (n - 1)); return d < born ? null : (sums[d] ?? 0); });
  },
  /** Resonanz: 1 direkt nach einer Meditation, fällt über etwa anderthalb Tage ab */
  get calm() { const h = this.hoursSinceKind("mind"); return h >= 999 ? 0 : Math.exp(-h / 30); },
});

function withDerived(v) {
  v.traits = Traits.from(Math.min(1, 3 * v.shares.s * v.g), Math.min(1, 3 * v.shares.t * v.g), Math.min(1, 3 * v.shares.m * v.g));
  v.vigor = 0.3 + 0.7 * Math.min(1, v.health / 0.6);
  v.trend = v.ratePerDay / CM.goodRate;
  v.stage = v.g < 0.12 ? "ZELLE" : v.g < 0.3 ? "KEIM" : v.g < 0.55 ? "LARVE" : v.g < 0.8 ? "JUNGTIER" : "KREATUR";
  v.stageIndex = v.g < 0.12 ? 1 : v.g < 0.3 ? 2 : v.g < 0.55 ? 3 : v.g < 0.8 ? 4 : 5;
  v.healthLabel = v.resting ? "RUHT" : v.health >= 0.7 ? "MUNTER" : v.health >= 0.4 ? "WACH" : v.health >= 0.15 ? "MATT" : "SCHLÄFT";
  return v;
}

// ---------------------------------------------------------------- Backup auf GitHub (gleiches Format wie die iPhone-App)

const ERR = {
  missing: "Trag zuerst Repo und Token ein.",
  401: "Token ungültig oder abgelaufen. Leg in GitHub einen neuen an.",
  403: "Der Token darf das Repo nicht beschreiben. Prüfe „Contents: Read and write“.",
  404: "Repo nicht gefunden. Prüfe den Namen und ob der Token Zugriff auf genau dieses Repo hat.",
  noFile: "Im Repo liegt noch kein Backup.",
  bad: "Das Backup konnte nicht gelesen werden.",
};
const fail = code => { throw new Error(ERR[code] || `GitHub hat mit Fehler ${code} geantwortet. Versuch es später nochmal.`); };

extend(store, {
  repoPath() { return (this.state.backupRepo || "").trim().replace("https://github.com/", ""); },
  async gh(method, path, body) {
    if (!this.token || !this.repoPath()) fail("missing");
    return fetch(`https://api.github.com/repos/${this.repoPath()}${path}`, {
      method, cache: "no-store",
      headers: { Authorization: `Bearer ${this.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  },
  async fetchRemote() {
    const r = await this.gh("GET", "/contents/backup.json");
    if (r.status === 404) {
      const r2 = await this.gh("GET", "");
      if (r2.status !== 200) fail(r2.status);
      return { sha: null, file: null };
    }
    if (r.status !== 200) fail(r.status);
    try {
      const c = await r.json();
      const bin = atob(c.content.replace(/\n/g, ""));
      const json = new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0)));
      return { sha: c.sha, file: JSON.parse(json) };
    } catch { fail("bad"); }
  },
  merge(remote) {
    const s = this.state;
    const del = new Set([...s.deleted, ...(remote.deleted || [])]);
    s.deleted = [...del];
    const map = {};
    for (const l of [...s.log, ...(remote.entries || [])]) if (!del.has(l.id)) map[l.id] = l;
    s.log = Object.values(map).sort((a, b) => a.ts - b.ts);
    const pmap = {};
    for (const e of [...s.protein, ...(remote.protein || [])]) if (!del.has(e.id)) pmap[e.id] = e;
    s.protein = Object.values(pmap).sort((a, b) => a.ts - b.ts);
    const amap = {};
    for (const a of [...s.archive, ...(remote.archive || [])]) amap[a.id] = a;
    s.archive = Object.values(amap).sort((a, b) => a.released - b.released);
    if (remote.rests && remote.rests.length > s.rests.length) s.rests = remote.rests;
    if (remote.level && !s.level) s.level = remote.level;
    const rc = remote.creature;
    if (rc) {
      const lc = s.creature;
      if (!lc) s.creature = rc;
      else { const ru = rc.updated || 0, lu = lc.updated || 0; if (ru > lu || (ru === lu && rc.born < lc.born)) s.creature = rc; }
    }
    const t = remote.trainer;
    if (t) {
      const rh = t.baselineDate > 0, lh = s.trainer.baselineDate > 0;
      if ((rh && !lh) || (rh === lh && (t.updated || 0) > s.trainer.updated)) s.trainer = Object.assign(defaults().trainer, t);
    }
    this.save();
  },
  async backupNow() {
    const remote = await this.fetchRemote();
    if (remote.file) this.merge(remote.file);
    const s = this.state;
    const payload = { version: 3, exported: new Date().toISOString(), entries: s.log, deleted: s.deleted, trainer: s.trainer,
      protein: s.protein, creature: s.creature, archive: s.archive, rests: s.rests, level: s.level };
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    let bin = "";
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    const body = { message: `Backup ${new Date().toLocaleDateString("de-DE")}: ${s.log.length} Einträge`, content: btoa(bin) };
    if (remote.sha) body.sha = remote.sha;
    const r = await this.gh("PUT", "/contents/backup.json", body);
    if (r.status !== 200 && r.status !== 201) fail(r.status);
    s.lastBackup = now();
    this.save();
  },
  async restore() {
    const before = this.state.log.length;
    const remote = await this.fetchRemote();
    if (!remote.file) fail("noFile");
    this.merge(remote.file);
    this.weeklyReview();
    return this.state.log.length - before;
  },
  async autoBackup(force = false) {
    if (!this.token || !this.repoPath()) return;
    if (!force && now() - this.state.lastBackup <= 20 * hourMs) return;
    try { await this.backupNow(); } catch { /* still versuchen, beim nächsten Mal wieder */ }
  },
});

extend(store, {
  /** Tage bis zur nächsten Wochenanpassung der Ziele */
  get nextReviewDays() {
    const ts = Object.values(this.state.trainer.targets).map(t => t.reviewed).filter(Boolean);
    if (!ts.length) return 7;
    return Math.max(0, Math.ceil((Math.min(...ts) + 7 * dayMs - now()) / dayMs));
  },
  deleteLast() {
    const l = this.state.log.pop();
    if (!l) return;
    this.state.deleted.push(l.id);
    this.save();
  },
});
