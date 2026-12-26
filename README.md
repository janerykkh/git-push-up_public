# git push-up

**Ein Trainingsbegleiter mit einem prozedural generierten Wesen, das mitwächst, wenn man sich um sich selbst kümmert.**

**▶ Ausprobieren im Browser: [janerykkh.github.io/git-push-up_public](https://janerykkh.github.io/git-push-up_public/)**
(am besten auf dem Handy öffnen und zum Home-Bildschirm hinzufügen; in den Einstellungen gibt es einen Demo-Modus, der das Wachstum vorspult)

Ein Knopf, eine passende Übung, zwei Minuten. Kraft, Dehnen oder fünf Minuten Meditation, ohne Plan und ohne nachzudenken.
Im Glaskasten oben lebt ein kleines Alien-Wesen, das es so nur einmal gibt. Es wächst über rund zwei Monate
von einer Zelle aus wenigen Pixeln zu einer Kreatur, und *wie* es aussieht, hängt davon ab, *was* man trainiert.

<p align="center">
  <img src="docs/screen-stage-tag06.png" width="260" alt="Tag 6: eine Zelle aus wenigen Pixeln">
  &nbsp;
  <img src="docs/screen-stage-tag41.png" width="260" alt="Tag 41: Jungtier">
  &nbsp;
  <img src="docs/screen-stage-tag60.png" width="260" alt="Tag 60: ausgewachsen, bereit zum Freilassen">
</p>
<p align="center"><sub>Dasselbe Wesen an Tag 6, 41 und 60 (Screenshots im Demo-Modus, der das Wachstum vorspult)</sub></p>

<p align="center"><img src="docs/creature-growth.png" width="900" alt="Wachstum eines Wesens von der Zelle bis ausgewachsen"></p>

---

## Wie es sich benutzt

- **GO** zeigt die Übung, die gerade am besten passt. Kein Zufall: die App rechnet aus dem Verlauf, was als Nächstes dran ist
  (Kraft, Dehnen und Meditation im Verhältnis 60 / 25 / 15, frische Muskeln zuerst, nach Kniebeugen bald die passende Dehnung).
  *Passt gerade nicht* gibt die zweitbeste, Schließen ändert nichts.
- **Das Wesen** wächst mit jeder Übung ein kleines Stück. Wie viel, hängt von Schwere, Vorbelastung, Tagesmenge, Serie und
  Wochenzielen ab, mit etwas Streuung, damit man es spürt, aber nicht ausrechnen kann. Zu viel an einem Tag bringt kaum mehr,
  lange Pausen lassen es erst müde und blass werden und dann schrumpfen. Unter dem Wachstum steht, wie lange es bis 100 % noch dauert,
  wenn man so weitermacht (grün: wächst, grau: steht, rot: schrumpft).
- **Tonus, Flexibilität, Resonanz** zeigen die Anteile von Kraft, Dehnen und Geist. Wer GO folgt, landet bei etwa 33 / 33 / 33,
  wer etwas überspringt oder selbst wählt, verschiebt die Anteile, und das Wesen entwickelt sich in diese Richtung.
- **Freilassen**: ausgewachsen läuft es aus dem Glaskasten, sein Bild kommt ins Archiv, und in der Brutstätte wartet ein neues Ei.
- **Laborakte**: Wochenpensum, drehbarer Körper-Scan mit Belastung pro Muskel, Ziele, Verlauf, Archiv.
- **Ruhemodus** für Krankheit und Urlaub, eine **tägliche Erinnerung** vom Wesen (nur an Tagen ohne Übung),
  **Pulsmessung** mit Kamera und Blitz als Spielerei.

<p align="center">
  <img src="docs/screen-akte-pensum.png" width="260" alt="Laborakte: Wochenpensum und Pflege der letzten 14 Tage">
  &nbsp;
  <img src="docs/screen-akte-koerper.png" width="260" alt="Laborakte: drehbarer Körper-Scan mit Muskelkarte">
  &nbsp;
  <img src="docs/screen-dehnen.png" width="260" alt="Übung mit Pixel-Strichfigur">
</p>
<p align="center"><img src="docs/screen-meditation.png" width="260" alt="Meditations-Timer"></p>

## Das Wesen

Jedes Wesen entsteht aus einer Zahl (Samen). Daraus würfelt ein Generator ein Erbgut: Wirbelsäule aus ein bis fünf Segmenten,
Haltung (stehend, liegend, hockend), Körperprofil, Beulen am Umfang, Anhängsel (Tentakel, Beine, Fühler, Flossen),
Augen (manche auf Stielen), Mund, Muster und eine Farbpalette mit warmen Lichtern und kühlen Schatten.

Gezeichnet wird mit Distanzfunktionen, die zu einem organischen Körper verschmelzen, dann auf ein Pixelraster gerastert
mit klassischen Pixel-Art-Regeln: dunkler Umriss, drei Töne pro Farbe, Licht von oben links. Die Auflösung wächst
mit dem Alter Pixel für Pixel, die Pixel sind immer genauso groß wie alles andere auf dem Bildschirm.

Die Pflege prägt es: **Kraft** macht Glieder dicker, mit Muskelbäuchen, Adern und tieferen Schatten.
**Dehnen** macht Anhängsel länger und den Körper gestreckter. **Geist** vergrößert Augen, Kopf und Fühler,
lässt Flecken leuchten, und wer deutlich mehr meditiert als alles andere, bekommt ein Wesen, das schwebt.

<p align="center"><img src="docs/creature-traits.png" width="760" alt="Dasselbe Wesen bei ausgewogener Pflege, nur Kraft, nur Dehnen, nur Geist"></p>
<p align="center"><img src="docs/creature-clutch.png" width="760" alt="Sechs verschiedene Wesen aus sechs Samen"></p>

Beim ersten Start wählt man in einer Lichtung eines von sechs Eiern, jedes in den Farben seines späteren Wesens.
Die Szene besteht aus fünf Ebenen, die sich mit der Neigung des iPhones gegeneinander verschieben.
Das Labor hinter dem Glaskasten wird per Sichtstrahl für jedes Pixel gerechnet: ein echter 3D-Raum mit Laborbank,
Pflanzen, Kryotanks, Ringscanner und Dunst nach Entfernung.

<p align="center">
  <img src="docs/render-brutstaette.png" width="260" alt="Brutstätte mit sechs Eiern">
  &nbsp;
  <img src="docs/render-labor.png" width="420" alt="Gerechnetes Labor hinter dem Glaskasten">
</p>

## Unter der Haube

| Bereich | Umsetzung |
|---|---|
| App | SwiftUI, iOS 17, keine Fremdbibliotheken, rund 7 000 Zeilen Swift |
| Web-App | dieselbe App in reinem JavaScript (ES-Module, kein Build-Schritt, keine Bibliotheken), Labor-Raytracer im Web Worker, läuft als PWA |
| Wesen | eigener Generator in reinem Swift: Zufallsgenerator mit Samen, Distanzfunktionen, Rasterung, Pixel-Schattierung; rendert im Hintergrund mit ~10 Bildern pro Sekunde |
| Labor | Raytracer für Quader, Zylinder, Kugeln, Ringe und Rohre, Dunst nach Tiefe, geordnetes Dithering |
| Übungswahl | deterministische Rangfolge aus Zielanteilen, Erschöpfung pro Muskel (mit Erholungszeiten je Muskelgruppe), Tageszeit und Entlastung |
| Trainer | Ziele aus geschätzter Maximalleistung, wöchentliche Anpassung ±10 %, Selbstkalibrierung pro Muskel, Boss-Sätze |
| Wachstum | Simulation über den ganzen Verlauf: Punkte je Übung, Grundumsatz, Abbau nach Pausen, Ruhezeiten, Prognose aus den letzten fünf Tagen |
| Puls | Kamera und Blitz am Finger (Photoplethysmographie): misst erst, wenn Finger und iPhone ruhig sind, Autokorrelation und Schlagabstände müssen übereinstimmen; alternativ Zählen über die Lautstärketasten |
| Daten | alles lokal auf dem iPhone, optionales Backup als JSON in ein privates GitHub-Repo (Token nur im Schlüsselbund) |
| Gestaltung | Pixel-Art mit 2-Punkt-Raster für alles außer Schrift, Helvetica und Courier Prime, Farben nach Laborakten-Moodboard |

## Entstehung

Die App ist im Gespräch mit **Claude** (Anthropic) entstanden. Der Code ist von Claude geschrieben.
Von mir kommen Idee, Konzept, alle Gestaltungs- und Produktentscheidungen, die Moodboards und das Testen auf dem iPhone,
über viele Runden Rückmeldung: was sich falsch anfühlt, was raus muss, wie das Wesen wachsen soll.
Den Prototyp des Generators gab es zuerst als Webseite mit Reglern, bis das Aussehen stimmte, dann wurde er nach Swift übertragen.

## Selbst bauen

**Web:** Ordner mit einem beliebigen statischen Server ausliefern (`python3 -m http.server`) und `index.html` öffnen. Auf GitHub Pages läuft sie direkt aus dem Hauptordner.

**iPhone:**

1. `ios/GitPushUp.xcodeproj` in Xcode öffnen
2. Target *GitPushUp* → *Signing & Capabilities* → Team auswählen (Personal Team reicht)
3. iPhone anschließen, als Ziel wählen, Run

Zum Ausprobieren ohne zwei Monate Training: Einstellungen → **Demo-Modus** spult Wachstum und Prägung vor
(auf dem Startbildschirm steht dann DEMO, echte Daten bleiben unberührt).

## Aufbau

```
ios/GitPushUp/
  Creature/   Generator, Labor-Raytracer, Glaskasten, Brutstätte, Wachstum, Freilassen
  Logic/      Übungswahl, Trainer, Pulsmessung, Backup, Erinnerungen
  Data/       Übungen, Datenmodell, Speicher
  Views/      Bildschirme, Pixel-Bausteine
```

Die Web-App liegt im Hauptordner (`index.html`) und in `web/`: dieselbe Logik wie in Swift, Zeile für Zeile übertragen,
sodass Generator, Wachstum und Übungswahl in beiden Versionen gleich rechnen. Das Backup-Format ist identisch,
ein Verlauf lässt sich also zwischen iPhone-App und Web-App übernehmen. Was im Browser fehlt: Pulsmessung und tägliche Erinnerung.

```
web/
  core.js      Übungswahl, Trainer, Erschöpfung, Wachstum, Backup
  gen.js       Generator für das Wesen
  lab.js       Labor-Raytracer (labworker.js rechnet ihn im Hintergrund)
  clearing.js  Brutstätte
  home.js, views.js, report.js, settings.js   Bildschirme
```
