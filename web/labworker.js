// Rechnet das Pixel-Labor (Sichtstrahl pro Pixel) abseits der Oberfläche.
import { labBackdrop, labGlass } from "./lab.js";
self.onmessage = e => {
  const { w, h } = e.data, bg = labBackdrop(w, h), gl = labGlass(w, h);
  self.postMessage({ w, h, bg: bg.d, gl: gl.d }, [bg.d.buffer, gl.d.buffer]);
};
