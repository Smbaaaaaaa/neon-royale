# DB Simulator – 3D-Weiterentwicklung

Dieses Dokument beschreibt den Stand der ersten Entwicklungsphase des 3D-Verkehrssimulators.
Es trennt klar zwischen **umgesetzt**, **teilweise umgesetzt** und **noch nicht umgesetzt**.

## 1. Ziel und Ausgangslage

Langfristiges Ziel ist ein 3D-Verkehrssimulator mit Zug-, Bus- und Flugbereich.
**Aktuell wird ausschließlich der Zugsimulator entwickelt.**

Der vorhandene Stand (Commit `c844391`) war ein 2D-Canvas-Simulator in React/Vite mit:

- Zug- und Streckenauswahl (ICE 4, ICE 3, IC 2, ICE Spezial; drei Strecken),
- HUD mit Geschwindigkeit, nächstem Halt, Streckenband, Fahrplan und Uhrzeit,
- Fahrplan- und Freie-Fahrt-Modus, Zeitraffer, Türen, Pause, Ankunftsbildschirm,
- synthetischem Fahrgeräusch und Speicherung der Auswahl in `localStorage`.

Die Benutzeroberfläche, die Streckendaten und die Spielzustände wurden übernommen.
Die reine 2D-Fahrszene wurde durch eine echte 3D-Engine ersetzt. Der alte Renderer
(`src/simulator/scene.js`) bleibt als Fallback aktiv, falls WebGL nicht gestartet werden kann.

## 2. Technische Architektur

- **React 18 + Vite 5** bleiben das Anwendungsgerüst.
- **Three.js 0.180** rendert die 3D-Welt. Alle Modelle und Texturen werden prozedural
  erzeugt (keine fremden Assets, keine Lizenzfragen).
- `src/simulator/DbSimulator.jsx` steuert Simulation, Eingaben und HUD und übergibt pro Frame
  einen Zustand an die 3D-Engine.
- `src/sim3d/` enthält die Engine:

| Datei | Aufgabe |
| --- | --- |
| `config.js` | Chunk-Maße, Sichtweite, Bahnhofsmaße, Themes, Kameras |
| `geometry.js` | Merge-/Farb-/Primitiv-Helfer, Bogenstrecke, Profil-Sweeps |
| `textures.js` | Prozedurale Texturen (Schotter, Boden, Beton, Stein, Schilder, Anzeigen) |
| `materials.js` | Gemeinsame Materialien für Welt, Station und Fahrzeugdetails |
| `environment.js` | Shader-Himmel mit Wolken, PMREM-Umgebung, Licht, Schatten, Nebel, Fernhorizont |
| `station.js` | Startbahnhof: zwei Bahnsteige, Stahlbogenhalle mit Glasdach, Empfangsgebäude, Schilder, Uhren, Bänke |
| `chunks.js` | Streambare Abschnitte: Gelände, Felder, Gleis, Oberleitung, Signale, Brücken, Vegetation, Häuser, Windräder |
| `trainModel.js` | 3D-Zugmodell aus prozeduralem Baukasten (Karosserie, Fenster, Türen, Drehgestelle, Dach, Stromabnehmer, Licht); jeder Wagen ist eine eigene Gruppe und folgt der Trasse einzeln |
| `cab.js` | 3D-Führerstand mit dynamischen Anzeigen, Hebeln und Tastern |
| `WorldStreamer.js` | Nachladen/Entladen von Weltabschnitten entlang der Trasse |
| `TrainWorld.js` | Renderer, Kameras, Orbit-Steuerung, Schattensteuerung, Effekte, Qualitätsanpassung |

### Datenfluss

1. `DbSimulator.jsx` berechnet die Fahrsimulation (Geschwindigkeit, Streckenposition,
   Modus, Türen, Zeit) und den HUD-Zustand.
2. Im Auswahlzustand wird ein ruhender Showcase-Zustand an die Engine übergeben
   (Zug am Bahnhof, Türen offen, Außenansicht).
3. Die Engine setzt Zug, Türen, Kamera, Cockpit-Anzeigen, Licht und Himmel um.
4. Ist der Picker während einer Fahrt geöffnet, wird die Simulation angehalten
   und die Szene zeigt den eingefrorenen Live-Zustand.

### Kameras

- **Außenansicht** (Standard): 3/4-Frontansicht am Bahnhof bzw. am Zug; Maus/Finger
  dreht die Szene, Mausrad zoomt, Doppelklick setzt die Kamera zurück.
- **Führerstand**: Kamera im Cockpit; die Außenhaut des Zuges wird ausgeblendet,
  damit der Innenraum und die Strecke frei sichtbar sind.
- **Verfolgung**: seitliche Mitfahr-Perspektive auf die Fahrzeugfront.

Taste `C` wechselt die Perspektive. Vor dem Fahrtstart (Setup-Showcase) zeigt der Picker immer die Außenansicht.
Öffnet man den Picker während einer laufenden Fahrt, bleibt der aktuelle Kameramodus (auch Führerstand) eingefroren.

## 3. Phasenstand

### Phase 1 – Technische Grundlage: umgesetzt

- Three.js-Engine mit WebGL-Renderer, ACES-Tonemapping, Schatten, Nebel und Himmel.
- Weltabschnitte werden gestreamt: 12 Abschnitte voraus, 8 hinter dem Zug
  (der Zug ist rund 347 m lang und belegt die Abschnitte hinter der Zugspitze).
- Adaptive Auflösung: Bei anhaltend langsamer Bildrate sinkt die Pixeldichte (nicht die Geometrie).
- Simulation und Bildrate sind entkoppelt: Die Fahrzeit läuft auch bei niedriger Bildrate
  in Echtzeit weiter (maximal 0,25 s Schritt pro Frame).
- Schatten werden nur bei relevanter Bewegung oder Kamerwechsel neu berechnet.
- 2D-Fallback bleibt erhalten (`canvas.dataset.engine` ist `3d` oder `2d`).
- Debug-Zugriff nur im Entwicklungsmodus (`import.meta.env.DEV`).

### Phase 2 – Realistisches Zugmodell: umgesetzt (mit Einschränkungen)

**ICE 4 (Baureihe 412)** ist das Detailmodell: 12 Wagen, 2 Endwagen (je 28,6 m)
und 10 Mittelwagen (je 28,5 m), Gesamtlänge ca. 346,8 m.

Enthalten sind:

- Loft-Karosserie mit geformter Nase, Querschnittsprofil und Dachwölbung,
- durchgehendes rotes Farbband inklusive Verlauf an der Nase,
- dunkler Fensterband-Rahmen mit einzelnen Scheiben, Türnischen und animierten Türen,
- Drehgestelle, Räder (InstancedMesh), Schürzen und Unterflurgeräte,
- Dachgeräte, Kabelkanäle, Stromabnehmer und Übergangsbälge,
- Windschutzscheibe, Scheibenwischer, LED-Scheinwerfer, Schlussleuchten, Glühsprites,
- Zielanzeige, DB-Logos und Zugbeschriftung,
- Führerstand-Baukasten.

**Varianten aus demselben Baukasten** (bewusst keine eigenen Detailmodelle):

| Fahrzeug | Wagen | Modelllänge | Hinweis |
| --- | --- | --- | --- |
| ICE 3 | 8 | ca. 203 m | Variante, lackiert wie ICE 3 |
| IC 2 | 5 | ca. 137 m | vereinfacht doppelstöckig, verkürzt gegenüber den Datenangaben |
| ICE Spezial | 12 | ca. 354 m | dunkle Sonderlackierung mit Goldlinie, 1.000.000 km/h |

Die Fahrzeugdaten in `data.js` (z. B. Längenangaben) stammen weiterhin aus dem bisherigen
Simulator. Die 3D-Modelle von ICE 3, IC 2 und ICE Spezial weichen davon ab; das ist im
Picker mit „3D-Variante“ bzw. „3D-Sondervariante“ gekennzeichnet.

### Phase 3 – Führerstand und Innenraum: teilweise umgesetzt

- Eigener 3D-Innenraum mit Armaturenträger, Seitenwänden, Fensteröffnungen, A-Säulen.
- Drei dynamische Anzeigen (Canvas-Texturen): Geschwindigkeit/Status, Antrieb/Bremse,
  Fahrplan – gespeist aus der laufenden Simulation.
- Bewegliche Fahr- und Bremshebel, Notbremsknopf, Taster, Funkgerät, Innenleuchte.
- Der Innenraum ist **nicht begehbar**; die Bedienelemente sind nur über die
  Tastatur/Buttons steuerbar, nicht einzeln mit der Maus.

### Phase 4 – Realistische Zugphysik: noch nicht umgesetzt

Die bisherige vereinfachte Physik bleibt aktiv: Beschleunigung, Bremsung und Rollwiderstand
als feste Raten, keine Masse, keine Trägheit, keine Steigungen/Gefälle, keine Zugkraftkennlinie.
Der Zeitraffer der Strecke bleibt erhalten.

### Phase 5 – Strecken und Gleissystem: teilweise umgesetzt

- Ein durchgehendes Gleis mit Schotter, Schienen, Schwellen, Oberleitung und Masten.
- Sanfte Kurven über aneinandergereihte Bogenabschnitte.
- Signale sind derzeit **statisch grün** und nicht an Fahrten gekoppelt.
- Keine Weichen, Kreuzungen, Tunnel oder alternative Fahrwege.
- Die Höchstgeschwindigkeit des Fahrzeugs steht im HUD. Die Strecken-Tempolimitschilder sind
  **rein dekorativ** (themeabhängig 200/250/300) und werden nicht überwacht.
- Bahnhofsbeschilderung nutzt Streckendaten (`route.from`, `route.stations[0].platform`).

### Phase 6 – Deutschland als Spielwelt: teilweise umgesetzt (Grundlage)

- Drei prozedurale Landschaftsthemen: `nord`, `west`, `alpen` (aus `route.theme`).
- Startbahnhof ist ein vereinfachter, eigener Durchgangsbahnhof mit großer Bogenhalle.
- Felder, Wälder, Bäume, Häuser, Stadtblöcke, Windräder, Straßenüberführungen, Fernhorizont.
- **Keine echten Geodaten** (kein OSM, kein Geländemodell). Städte, Strecken und Bahnhöfe
  sind nicht geografisch verortet; die Streckenlängen stammen aus den bisherigen Daten.
- Streaming ist die technische Grundlage für größere Welten.

### Phase 7 – Lebendige Spielwelt: noch nicht umgesetzt

Keine KI-Züge, keine Fahrpläne anderer Züge, kein dynamischer Verkehr, kein Wetterwechsel,
kein Tag-Nacht-Wechsel, keine Passagiere, keine belebten Bahnsteige.

### Phase 8 – Langfristiger Ausbau: noch nicht umgesetzt

Bus und Flugzeug sind nicht implementiert. Die Trennung in Simulationszustand,
Engine-Schnittstelle (`render(state, dt, now)`), Kamera-Presets und prozedurale Bausteine
kann eine spätere Erweiterung erleichtern. Eine Fahrzeug- oder Modus-Abstraktion für Busse
und Flugzeuge gibt es noch nicht; die aktuelle Engine ist zug-spezifisch.
Eine gemeinsame Spielwelt oder ein gemeinsames Speichersystem gibt es noch nicht.

## 4. Herkunft der Daten und Grenzen

- Strecken-, Stations- und Fahrzeugdaten: bisherige Projektdatei `src/simulator/data.js`.
- Alle 3D-Inhalte: prozedural im Code erzeugt (Geometrie, Canvas-Texturen, Shader).
- Keine Außenassets, keine Netzwerkabfragen, keine externen Karten.
- ICE Spezial: Die reale Länge von 1.024 m wird im 3D-Modell nicht erreicht (ca. 354 m).
- Die Startbahnsteige, Halle und das Empfangsgebäude sind eine stilisierte Eigenkonstruktion,
  kein Nachbau eines konkreten Bahnhofs.

## 5. Bedienung

| Eingabe | Funktion |
| --- | --- |
| `W` / `↑` | Fahren (Türen schließen automatisch) |
| `S` / `↓` | Bremsen |
| `T` | Türen öffnen/schließen (nur bei Stillstand) |
| `G` | Fahrplan / Freie Fahrt |
| `C` | Kamera wechseln (Außen, Führerstand, Verfolgung) |
| `M` | Ton an/aus |
| `F` | Vollbild |
| `Esc` / `P` | Pause |
| Maus/Finger in Außenansicht | Ziehen zum Drehen, Mausrad zum Zoomen, Doppelklick zum Zurücksetzen |

## 6. Testprotokoll (Stand dieser Sitzung)

### Automatischer Build

- `npm run build` (Vite 5.4.21): erfolgreich, Exit-Code 0.
- Hinweis: Das Haupt-Bundle ist wegen Three.js größer als 500 kB (Vite-Warnung, kein Fehler).

### Browserprüfungen (Chromium, WebGL 2, Software-Renderer der Cloud)

Geprüft mit echten Eingaben und Screenshots (`qa/3d-*.png`, nicht im Repository):

- **Start:** Engine meldet `data-engine="3d"`, WebGL 2 aktiv, keine Konsolenfehler.
- **Auswahl/Picker:** Desktop und Mobil (390×844); Zug-, Strecken- und Moduswechsel;
  keine horizontale Überlaufbreite auf Mobil.
- **Außenansicht:** Zug am Bahnhof mit Halle, Empfangsgebäude, zwei Bahnsteigen;
  Terrain geschlossen (Wicklungsfehler behoben); Fahren mit `W` beschleunigt, `S` bremst.
- **Führerstand:** drei dynamische Anzeigen, Hebel, Tasten; Außenhaut wird im Cockpit ausgeblendet.
- **Verfolgung:** zeigt die Fahrzeugseite vor dem Startbahnhof und in der Fahrt.
- **Picker über laufender Fahrt:** Simulation eingefroren (`elapsed` und `routePos` blieben
  1,4 s unverändert), Schließen setzt die Fahrt fort; neuer Start setzt Welt auf den Bahnhof zurück.
- **Türen:** Öffnen bei Fahrt wird abgelehnt („Zum Öffnen der Türen zuerst anhalten.“);
  bei Stillstand öffnen die Türen mit Animation (Türwert 0 → 0,7 → 0,85).
- **Pause:** Overlay mit 8 Tastenhinweisen und Erläuterung; Weiterfahren setzt fort.
- **Modus:** `G` wechselt zwischen Freie Fahrt und Fahrplan.
- **Ankunft:** Ziel erreicht → Ankunftsbildschirm mit Statistik; „Freie Fahrt weiter“
  startet eine neue Fahrt (neue `rideId`, `worldS` zurück auf 0).
- **Themewechsel:** Frankfurt–München (Alpen) mit IC 2 → neues Theme, neue Beschilderung,
  Modell neu aufgebaut; IC 2 zeigt zwei Fensterreihen und doppelstöckige Türen.
- **ICE Spezial:** 1.000.000 km/h erreicht (`topSpeed`), Freie Fahrt, HUD und Max-Schild angepasst.
- **Signale:** Nach der Korrektur sitzt die grüne Lampe im geladenen Abschnitt `chunk-7`
  an der Mastposition (lokal ca. x 4,61 / y 5,58 / z −42,71) statt am Abschnittsanfang.
- **Kurvenfahrt:** Bei `worldS` ≈ 529 m haben die 12 Wagen unterschiedliche Fahrtrichtungen
  (ca. −0,158 rad vorn bis −0,007 rad hinten); Wagen und 11 Übergangsbälge folgen einzeln der Trasse.
- **Picker-Einfrierung:** Zusätzlich zur Simulation stehen im Live-Picker auch Wolken, Rotoren
  und Türbewegung (Animationszeit `animSec`).
- **Bestand:** `/royale` lädt weiterhin (HTTP 200, kein Simulator-DOM).

### Nicht oder nur eingeschränkt geprüft

- **Bildrate:** Der Cloud-Browser rendert ohne GPU nur mit wenigen Bildern pro Sekunde
  (ca. 1–4 fps in der Außenansicht, auch bei reduzierter Pixeldichte). Die Simulation ist
  von der Bildrate entkoppelt, aber auf 0,25 s pro Frame begrenzt: Bis etwa 4 fps läuft sie
  in Echtzeit, darunter verlangsamt (bei 3 s gehaltenem `W` wurden ca. 1,5 s Simulationszeit
  gemessen). Auf echter Hardware mit GPU wurde nicht gemessen; eine Aussage zu 60 fps ist nicht belegt.
- **Bekannte Einschränkungen:** Die Räder drehen sich nicht sichtbar mit. Im Führerstand
  überdeckt das untere HUD teilweise die unteren Anzeigenbereiche. Der erste Frame nach
  Fahrtstart baut alle Startabschnitte auf einmal auf und kann kurz ruckeln. Die
  Cockpit-Bedienelemente sind nicht einzeln mit der Maus bedienbar.
- **Ton:** Audio-Pfad nicht hörbar geprüft (keine Audioausgabe im Testbrowser).
- **2D-Fallback:** nicht ausgelöst, da WebGL verfügbar war.
- **Mobil-Picker:** „Fahrt starten“ liegt unterhalb des sichtbaren Bereichs und erfordert Scrollen
  (bestehendes Layout); die Scrollbarkeit des Modals ist vorhanden.

## 7. Nächste Schritte

1. **Fahrphysik (Phase 4):** Masse, Zugkraft, Bremswege, Trägheit, Neigungen und
   Geschwindigkeitsüberwachung; Trennung von Zeitraffer und Fahrphysik.
2. **Führerstand ausbauen (Phase 3):** besser lesbare Anzeigen ohne HUD-Überdeckung,
   interaktive Hebel, Sitz-/Kamerapositionen, Türsteuerung im Cockpit.
3. **Gleissystem (Phase 5):** Weichen, Signalbegriffe, Streckengeschwindigkeiten,
   Bahnhofsgleise und ein echtes topologisches Streckenmodell.
4. **Welt (Phase 6):** offene Geodaten (z. B. OpenStreetMap/OpenRailwayMap) prüfen,
   Höhenprofil, Flüsse, echte Bahnhofsnamen; Streaming-Behalter für größere Distanzen.
5. **Später (Phase 7/8):** KI-Züge, Wetter, Tageszeit, Passagiere; danach Bus/Flug.
