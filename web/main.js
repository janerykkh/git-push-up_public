// Einstieg: Daten laden, Grundbildschirm wählen, Aktionen verdrahten.
import { store } from "./core.js";
import { mount, setBase, push, pop, replaceTop } from "./ui.js";
import { homeScreen, eggScreen, levelScreen, actions } from "./home.js";
import { runExercise, pickerView, releaseView } from "./views.js";
import { reportView } from "./report.js";
import { settingsView } from "./settings.js";

const app = document.getElementById("app");
mount(app);
store.load();
store.weeklyReview();

function base() { setBase(store.needsHatching ? eggScreen() : store.state.level ? homeScreen() : levelScreen()); }

/** GO: beste Übung jetzt; "passt gerade nicht" bringt die zweitbeste */
function go(replace = false) {
  const p = store.pick();
  runExercise(p, { replace, onSkip: () => { store.pick(p.ex.id); go(true); } });
}

Object.assign(actions, {
  base,
  go: () => go(false),
  report: jump => push(reportView(jump)),
  picker: () => push(pickerView()),
  settings: () => push(settingsView(base)),
  release: () => push(releaseView(base)),
});

base();
store.autoBackup();

// Größe geändert (Drehen, Fenster): Grundbildschirm neu aufbauen, wenn nichts darüber liegt
let rt = null, lastW = app.clientWidth;
window.addEventListener("resize", () => {
  clearTimeout(rt);
  rt = setTimeout(() => {
    if (Math.abs(app.clientWidth - lastW) < 2 || app.querySelector(".over")) return;
    lastW = app.clientWidth;
    base();
  }, 250);
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
export { pop, replaceTop };
