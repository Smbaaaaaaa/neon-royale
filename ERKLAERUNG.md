# DB Simulator 3D – Zugsimulator durch Deutschland

**Ein Paket mit allem: das spielbare Spiel, der komplette Quellcode, die Dokumentation und diese Erklärung.**

Stand: 21. Dezember 2026

**Kurz:** Spiel starten → Abschnitt 2. Was gebaut ist → Abschnitt 4. Was fehlt → Abschnitt 5. Alles in Kurzform → Abschnitt 8.

## 1. Was ist das?

Der **DB Simulator 3D** ist ein 3D-Zugsimulator, der im Browser läuft. Du fährst mit vier Zügen über vier Strecken durch Deutschland. Die Welt ist im Maßstab 1:10 gebaut: 100 echte Kilometer sind im Spiel 10 Kilometer lang. Bahnhöfe, Städte, Flüsse und Berge liegen an ihrer echten Stelle.

- **Züge:** ICE 4, ICE 3, IC 2 und ICE Spezial (Rekordmodus mit 1.000.000 km/h)
- **Strecken:** Hamburg–München, Berlin–Köln, Frankfurt–München, München–Mittenwald
- **Bahnhöfe:** 62, jeder nach seinem echten Vorbild gebaut
- **Grafik:** eigener Comic-Stil, alles mit Code erzeugt (keine gekauften Modelle, keine Fotos)
- **Fanprojekt:** Es ist kein Produkt der Deutschen Bahn. Die Daten sind selbst gepflegt und keine amtlichen Daten.

Es gibt keine Anmeldung, keinen Server und keine Werbung. Das Spiel läuft allein im Browser.

## 2. So startest du das Spiel

1. Dieses ZIP-Archiv entpacken.
2. Die Datei **`DB-Simulator-3D.html`** mit einem Doppelklick in einem aktuellen Browser öffnen (zum Beispiel Chrome, Edge, Firefox oder Safari). Geprüft ist Chromium, die Technik hinter Chrome und Edge. Firefox und Safari wurden nicht einzeln getestet.
3. Zug und Strecke auswählen und auf **„Fahrt starten“** drücken.

Die Datei `DB-Simulator-3D.html` ist ein einziges Stück: Alles steckt in dieser einen Datei (ca. 1,1 MB). Sie braucht kein Internet, keine Installation und keine anderen Dateien.

### Steuerung

| Taste oder Eingabe | Wirkung |
| --- | --- |
| `W` oder `↑` | Fahren (die Türen schließen von selbst) |
| `S` oder `↓` | Bremsen |
| `T` | Türen öffnen und schließen (nur im Stand) |
| `C` | Kamera wechseln: außen, Führerstand, Verfolgung |
| `H` | Horn |
| `M` | Ton an und aus |
| `G` | Fahrplan oder Freie Fahrt |
| `F` | Vollbild |
| `Esc` oder `P` | Pause |
| Maus oder Finger (außen) | Ziehen dreht die Kamera, Mausrad zoomt, Doppelklick setzt sie zurück |

## 3. Was ist in diesem Paket?

| Datei oder Ordner | Inhalt |
| --- | --- |
| `ERKLAERUNG.md` | Diese Erklärung als Text |
| `ERKLAERUNG.html` | Dieselbe Erklärung als Webseite. Einfach doppelklicken, zum Lesen oder Drucken. |
| `DB-Simulator-3D.html` | **Das fertige Spiel.** Eine einzelne Datei, direkt im Browser spielbar. |
| `Bilder/` | 14 Screenshots aus dem Spiel (Übersicht in Abschnitt 7) |
| `README.md` | Kurze technische Anleitung für das Projekt |
| `docs/ENTWICKLUNG.md` | Entwicklungsbericht: alle Durchgänge, was gebaut wurde, was geprüft ist und was offen ist |
| `docs/NETZPLANUNG.md` | Plan für ein deutschlandweites Netz mit fünf Hauptstrecken (noch nicht gebaut) |
| `src/` | Der komplette Quellcode |
| `scripts/` | Prüf- und Bauprogramme: `check-world.mjs`, `smoke-stations.mjs`, `build-single.mjs`, `md-to-html.mjs`, `make-package.sh` |
| `public/` | Bilder und Dateien für die Web-Fassung (darin noch einmal `db-simulator-3d.html`) |
| `package.json`, `package-lock.json` | Liste der Programmbibliotheken (React, Three.js, Vite) |
| `index.html`, `vite.config.js`, `netlify.toml` | Einstellungen für die Web-Fassung |
| übrige Dateien und Ordner | Der ältere Teil des Projekts („Royale“-Casino, Datenbankskripte). Er gehört nicht zum Zugsimulator. |

Nicht enthalten: die installierten Bibliotheken (`node_modules`), der gebaute Web-Ordner (`dist`), die internen Testbilder und Protokolle (`qa`) und die Versionsgeschichte (`.git`). Diese Dinge kann man neu erzeugen, und zum Spielen braucht man sie nicht.

## 4. Was schon fertig ist

### 4.1 Die Strecken und die Landschaft

- **4 Strecken** mit zusammen 182,5 km Fahrstrecke im Spiel (Maßstab 1:10, zusammen rund 1.890 echte Kilometer):

| Strecke | Halte | Länge im Spiel | real etwa | Tunnel |
| --- | --- | --- | --- | --- |
| Hamburg – München | 26 | 77,9 km | 790 km | – |
| Berlin – Köln | 18 | 56,1 km | 570 km | – |
| Frankfurt – München | 17 | 36,5 km | 420 km | – |
| München – Mittenwald | 5 | 12,0 km | 110 km | 3 |

- Die Strecken sind an drei Bahnhöfen verbunden: Hannover Hbf, München-Pasing und München Hbf. Die Strecke wechselt man über „Zug & Strecke wechseln“.
- **9 Landschaftsbilder** wechseln weich miteinander: Norddeutsche Tiefebene, Lüneburger Heide, Weserbergland, Mittelgebirge, Franken, Rheinland, Ruhrgebiet, Alpenvorland und Alpen. Jede hat eigene Farben, Hügel, Wälder, Häuser und Himmel.
- Die Landschaft wird in 64 m langen Stücken rund um den Zug geladen und hinter ihm wieder entfernt. So bleibt der Speicherbedarf klein.
- **Sichtbares Höhenprofil:** Die Gleise steigen und fallen mit höchstens 22 ‰ (22 Meter Höhe auf 1.000 Meter Strecke). München–Mittenwald steigt von 0 m auf 126,9 m. Hamburg–München steigt bis 480,8 m.
- **3 Tunnel** südlich von München: Tunnel Otterfing (820 m), Tunnel Isarwinkel (1.500 m) und Tunnel Klamm (820 m). Jeder Tunnel hat ein Portal mit Namensschild, eine Röhre im Berg, Gehwege, Leuchten und Fahrdraht. Bei der Einfahrt zeigt die Kamera das Portal; im Tunnel steht der Tunnelname im Fahrplanfeld.
- **Flüsse, Seen, Brücken und Überführungen:** Flüsse und Seen folgen der Höhe der Gleise. Brücken wechseln die Bauart: Bogenbrücke (Main), Fachwerkbrücke (Neckar) oder Vollwandträger. Straßenüberführungen haben Rampen und Böschungen.

### 4.2 Alle 62 Bahnhöfe nach echten Vorbildern

Jeder Bahnhof an den vier Strecken ist einzeln nach seinem echten Gebäude gebaut – im selben Comic-Stil wie der Rest der Welt. Die Stile stehen in einer Tabelle mit 62 Einträgen (`src/sim3d/world/stationStyles.js`). Ein Baukasten setzt daraus Halle, Gebäude und Bahnsteig zusammen.

- **Gebäudearten:** Historismusbau, klassizistischer Putzbau, Backsteinbau, Nachkriegsmoderne, Glasfassade, alpenländischer Bau und kleine Haltepunkte mit Wartehaus. Dazu Sonderbauten: der Hundertwasser-Bahnhof Uelzen, der gläserne Kubus Berlin Hbf, der runde Pavillon Vaihingen sowie die Haltepunkte Allersberg und Kinding (nur Technikhäuschen und Unterstand).
- **Bauteile:** Risalite (hervortretende Gebäudeteile) mit Giebeln, Uhren, Kuppeln, Laternen oder Figuren (Atlas in Frankfurt); eine Säulenvorhalle (Portikus, Augsburg); Türme (Stuttgart mit Stern, Frankfurt Flughafen mit Flughafenturm); Anbauten (Gütersloh, Garmisch); Fachwerk (Melsungen); ein Freskenband (Mittenwald), Holzbalkone (Lenggries, Garmisch-Partenkirchen, Mittenwald) und Lichtkunst (Celle).
- **Hallen:** große Stahlbogenhalle (in Hamburg mit Kupferhaut außen), Tonnengewölbe (München Hbf, Berlin Hbf, Berlin-Spandau), Flachdach, Wellenschale (Uelzen, Duisburg) und kleine Unterstände an Haltepunkten.

Beispiele für die Umsetzung (die vollständige Liste aller 62 Bahnhöfe steht in `docs/ENTWICKLUNG.md`, Abschnitt 13):

| Bahnhof | Vorbild im Spiel |
| --- | --- |
| Hamburg Hbf | gelber Sandstein, Mittelgiebel mit Uhr, Doppeluhrturm, Bogenhalle mit Kupferhaut |
| Uelzen | Hundertwasser: bunte Patchwork-Fassade, goldener Zwiebelturm, Baum auf dem Dach |
| Berlin Hbf | hoher Glaskubus mit weißem Tonnengewölbe |
| Frankfurt Hbf | gelber Sandstein, Risalit mit Uhr und Atlas, Bogenhalle |
| Köln Hbf | Glasfassade mit rotbraunen Wänden, große Bogenhalle |
| München Hbf | Glashalle mit weißem Tonnengewölbe |
| Stuttgart Hbf | Muschelkalk, großer Uhrturm mit Stern |
| Ulm Hbf | dunkle Glasfassade mit Holz-Giebel |
| Garmisch-Partenkirchen | alpenländischer Bau mit Holzbalkon, daneben dunkler Holz-Glas-Anbau |
| Mittenwald | alpenländischer Bau mit Freskenband und Holzbalkon |
| Allersberg, Kinding | Haltepunkte ohne Empfangsgebäude |

- **Ausstattung auf den Bahnsteigen:** Bänke, sitzende und wartende Reisende (auch mit Koffer), Fahrkartenautomaten, Info-Vitrinen mit Plakat, Pflanzkübel, Fahrradständer, Uhren, Schilder mit dem Bahnhofsnamen und hängende Schilder. Große Bahnhöfe haben zwei Bahnsteige, Haltepunkte einen kurzen Bahnsteig mit kleinem Unterstand.
- **Bahnhofsnamen** stehen auf dem Dach, an der Fassade oder auf der Glasfront. Die Platzierung weicht hervortretenden Gebäudeteilen, Türmen und der Säulenvorhalle aus.

### 4.3 Die Züge

- **4 Baureihen** mit eigener Form: ICE 4 (250 km/h), ICE 3 (320 km/h), IC 2 (Doppelstock, 160 km/h) und ICE Spezial (1.000.000 km/h).
- Jede Baureihe hat eine eigene Nase (Länge, Form, Scheinwerfer), ein eigenes Frontlogo und eine eigene Führerstandsscheibe.
- **Fenster mit Blick hinein:** Durch die Fenster sieht man Sitzreihen, Gepäckablage, Decke, Haltestangen und Fahrgast-Silhouetten. Beim Öffnen der Türen erscheint ein beleuchteter Vorraum.
- **Fahrwerk:** Räder mit Nabe, Schrauben und Speichen drehen sich mit der Geschwindigkeit. Drehgestelle, Federn, Bremsen, Klimageräte auf dem Dach, Antennen und Laufstege sind angebaut.
- **Führerstand:** eigene Innenansicht mit Instrumentenanzeige und Frontscheibe.
- **Türen** öffnen und schließen mit Animation. Die Fahrgäste warten auf dem Bahnsteig.

### 4.4 Fahren, Physik und Anzeigen

- **Fahrphysik** in einem eigenen Modul: Masse, Zugkraft, Trägheit, Bremswege und Neigung. Die Neigung kommt aus demselben Höhenprofil wie die sichtbare Strecke. Eine Fahrt läuft in Echtzeit (Zeitraffer ×1). Hamburg–München dauert etwa 25 bis 30 Minuten.
- **Fahrtmodi:** Fahrplan (mit Anzeige der Halte) oder Freie Fahrt (ohne Zwischenhalte bis ans Ende). Am Ziel gibt es einen Ankunftsbildschirm mit Spitzentempo, Strecke und Fahrzeit. Eine künstliche Runde gibt es nicht mehr.
- **Anzeigen (HUD):** Geschwindigkeit, Höchsttempo, nächster Halt mit Entfernung und Gleis, Region oder Tunnelname, Türenzustand, Neigung, Höhe über dem Startbahnhof, Bremsweg, Streckenkarte mit Zugmarke und ein Höhenprofil mit Halten, Tunnelbändern und roter Zugmarke.
- **Auswahlbildschirm:** Zug, Strecke (mit Karte) und Fahrweise wählen. Dabei stehen Höchsttempo, Beschleunigung, Fahrzeit und Streckenlänge.

### 4.5 Städte, Straßen und Verkehr

- **Gebäude** werden mit Code erzeugt: Wohnhäuser mit Fenstersimsen, Läden, Balkonen, Gauben, Schornsteinen und Regenrohren; Reihenhäuser, Blöcke, Kirchen, Schulen, Hallen und Bauernhöfe. Sechs Großstädte an den Strecken haben eigene Farben und Dichten; eine weitere (Karlsruhe) ist für eine künftige Strecke vorbereitet.
- **Wahrzeichen:** Frankfurter Skyline mit neun Türmen, Berliner und Stuttgarter Fernsehturm, Frauenkirche in München, Dome, Burgen und Industrieanlagen.
- **Straßen und Parks:** Straßenraster mit Fahrbahn, Bürgersteig, Zebrastreifen, Laternen und Straßenbäumen; Parks mit Brunnen und Bänken.
- **Fahrzeuge:** parkende und fahrende Autos, Transporter und Linienbusse, auf Straßen und Überführungen, mit Scheinwerfern und Rücklichtern.
- **Weitere Details:** Windräder, Signale mit wechselnder Stellung (grün vor dem Zug, rot dahinter), Oberleitungsmasten mit Auslegern, Bäume mit Windbewegung, Wellen auf dem Wasser, Wolken am Himmel, Felder, Hecken und Zäune.

### 4.6 Sound, Kamera und Technik

- **Sound:** Alle Geräusche werden im Browser selbst erzeugt, es gibt keine Tondateien. Etwa 15 Quellen: Rollen, Fahrtwind, Antrieb, Bahnhofsatmosphäre in der Nähe von Bahnhöfen, Bremsenquietschen, Türsignal, Hinweis-Zweiklang und Horn.
- **Kameras:** Außenansicht (frei drehbar und zoombar), Führerstand und Verfolgung. Im Tunnel und bei der Portaleinfahrt wechselt die Kamera von selbst.
- **Technik:** Die 3D-Grafik nutzt die Bibliothek Three.js. Alle Modelle und Texturen werden mit Code erzeugt, es werden keine fremden Modelle oder Bilder geladen. Die Welt wird in 64-m-Abschnitten geladen. Ferne Abschnitte zeigen weniger Details (zwei Detailstufen), damit das Spiel flüssig bleibt.

### 4.7 Geprüft

- `node scripts/check-world.mjs` prüft die ganze Welt ohne Browser: 4 Strecken, 62 Bahnhöfe, 62 Bahnhofsstile, Höhen, Neigungen, Tunnel, Brücken, Namenstafeln und mehr. Ergebnis: **alle Prüfungen bestanden**.
- `node scripts/smoke-stations.mjs` baut alle 463 Abschnitte mit Bahnhofsanteil in Node: **0 Fehler**, im Schnitt 62 bis 91 Tausend Dreiecke pro Abschnitt, höchstens 161 Tausend.
- `npm run build` baut die Web-Fassung und die Einzeldatei: **fehlerfrei** (Einzeldatei 1.090 kB).
- **Bildkontrolle:** 60 der 62 Empfangsgebäude wurden einzeln im Entwicklungsbrowser angesehen. Dazu kommen die Einzeldatei (Startbildschirm und Fahrt auf Berlin–Köln) und viele Szenen mit Tunnel, Brücken, Städten und Zügen.
- **Einzeldatei allein geladen:** Die Datei wurde als einzige Datei geladen, alle anderen Netzwerkanfragen waren gesperrt. Sie lud nichts nach, zeigte den Startbildschirm und startete eine Fahrt ohne JavaScript-Fehler.

## 5. Was noch fehlt und was nicht geprüft ist

### 5.1 Bekannte Lücken im Spiel

- **Zwischenhalte:** Der Fahrplan fährt bis zum Zielbahnhof durch. Haltezeit und Aussteigen an Zwischenhalten sind nicht umgesetzt. Die Zwischenhalte stehen nur in der Anzeige und in der Auswahl.
- **Umsteigen:** Man kann an einem Bahnhof nicht aussteigen und mit einer anderen Linie weiterfahren. Der Streckenwechsel geht nur über „Zug & Strecke wechseln“.
- **Netzausbau:** Es gibt erst diese 4 Strecken. Der Rest Deutschlands fehlt. Der Plan in `docs/NETZPLANUNG.md` sieht fünf Hauptstrecken vor; gebaut ist davon noch nichts. Weitere Tunnel, zweigleisige Strecken oder gekrümmte Tunnel gibt es nicht.
- **Keine echten Daten:** Koordinaten, Streckenführungen und Höhen sind eigene, ungefähre Werte. Open-Data-Quellen wie OpenStreetMap oder Höhenmodelle sind nicht eingebunden.
- **Züge:** Es fahren keine anderen Züge auf den Strecken. Der ICE Spezial hat im 3D-Modell die normale Zuglänge. Der Innenraum ist nicht begehbar. Es gibt keine Tageszeiten und kein Wetter.
- **Personen und Fahrzeuge:** Gehende Personen wippen nur, sie bewegen keine Beine. Fahrgäste gibt es nur auf Bahnsteigen, nicht auf Vorplätzen. Fahrzeuge fahren nur in Städten und auf Überführungen, nicht auf Landstraßen.

### 5.2 Was nicht oder nur teilweise geprüft ist

- **Köln Hbf und München Hbf:** Bei diesen beiden Bahnhöfen wurden nur Bahnsteig und Halle angesehen, nicht das Empfangsgebäude. Beide liegen am Streckenende; der Zug hält am Bahnsteiganfang, das Gebäude steht weiter vorn.
- **Kein Foto-Vergleich:** Die Vorbilder wurden recherchiert, aber nicht Bild für Bild mit Fotos verglichen. Dächer und Hallen sind bewusst vereinfacht.
- **Kleine Schönheitsfehler:** Bei niedrigen klassizistischen Bauten mit zwei Geschossen (zum Beispiel Minden und Pfaffenhofen) überlappt die obere Fensterreihe optisch mit den Bögen im Erdgeschoss. Die Verfolgerkamera taucht an der Überführung bei Frankfurt (km 0,70) kurz ins Widerlager ein. Am IC 2 sind an der Nasenspitze kleine rote Streifenreste sichtbar.
- **Bildrate:** Gemessen wurde nur im Cloud-Browser ohne Grafikkarte (Software-Rendering). Auf einem echten Rechner mit Grafikkarte ist die Bildrate nicht gemessen.
- **Ton:** Der Sound wurde nur auf Laufzeitfehler geprüft, nicht angehört.
- **Bewegung:** Wind in den Bäumen und Wellen auf dem Wasser wurden nur auf Standbildern verglichen, nicht im Bewegtbild.
- **Andere Browser und Handy:** Geprüft wurde nur Chromium. Firefox, Safari und Handy-Browser wurden nicht geprüft; die Bedienung auf dem Handy und die mobile Ansicht des Höhenprofils sind nicht vollständig geprüft.
- **Direkter Doppelklick (`file://`):** Der Start per Doppelklick ließ sich in der Prüfumgebung nicht automatisiert testen, weil der Prüfbrowser lokale Dateien blockiert. Geprüft wurde dieselbe Datei über einen Webserver, wobei alle anderen Anfragen gesperrt waren. Die Datei enthält keine Verweise auf andere Dateien.
- **Veröffentlichung:** Das Spiel ist auf keinem öffentlichen Server veröffentlicht. Die Web-Fassung wurde gebaut, aber nicht in allen Teilen einzeln geprüft. Eine Veröffentlichung (zum Beispiel bei Netlify) ist vorbereitet, aber nicht ausgeführt.

### 5.3 Der ältere Casino-Teil

Das Projekt enthält noch einen älteren Teil: das Spiel „Royale“ mit Casino-Spielen (im Quellcode unter `/royale`). Er gehört nicht zum Zugsimulator und wird hier nicht erklärt. Die Einzeldatei `DB-Simulator-3D.html` enthält nur den Zugsimulator. Der ältere Teil nutzt den Onlinedienst Supabase (Datenbank und Anmeldung); Adresse und öffentlicher Schlüssel stehen in `src/supabase.js`. Wer nur den Zugsimulator nutzt, braucht diesen Dienst nicht.

## 6. Für Entwickler: den Quellcode benutzen

Voraussetzungen: Node.js (getestet mit Version 24) und npm.

```bash
npm install                    # Bibliotheken installieren (einmalig, braucht Internet)
npm run dev                    # Entwicklungs-Server starten und die angezeigte Adresse öffnen
npm run build                  # Web-Fassung nach dist/ und Einzeldatei nach public/db-simulator-3d.html bauen
node scripts/check-world.mjs   # die Welt ohne Browser prüfen
node scripts/smoke-stations.mjs  # alle Abschnitte mit Bahnhof bauen und auf Fehler prüfen
```

Wo was liegt:

| Pfad | Inhalt |
| --- | --- |
| `src/sim3d/world/stationStyles.js` | Stiltabelle aller 62 Bahnhöfe und `placeTitle` für die Namensplatzierung |
| `src/sim3d/station.js` | Baukasten für Bahnhof, Halle und Ausstattung |
| `src/sim3d/world/geo.js` | Strecken, Bahnhöfe, Koordinaten und Tunnel |
| `src/sim3d/world/alignment.js` | Streckenachse, Höhenprofil und Abschnitte |
| `src/sim3d/world/plan.js`, `regions.js`, `surface.js` | Landschaftsplan, Regionen und Gelände |
| `src/sim3d/world/structures.js` | Brücken, Tunnel, Überführungen und Alpenpanorama |
| `src/sim3d/world/buildings.js`, `streets.js`, `traffic.js` | Gebäude, Straßen und Fahrzeuge |
| `src/sim3d/chunks.js`, `WorldStreamer.js` | Weltabschnitte bauen und laden |
| `src/sim3d/trainModel.js`, `textures.js`, `materials.js` | Züge, Texturen und Materialien |
| `src/sim3d/TrainWorld.js` | Renderer, Kameras und Zugsteuerung |
| `src/sim3d/people.js` | Reisende auf den Bahnsteigen |
| `src/simulator/` | Oberfläche: `DbSimulator.jsx`, `SetupModal.jsx`, `GermanyMap.jsx`, `physics.js`, `audio.js`, `data.js` |
| `src/simulator/standalone.jsx` | Einstiegspunkt für die Einzeldatei |
| `scripts/check-world.mjs` | automatische Weltprüfung |
| `scripts/smoke-stations.mjs` | baut alle Abschnitte mit Bahnhof in Node (braucht `three`) |
| `scripts/build-single.mjs` | baut `public/db-simulator-3d.html` |
| `scripts/make-package.sh` | baut dieses Paket neu (braucht `zip` und Git) |
| `docs/ENTWICKLUNG.md` | Entwicklungsbericht mit allen Durchgängen und der Liste aller 62 Bahnhöfe |

Das Paket neu bauen (im Projektordner mit Git): `bash scripts/make-package.sh`. Es erzeugt `DB-Simulator-3D-Paket.zip` im Projektordner.

## 7. Bilder

Alle Bilder sind Screenshots aus dem Spiel (JPEG, 1280 × 720 Pixel; Bild 13 und 14 wurden aus 992 × 659 vergrößert). Bild 1 und Bild 2 stammen direkt aus der mitgelieferten Einzeldatei `DB-Simulator-3D.html`.

![Startbildschirm mit Zug- und Streckenauswahl](Bilder/01-start.jpg)

**Bild 1 – Startbildschirm:** Zug, Strecke und Fahrweise wählen. Rechts die Karte der Strecke Berlin–Köln.

![ICE 3 am Startbahnhof Berlin Hbf](Bilder/02-ice3-berlin.jpg)

**Bild 2 – Fahrtbeginn in Berlin Hbf:** Außenansicht mit Anzeigen (HUD): Geschwindigkeit, nächster Halt und Höhenprofil. Der nächste Halt ist Berlin-Spandau (1,2 km entfernt), die Türen sind offen.

![Hamburg Hbf](Bilder/03-hamburg-hbf.jpg)

**Bild 3 – Hamburg Hbf:** Blick vom Bahnsteig durch die Bogenhalle auf die Sandsteinfassade mit Bogenfenstern.

![Uelzen](Bilder/04-uelzen.jpg)

**Bild 4 – Uelzen:** Der Hundertwasser-Bahnhof mit bunter Fassade, goldenem Zwiebelturm und Dachbaum.

![Celle](Bilder/05-celle.jpg)

**Bild 5 – Celle:** Helle Fassade mit Leuchtstreifen, Uhr im Giebel und Bahnhofsname an der Wand.

![Nürnberg Hbf](Bilder/06-nuernberg.jpg)

**Bild 6 – Nürnberg Hbf:** Sandsteinbau mit Kuppel und Bogenfenstern, davor ein ICE 3.

![Frankfurt Hbf](Bilder/07-frankfurt-hbf.jpg)

**Bild 7 – Frankfurt Hbf:** Gelbe Sandsteinfassade mit Bogenportalen und Reisenden auf dem Bahnsteig.

![Berlin Hbf](Bilder/08-berlin-hbf.jpg)

**Bild 8 – Berlin Hbf:** Glaskubus mit weißem Rippengewölbe, Bahnsteig mit Automaten, Pflanzkübeln und Reisenden.

![Köln Hbf](Bilder/09-koeln-hbf.jpg)

**Bild 9 – Köln Hbf:** Blick vom Bahnsteig in die Stadt, davor ein ICE 3. Das Empfangsgebäude ist auf diesem Bild nicht zu sehen.

![Garmisch-Partenkirchen](Bilder/10-garmisch-partenkirchen.jpg)

**Bild 10 – Garmisch-Partenkirchen:** Alpenländischer Bahnhof mit Holzbalkon vor den Bergen.

![Mittenwald](Bilder/11-mittenwald.jpg)

**Bild 11 – Mittenwald:** Kleiner alpenländischer Bahnhof mit Freskenband, Holzbalkon und kurzem Bahnsteig.

![IC 2](Bilder/12-ic2.jpg)

**Bild 12 – IC 2:** Der Doppelstockzug mit eigenem Führerstand und Fenstern mit Blick in den Innenraum.

![Alpenstrecke](Bilder/13-alpenstrecke.jpg)

**Bild 13 – Auf der Alpenstrecke:** Ein ICE 4 zwischen Nadelbäumen und Hügeln.

![Tunnel Isarwinkel](Bilder/14-tunnel-isarwinkel.jpg)

**Bild 14 – Im Tunnel Isarwinkel:** Die Anzeige zeigt den Tunnelnamen, Neigung, Höhe und das Höhenprofil mit Tunnelbändern.

## 8. Kurz zusammengefasst

| Frage | Antwort |
| --- | --- |
| Kann ich das Spiel sofort starten? | Ja. ZIP entpacken und `DB-Simulator-3D.html` doppelklicken. |
| Braucht es Internet? | Nein. |
| Was ist fertig? | 4 Strecken, 62 Bahnhöfe nach Vorbildern, 4 Züge, Höhenprofil, 3 Tunnel, Landschaft, Städte, Verkehr, Reisende, Sound, Fahrphysik und Anzeigen. |
| Was fehlt? | Zwischenhalte mit Haltezeit, Umsteigen, mehr Strecken (siehe Netzplanung), echte Daten, andere Züge, Tageszeiten und Wetter. Einige Punkte sind nicht geprüft (siehe Abschnitt 5). |
| Wo steht alles genau? | In `docs/ENTWICKLUNG.md`, besonders in den Abschnitten 10 bis 13 mit der Liste aller 62 Bahnhöfe. |
