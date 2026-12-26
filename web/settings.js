// Einstellungen: Brutkasten, Ruhemodus, Demo-Modus, Backup auf GitHub, Rekorde, Daten.
import { store, MARKERS, LEVELS } from "./core.js";
import { h, C, block, button, toggle, pop, push, flash, addKids } from "./ui.js";
import { recordView } from "./views.js";
import { installInfo, isStandalone, pensumText } from "./home.js";

export const BUILD = "web 2026.12.26";

export function settingsView(onNewEgg) {
  const el = h("div.screen");
  let confirm = null, status = "";
  const render = () => {
    const s = store.state, c = s.creature, v = store.vitals();
    el.innerHTML = "";
    const name = h("input.textfield.px.mono", { value: c?.name || "", maxlength: "18", "aria-label": "Name" });
    const repo = h("input.textfield.px.mono", { value: s.backupRepo, placeholder: "nutzer/mein-backup-repo", autocapitalize: "off", autocomplete: "off", spellcheck: "false", style: { fontSize: "14px" } });
    const token = h("input.textfield.px.mono", { type: "password", value: store.token, placeholder: "github_pat_…", autocomplete: "off", style: { fontSize: "14px" } });
    const recIn = {};
    const gap = () => h("div", { style: { height: "10px" } });
    const slider = (lab, key) => h("label", { style: { display: "block", margin: "6px 0" } },
      h("div", { style: { display: "flex", justifyContent: "space-between" } }, h("span.label", lab), h("span.mono.small", Math.round(s[key] * 100) + " %")),
      h("input", { type: "range", min: "0", max: "1", step: "0.01", value: String(s[key]), oninput: e => { s[key] = Number(e.target.value); e.target.previousSibling.lastChild.textContent = Math.round(s[key] * 100) + " %"; }, onchange: () => store.save() }));
    const ask = (key, text, yes, run) => confirm === key
      ? h("div.stack", { style: { gap: "8px" } }, h("p.small", text), h("div.row", button("ABBRECHEN", () => { confirm = null; render(); }), button(yes, run, { fill: true, color: C.danger })))
      : null;
    const backup = async (fn, ok) => {
      status = "…"; render();
      try { const r = await fn(); status = ok(r); } catch (e) { status = e.message || String(e); }
      render();
    };
    addKids(el, 
      h("div.toprow", { style: { marginBottom: "12px" } }, h("button.linkbtn.press", { type: "button", onclick: () => pop() }, "← ZURÜCK"),
        h("span.mono.b", { style: { color: C.wire, letterSpacing: ".1em", fontSize: "15px" } }, "EINSTELLUNGEN")),
      c ? block("BRUTKASTEN", { trailing: "#" + c.seed },
        h("p.small.muted", `Geschlüpft am ${new Date(c.born).toLocaleDateString("de-DE")}, Tag ${v.ageDays}. Wachstum ${Math.round(v.g * 100)} %. Lange auf den Glaskasten drücken zeigt im Zeitraffer, wie es bei deiner jetzigen Pflege wächst.`),
        gap(), name, gap(),
        h("div.row", button("NAME SPEICHERN", () => { store.renameCreature(name.value); render(); }), button("NEUES EI", () => { confirm = "egg"; render(); }, { color: C.danger })),
        ask("egg", `${c.name} wird ohne Archiv-Eintrag gelöscht und du wählst ein neues Ei. Dein Protokoll bleibt.`, "NEUES EI WÄHLEN", () => { store.layNewEgg(); onNewEgg(); })) : null,
      block("FITNESSLEVEL", { trailing: "LIEGESTÜTZE AM STÜCK" },
        h("div.tabs", { style: { marginBottom: "10px" } }, ...Object.entries(LEVELS).map(([id, L]) =>
          h("button" + ((s.level || "mid") === id ? ".on" : ""), { type: "button", onclick: () => { store.setLevel(id); render(); } }, L.label))),
        h("p.small.muted", "Wochenpensum: " + pensumText(store.pensum) + ". " + (store.hasBaseline
          ? "Deine Ziele kommen aus dem Rekordtag, das Level ändert nur das Pensum."
          : "Ohne Rekordtag rechnet das Labor auch die Startziele aus dem Level.") + " Das Wachstum ist auf jedem Level gleich schnell.")),
      block("RUHEMODUS", {},
        toggle("Ruhemodus", store.resting, on => { store.setResting(on); render(); }),
        h("p.small.muted", "Für Krankheit oder Urlaub: solange der Ruhemodus an ist, wächst es nicht und baut nicht ab.")),
      block("DEMO-MODUS", {},
        toggle("Demo-Modus", s.demoOn, on => { s.demoOn = on; store.save(); render(); }),
        s.demoOn ? h("div", slider("WACHSTUM", "demoG"), slider("TONUS", "demoS"), slider("FLEXIBILITÄT", "demoT"), slider("RESONANZ", "demoM")) : null,
        h("p.small.muted", "Zum Zeigen: das Wesen sieht aus, als wäre es schon wochenlang gepflegt worden. Auf dem Startbildschirm steht dann DEMO. Dein Protokoll und das echte Wachstum bleiben unberührt; ausschalten bringt alles zurück.")),
      block("BACKUP AUF GITHUB", {},
        h("p.small.muted", "Sichert deinen Verlauf einmal am Tag in dein eigenes privates Repo (Datei backup.json). Dafür einen Fine-grained Token mit „Contents: Read and write“ nur für dieses Repo anlegen. Der Token bleibt nur in diesem Browser. Gleiches Format wie die iPhone-App, „Aus Backup laden“ holt also auch den Verlauf von dort."),
        gap(), repo, gap(), token, gap(),
        h("div.row",
          button("SPEICHERN & SICHERN", () => { s.backupRepo = repo.value.trim(); store.token = token.value.trim(); store.save(); backup(() => store.backupNow(), () => "Gesichert."); }, { fill: true, color: C.fg }),
          button("AUS BACKUP LADEN", () => { s.backupRepo = repo.value.trim(); store.token = token.value.trim(); store.save(); backup(() => store.restore(), n => `Geladen: ${n} neue Einträge.`); })),
        s.lastBackup ? h("p.tiny.muted", { style: { marginTop: "8px" } }, "Letztes Backup: " + new Date(s.lastBackup).toLocaleString("de-DE")) : null,
        status ? h("p.small", { style: { marginTop: "8px", color: status === "Gesichert." || status.startsWith("Geladen") ? C.fg : C.danger } }, status) : null),
      block("REKORDE", { trailing: store.hasBaseline ? `Rekordtag in ${store.daysToRecord} T` : "" },
        h("p.small.muted", "Dein bestes Ergebnis pro Test. Daraus rechnet das Labor die Ziele (etwa 60 %). Selbst eintragen oder einen Rekordtag machen."),
        ...MARKERS.map(m => {
          recIn[m.id] = h("input.mono", { type: "number", inputmode: "numeric", min: "0", value: store.state.trainer.baseline?.[m.id] ?? "", placeholder: String(m.fallback),
            style: { width: "84px", height: "36px", border: 0, background: C.bg, padding: "0 8px", fontSize: "15px", textAlign: "right" } });
          return h("div.list-row", h("span", { style: { flex: 1 } }, m.label), recIn[m.id], h("span.mono.tiny.muted", { style: { width: "18px" } }, m.unit === "sec" ? "s" : ""));
        }),
        gap(),
        h("div.row",
          button("REKORDE SPEICHERN", () => {
            const vals = {};
            for (const [k, inp] of Object.entries(recIn)) { const n = Math.round(Number(inp.value) || 0); if (n > 0) vals[k] = n; }
            store.setRecords(vals); flash({ stamp: "GESPEICHERT", text: "Ziele neu berechnet.", partly: false }); render();
          }),
          button("REKORDTAG MACHEN", () => push(recordView()), { fill: true, color: C.signal }))),
      block("APP", {},
        h("p.small.muted", isStandalone() ? "Läuft als App vom Home-Bildschirm." : "Läuft im Browser. Vom Home-Bildschirm aus startet sie im Vollbild wie eine App."),
        isStandalone() ? null : h("div", gap(), button("ALS APP HINZUFÜGEN", installInfo))),
      block("DATEN", {},
        h("p.small.muted", `${s.log.length} Einträge in diesem Browser.`),
        h("p.tiny.dim", `App-Stand: ${BUILD}`), gap(),
        confirm === "del" ? ask("del", "Den letzten Eintrag wirklich löschen?", "LÖSCHEN", () => { store.deleteLast(); confirm = null; render(); })
          : button("LETZTEN EINTRAG LÖSCHEN", () => { confirm = "del"; render(); }, { color: C.danger, cls: "" }),
        h("p.tiny.dim", { style: { marginTop: "10px" } }, "Wenn du die Website-Daten des Browsers löschst, ist auch dein Verlauf weg. Dafür gibt es das Backup.")));
  };
  render();
  return el;
}
