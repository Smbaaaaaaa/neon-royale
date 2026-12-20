# DB Simulator – Deutschland-Spielwelt (Meilenstein-Ausbau)

Dieses Dokument beschreibt den Stand des 3D-Zugsimulators nach dem Umbau auf eine
geobasierte Deutschland-Spielwelt im Maßstab 1:10. Es trennt klar zwischen **umgesetzt**,
**teilweise umgesetzt** und **noch nicht umgesetzt**.

## 1. Analyse des alten Stands

Die bisherige Welt war aus drei Gründen klein und eintönig:

1. **Kreisstrecke statt Netz:** Die 3D-Welt war eine geschlossene Runde von ca. 6,4 km Länge,
   die immer wieder dieselben Abschnitte zeigte. Jede Fahrt lief im Kreis.
2. **Feste Themen statt Geografie:** Nur drei Landschaftsthemen (`nord`, `west`, `alpen`)
   wechselten sich ab; Städte, Bahnhöfe und Strecken hatten keine echte Lage.
3. **Ein Startbahnhof, Zeitraffer:** Nur der Abfahrtsbahnhof war als Bahnhof gebaut.
   Mit `timeScale: 100` war die Runde in wenigen Sekunden vorbei; das HUD blätterte die
   Bahnhöfe der Runde zyklisch durch.

## 2. Neue technische Grundlage

- **Maßstab 1:10**, äquirektanguläre Projektion um 51° N / 10,5° O (x = Ost, z = Süd).
  100 km reale Entfernung entsprechen 10 km im Spiel. Bahnhofshöhen bleiben echte Meter und
  gehen als Neigungsprofil in die Fahrphysik ein.
- **Reines Planungsmodul ohne Three.js** (`src/sim3d/world/`): deterministisch, in Node prüfbar,
  Grundlage für Weltabschnitte, HUD und Prüfskript.
- **Bidirektionales Streaming:** Weltabschnitte von 64 m Länge werden rund um die Zugposition
  geladen (11 voraus, 9 zurück) und außerhalb wieder entladen. Die Abschnittslagen sind für
  die ganze Strecke vorberechnet, deshalb funktionieren auch große Sprünge (ICE Spezial,
  Streckenwechsel) ohne Lücken.

| Datei | Aufgabe |
| --- | --- |
| `src/sim3d/world/geo.js` | 58 Bahnhöfe mit echten Koordinaten, Höhe, Rang, Bahnsteig, Kartenposition und Wahrzeichen; 3 Strecken mit Zwischenpunkten, Landschaftszonen, Flüssen und Seen |
| `src/sim3d/world/regions.js` | 9 Landschaftsprofile (Norddeutsche Tiefebene, Lüneburger Heide, Weserbergland, Mittelgebirge, Franken, Rheinland, Ruhrgebiet, Alpenvorland, Alpen) mit Gelände-, Wald-, Siedlungs- und Himmelsparametern; weiche Überblendung. Acht Profile werden als Zonen entlang der Strecken genutzt, `alpen` ist für künftige Alpenstrecken vorbereitet |
| `src/sim3d/world/alignment.js` | Streckenachse: Catmull-Rom-Verlauf, 4-m-Abtastung, Krümmung ≤ 1/650, gerade Bahnhofs- und Brückenbereiche, Flussquerungen mit Brückenspannweite, Abschnittslagen durch Integration, Landschaftsprofil, Neigungsprofil |
| `src/sim3d/world/plan.js` | Streckenplan: Stadt-/Dorf-/Weiler-/Hof-Siedlungen, Flüsse, Seen, Brücken, Überführungen, Windräder, Wahrzeichen; Abschnittszuordnung |
| `src/sim3d/world/surface.js` | Geländehöhe, Landbedeckung (Felder, Wald, Heide, Fels/Schnee), Waldfunktion, Bergfarben |
| `src/sim3d/world/buildings.js` | Prozedurale Gebäude: Wohnhäuser, Reihenhäuser, Blöcke, Türme, Kirchen, Hallen, Schulen, Läden, Höfe, Wahrzeichen (TV-Turm, Dom, Frauenkirche, Skyline, Burg) |
| `src/sim3d/world/structures.js` | Weltfeste Wasserflächen (Flüsse, Seen), Eisenbahnbrücken mit Brückentafel, Längsträgern, Geländern, Pfeilern und Widerlagern, Straßenüberführungen mit Deck, Brüstungen, Widerlagern, Rampen und Laternen, Alpenpanorama. Alle Teile werden in Abschnittskoordinaten gebaut (x = quer, z = Längsrichtung, y = Höhe); die Abschnittsgruppe setzt der Streamer an die Abschnittslage |
| `src/sim3d/world/noise.js` | Deterministische Zufalls- und Farbhelfer |
| `src/sim3d/station.js` | Bahnhofsbaukasten: Bogenhalle (`metro`), Flachdach-Bahnsteig (`hbf`/`bhf`), Haltepunkt (`halt`); Bahnsteige, Überdachung, Bänke, Anzeigetafeln, Uhr, Beleuchtung, Empfangsgebäude, Schilder mit eigenem Namen |
| `src/sim3d/chunks.js` | Ein Weltabschnitt: Geländebänder bis ±870 m, Gleis, kurvenfolgende Oberleitung, Vegetation mit Waldmaske, Felder, Schilder, Signale, Windräder, Bahnhöfe, Gebäude, Bauwerke |
| `src/sim3d/WorldStreamer.js` | Laden/Entladen der Abschnitte, feste Wasserflächen und Alpenpanorama, Profilabfrage |
| `src/sim3d/environment.js` | Profilabhängiger Himmel, Nebel, Licht, Schatten, Bodenfläche, PMREM-Umgebung |
| `src/sim3d/TrainWorld.js` | Renderer, Kameras, Zugsteuerung; `worldS = leadIn + routePos · 1000`; Umgebungswechsel nach Landschaftsregion |
| `src/simulator/data.js` | Streckendaten für die Oberfläche aus den Geodaten (Halte, km, Kartenlinie, Neigungsprofil, reale Länge) |
| `src/simulator/physics.js` | Neigungsprofil aus dem echten Bahnhofshöhen-Profil, sonst alte Ersatzfunktion |
| `src/simulator/DbSimulator.jsx`, `SetupModal.jsx` | Fahrmodus ohne künstliche Runde, Zielankunft, Regionsanzeige im Fahrplan, Texte mit Spiel-km und realer Länge |
| `scripts/check-world.mjs` | Automatische Prüfung der Weltbasis ohne Browser |

### Strecken (Maßstab 1:10)

| Strecke | Halte | Länge im Spiel | real ca. | Abschnitte | Siedlungen |
| --- | --- | --- | --- | --- | --- |
| Hamburg – München (`nord-sued`) | 26 | 77,9 km | 790 km | 1231 | 107 |
| Berlin – Köln (`berlin-koeln`) | 18 | 56,1 km | 570 km | 890 | 70 |
| Frankfurt – München (`frankfurt-muenchen`) | 17 | 36,5 km | 420 km | 584 | 59 |

Die Strecken sind über gemeinsame Bahnhöfe verbunden: Hannover Hbf (Hamburg–München und
Berlin–Köln) sowie München Hbf und München-Pasing (Hamburg–München und Frankfurt–München).
Ein Streckenwechsel ist über „Zug & Strecke wechseln“ (Kopfzeile, Pause, Ankunft) möglich.

### Landschaften entlang der Strecken

- **Hamburg – München:** Norddeutsche Tiefebene → Lüneburger Heide → Niedersächsische
  Tiefebene → Leinebergland → Weserbergland → Knüll & Rhön → Spessart & Rhön →
  Fränkisches Weinland → Fränkische Alb → Bayerisches Alpenvorland; südlich von München
  das Alpenpanorama.
- **Berlin – Köln:** Havelland → Altmark → Altmärkische Heide → Niedersächsische Tiefebene →
  Weserbergland & Wiehengebirge → Westfälische Bucht → Ruhrgebiet → Rheinland.
- **Frankfurt – München:** Rheinebene & Ried → Odenwald & Neckarland → Neckarbecken →
  Mittlere Alb → Schwäbische Alb → Bayerisch-Schwäbisches Alpenvorland → Lechfeld →
  Münchner Umland; Ammersee und Starnberger See westlich der Strecke, Alpen im Süden.

Jede Region hat eigenes Höhenprofil, Farbpalette (Felder, Wiesen, Wald, Laub-/Nadelanteil),
Siedlungsdichte, Baustil und Himmel. Der Übergang ist 620 m breit und wird pro Abschnitt
weich überblendet; das HUD zeigt die aktuelle Region im Fahrplan.

### Bahnhöfe

| Rang | Bahnsteiglänge | Merkmale |
| --- | --- | --- |
| `metro` | 430 m | Bogenhalle mit Glasdach und Rippen, großes Empfangsgebäude, zwei Bahnsteige |
| `hbf` | 370 m | Flachdach-Bahnsteig, Empfangsgebäude, zwei Bahnsteige |
| `bhf` | 300 m | wie `hbf`, kleineres Gebäude |
| `halt` | 160 m | schmaler Bahnsteig, Wartehaus, Schild, Bank; kein großes Gebäude |

Jeder Bahnhof trägt seinen Namen auf Bahnsteigschildern, hängenden Schildern und der
Bahnhofsüberschrift. Der Auslauf hinter dem Zielbahnhof ist so lang, dass Bahnsteig,
Halle und Gebäude auch bei Kopfbahnhöfen vollständig auf der Trasse liegen.

### Fahrten

- `timeScale` ist 1: Eine Fahrt läuft in Echtzeit. Für Hamburg–München (78 km im Spiel) sind
  das bei Linienhöchsttempo etwa 19 Minuten, mit Beschleunigen und Bremsen rund 25–30 Minuten.
  **Zwischenhalte mit Haltezeit und Ausstieg sind noch nicht umgesetzt** – der Fahrplan
  fährt bis zum Zielbahnhof durch; die Zwischenhalte stehen im HUD und in der Auswahl.
- Jede Strecke endet am Zielbahnhof; eine künstliche Runde gibt es nicht mehr. Das gilt
  auch für „Freie Fahrt“: Sie fährt ohne Zwischenhalte bis ans Streckenende.
- Der ICE Spezial behält seinen Rekordmodus (gedeckelte Visuellfahrt bis kurz vor dem
  Streckenende, im freien Modus mit Streckenwechsel am Ende).
- Ankunft: Ankunftsbildschirm mit Spitzentempo, Strecke und Fahrzeit.

## 3. Meilensteine

| Meilenstein | Stand |
| --- | --- |
| M1 – Zusammenhängende, größere Testregion mit langer Bahnstrecke | **umgesetzt**: 78 km lange Achse Hamburg–München mit 26 Halten, durchgehendem Gelände und Streaming |
| M2 – Mehrere Landschaften und vollständige Bahnhöfe | **umgesetzt**: 8 genutzte Landschaftsregionen (9 Profile), 4 Bahnhofstypen, jeder Bahnhof mit Ausstattung und eigenem Namen |
| M3 – Mehrere verbundene Städte und Strecken | **umgesetzt (Grundlage)**: 3 Strecken, 58 Bahnhöfe, Verknüpfung in Hannover und München; Wechsel über die Auswahl, noch kein Umstieg während der Fahrt |
| M4 – Größere geografische Regionen | **teilweise**: Nord-, Mittel- und Süddeutschland inklusive Rhein/Ruhr und Alpenvorland; übrige Länder fehlen |
| M5 – Süddeutschland mit Alpenlandschaft und Höhenunterschieden | **teilweise**: Alpenvorland, Seen, Alpenpanorama und starke Neigungen der Fahrphysik; Tunnel fehlen, die sichtbare Trasse bleibt eben |
| M6 – Systematische Erweiterung auf weitere Teile Deutschlands | **offen**: neue Strecken brauchen nur neue Einträge in `geo.js` |

## 4. Fahrphysik und Datenfluss

- `DbSimulator.jsx` integriert Geschwindigkeit und Fahrstrecke (`routePos` in km im Spiel)
  mit `physics.js`. Das Neigungsprofil kommt aus den echten Bahnhofshöhen der Strecke
  (0,25-km-Stufen, geglättet, auf ±24 ‰ begrenzt) und wird in der 3D-Welt an der Zugposition
  als `worldS = leadIn + routePos · 1000` abgebildet.
- Die 3D-Engine setzt Zug, Türen, Kamera, Cockpit, Licht, Himmel und den regionalen
  Umgebungswechsel um.
- Die Kameras bleiben: Außenansicht (Standard, Maus/Finger dreht, Rad zoomt), Führerstand,
  Verfolgung; `C` wechselt.
- Die Kräfte der Fahrphysik bleiben Spielwerte (siehe Phase 4 der früheren Entwicklung):
  Die Neigung wirkt jetzt aber mit realen Bahnhofshöhen.

## 5. Herkunft der Daten und Grenzen

- **Strecken- und Bahnhofsdaten:** eigene, im Code gepflegte Werte in `geo.js`
  (Breiten- und Längengrade, Höhen, Ränge, Streckenverläufe mit Zwischenpunkten).
  Sie orientieren sich an der realen Geografie (Reihenfolge der Orte, ungefähre Lage,
  Streckenlänge 1:10), sind aber **keine amtlichen Daten** und kein exakter Nachbau.
- **Alle 3D-Inhalte** sind prozedural erzeugt (Geometrie, Canvas-Texturen, Shader).
  Es werden keine externen Dateien und keine Netzwerkdienste geladen.
- **Open Data:** Für die nächsten Ausbaustufen wurden noch keine Fremddatensätze eingebunden.
  Vor einer Einbindung sind Lizenz und Namensnennung zu prüfen, zum Beispiel:
  OpenStreetMap (ODbL, Namensnennung „© OpenStreetMap-Mitwirkende“ und Share-Alike für
  abgeleitete Datenbanken), BKG Open Data (Quellenangabe, teils kostenfrei), Natural Earth
  (gemeinfrei, nur grobe Auflösung) sowie offene Höhenmodelle (z. B. Copernicus DEM,
  Lizenz und Auflösung prüfen). Wegen des Share-Alike der ODbL empfiehlt sich eine getrennte
  Datenbank nur für eingebundene OSM-Auszüge.
- **Grenzen:** keine Tunnel; sichtbare Trasse ohne Steigung (Höhen nur in Fahrphysik und
  Gelände); Bahnhofsgebäude und Bogenhallen sind stilisierte Eigenkonstruktionen; die
  Alpen sind eine Kulisse südlich von München, kein echtes Höhenmodell; Züge anderer
  Linien und Passagiere fehlen; ICE Spezial nutzt im 3D-Modell weiterhin die normale Länge.
- Streckenwechsel ist nur über die Auswahl möglich, nicht durch Verlassen eines Zuges am Bahnsteig.

## 6. Einzeldatei für den Browser

`public/db-simulator-3d.html` ist eine vollständig eigenständige HTML-Datei (ca. 0,99 MB)
mit eingebettetem JavaScript und CSS. Sie enthält nur den 3D-Zugsimulator und lädt keine
eigenen Skript- oder Stildateien nach. Neu bauen mit `npm run build:single` oder
`npm run build` (schreibt auch eine Kopie nach `dist/`).

## 7. Bedienung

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

## 8. Prüfungen (Stand dieser Sitzung)

### Automatisch

- `node scripts/check-world.mjs`: **alle Prüfungen bestanden** (Exit-Code 0). Geprüft:
  Koordinaten und Höhen aller 58 Bahnhöfe, Haltefolge und -abstände, Länge und Maßstab
  (1:10 im Bereich 1:8 bis 1:12,5), Auslauf für Zielbahnhöfe, Krümmung ≤ 1/650,
  lückenlose Abschnittslagen, Neigung ≤ ±24 ‰, vollständiges Landschaftsprofil alle 50 m,
  Stadtgebiete je Bahnhof, Siedlungsgrenzen, Flüsse, Seen (ohne Überlappung), Überführungen,
  Wahrzeichen, Windräder, Abschnittsdaten und die Verknüpfung der Strecken. Für jede Brücke
  wird geprüft, dass die Spannweite den Fluss über die ganze Brückentafelbreite abdeckt, dass
  alle Abschnitte der Brücke gerade sind und die Brücke in jedem dieser Abschnitte gebaut
  wird; Überführungen dürfen nicht in Bahnhofs- oder Brückenbereichen liegen. Göppingen hat
  (durch den Fluss Fils) nur ein Stadtgebiet; das Skript listet das aus.
- `npm run build` (Vite 5.4.21): erfolgreich, Exit-Code 0; Einzeldatei 990 kB.
  Hinweis: Das Haupt-Bundle ist wegen Three.js größer als 500 kB (Warnung, kein Fehler).

### Browser (Cloud-Chromium, WebGL 2, Software-Renderer, Dev-Server)

Geprüft mit Screenshots (`qa/3d-*.png`, nicht im Repository) und Debug-Hooks:

- **Auswahl:** Drei Strecken mit „78 / 56 / 37 km im Spiel“, realer Länge und Halteanzahl.
- **Fahrt:** Engine `data-engine="3d"`, Stage `driving`, 17–21 geladene Abschnitte,
  280–440 Zeichenaufrufe, 100.000–250.000 Dreiecke, keine Seitenfehler.
- **Bahnhöfe und Umgebung** (Außenansicht): Hamburg Hbf (Bogenhalle), Hannover,
  Göttingen, Kassel-Wilhelmshöhe, Würzburg, Nürnberg, München, Berlin Hbf, Wolfsburg,
  Essen, Köln, Frankfurt Hbf. Namen, Schilder, Anzeigetafel, Uhr, Bänke und Bahnsteigdächer
  sind sichtbar.
- **Städte** (Führerstand bei Annäherung): Stuttgart, Ulm, Augsburg, Dortmund und
  Düsseldorf zeigen Stadtgebiete beidseits der Gleise; die Region wechselt im HUD
  (z. B. Ruhrgebiet → Rheinland).
- **Alpen:** Im Führerstand bei Dachau und vor München-Pasing erscheinen die gestaffelten
  Bergketten mit grünen Hängen, Fels und Schnee; bei München-Pasing liegen sie hinter der
  Strecke.
- **Wasser und Brücken:** Ammersee als große Wasserfläche mit Feldern und Alpen dahinter
  (Prüfansicht). Brücken und Überführungen wurden nach der Fehlerkorrektur (siehe unten) in
  einer freien Prüfansicht kontrolliert: Elbe-Brücke mit Brückentafel, Trägerband und
  Widerlager über der Wasserfläche; Straßenüberführung bei km 20,6 (Hamburg–München) mit
  Deck, Brüstung, Widerlager, Rampe und Anschluss an die Landstraße.
- **HUD:** Regionsname im Fahrplan, keine Überdeckung der Neigungs-/Bremswegzeile mehr.
- **Ankunft:** Ziel München → Ankunftsbildschirm „Angekommen in München“ mit Statistik.
- **Einzeldatei:** `/db-simulator-3d.html` lädt mit Engine `3d`, Auswahl, Fahrt und Region
  („Rheinebene & Ried“) ohne Konsolenfehler; keine Debug-Hooks im Produktionsbuild.
- **Behobene Fehler während der Prüfung:** `ReferenceError` in `station.js` (Blockgrenze),
  abgelehnte Stadtgebiete an großen Bahnhöfen, falsche x-Lage und zu blasse Alpenkulisse,
  Sichtweite der Kamera, Bodenfläche über dem Wasserspiegel, überlappende Seen, HUD-
  Überdeckung, gerundete km-Anzeige.
- **Nach der ersten Prüfung (Audit) behoben:** Brücken und Überführungen wurden doppelt
  transformiert (Weltmatrix in der Geometrie plus Abschnittsgruppe) und lagen dadurch bis zu
  46 km neben der Strecke; 16 von 21 Brücken lagen in Kurven. Jetzt bauen beide Funktionen in
  Abschnittskoordinaten, Brückenbereiche werden in der Streckenachse gerade gehalten, die
  Spannweite wird aus der tatsächlichen Flussmitte über die Brückentafelbreite berechnet.
  Außerdem: größerer, geländeabgetasteter Sockel unter Wahrzeichen (84 × 84 m statt 34 × 34 m),
  Endkappe an Haltepunkten, zweite Stadtgebiete mit kleinerer Ausweichgröße, Prüfskript um
  Brücken- und Überführungsprüfungen erweitert.

### Nicht oder nur eingeschränkt geprüft

- **Echte Fahrt über die ganze Strecke:** Die Fahrt wurde mit echten Tastatureingaben
  begonnen und mit Sprüngen zu Prüfpunkten untersucht, nicht in Echtzeit bis zum Ende
  durchgefahren.
- **Bildrate:** Der Cloud-Browser rendert ohne GPU; auf echter Hardware nicht gemessen.
- **Ton, Mobil-Layout der neuen HUD-Zeile, 2D-Fallback, `file://`-Aufruf der Einzeldatei:**
  in dieser Sitzung nicht geprüft.
- **Brücken und Überführungen:** in der Prüfansicht kontrolliert (Elbe-Brücke, Überführung bei
  km 20,6), nicht bei voller Fahrt über alle 21 Brücken und 64 Überführungen.
- **Tunnel:** nicht vorhanden.

## 9. Nächste Schritte

1. **Tunnel und sichtbare Steigungen:** Tunnelportale mit Röhre in Hängen (z. B. südlich
   von München) und die Trasse mit Höhenprofil neigen.
2. **Mehr Strecken (M6):** Karlsruhe–Stuttgart, Dresden–Berlin/Dresden–München, Köln–Hamburg
   als weitere `LINES`-Einträge; das Planungsmodul ist darauf ausgelegt.
3. **Umstieg im Bahnhof:** an Halten aussteigen und mit einer anderen Linie weiterfahren,
   statt über die Auswahl neu zu starten.
4. **Open-Data-Einbindung:** echte Bahnstreckenführungen und Höhenmodelle nach Lizenzprüfung,
   getrennt von den eigenen Daten.
5. **Ausbau der Städte und Bahnhöfe:** mehr Details (Straßenraster, Kreuzungen, Passagiere,
   Zugzielanzeiger), Steuerung im Führerstand.
