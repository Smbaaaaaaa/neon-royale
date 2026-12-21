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
  100 km reale Entfernung entsprechen 10 km im Spiel. Aus den echten Bahnhofshöhen wird ein
  Spiel-Höhenprofil mit höchstens 22 ‰ (siehe Abschnitt „Höhenprofil und Tunnel“); es gilt
  gemeinsam für die sichtbare 3D-Trasse und die Fahrphysik.
- **Reines Planungsmodul ohne Three.js** (`src/sim3d/world/`): deterministisch, in Node prüfbar,
  Grundlage für Weltabschnitte, HUD und Prüfskript.
- **Bidirektionales Streaming:** Weltabschnitte von 64 m Länge werden rund um die Zugposition
  geladen (11 voraus, 9 zurück) und außerhalb wieder entladen. Die Abschnittslagen sind für
  die ganze Strecke vorberechnet, deshalb funktionieren auch große Sprünge (ICE Spezial,
  Streckenwechsel) ohne Lücken.

| Datei | Aufgabe |
| --- | --- |
| `src/sim3d/world/geo.js` | 62 Bahnhöfe mit echten Koordinaten, Höhe, Rang, Bahnsteig, Kartenposition und Wahrzeichen; 4 Strecken mit Zwischenpunkten, Landschaftszonen, Flüssen und Seen; Tunnel (Lage, Länge, Hügelhöhe und -breite) sowie eigenes Spiel-Höhenprofil der Strecke München–Mittenwald |
| `src/sim3d/world/regions.js` | 9 Landschaftsprofile (Norddeutsche Tiefebene, Lüneburger Heide, Weserbergland, Mittelgebirge, Franken, Rheinland, Ruhrgebiet, Alpenvorland, Alpen) mit Gelände-, Wald-, Siedlungs- und Himmelsparametern; weiche Überblendung. Alle neun Profile werden genutzt, `alpen` auf der Strecke München–Mittenwald |
| `src/sim3d/world/alignment.js` | Streckenachse: Catmull-Rom-Verlauf, 4-m-Abtastung, Krümmung ≤ 1/650, gerade Bahnhofs-, Brücken- und Tunnelbereiche, Flussquerungen mit Brückenspannweite, Tunnel aus Bahnhofsabstand und Länge, sichtbares Höhenprofil (Zielhöhen, Neigung ≤ 22 ‰, waagerechte Bahnsteige, starre 64-m-Abschnitte mit Höhe und Längsneigung), Abschnittslagen durch Integration, Landschaftsprofil, Neigungsprofil aus den tatsächlichen Abschnittsneigungen |
| `src/sim3d/world/plan.js` | Streckenplan: Stadt-/Dorf-/Weiler-/Hof-Siedlungen, Flüsse, Seen, Brücken, Überführungen, Windräder, Wahrzeichen; Tunnelhügel (`tunnelHillAt`, `tunnelAt`), Freihaltung von Siedlungen, Überführungen und Windrädern im Tunnelbereich; Abschnittszuordnung inklusive Tunnel |
| `src/sim3d/world/surface.js` | Geländehöhe inklusive Tunnelhügel über der Röhre, Landbedeckung (Felder, Wald, Heide, Fels/Schnee), Waldboden auf dem Tunnelkamm, Waldfunktion, Bergfarben |
| `src/sim3d/world/buildings.js` | Prozedurale Gebäude: Wohnhäuser, Reihenhäuser, Blöcke, Türme, Kirchen, Hallen, Schulen, Läden, Höfe, Wahrzeichen (TV-Turm, Dom, Frauenkirche, Skyline, Burg); in den Alpen keine Bebauung auf hohen Lagen oder steilen Hängen |
| `src/sim3d/world/structures.js` | Weltfeste Wasserflächen (Flüsse, Seen), deren Spiegel der örtlichen Trassenhöhe folgen (Fluss 1,66 m, See 1,70 m unter dem Gleis), Eisenbahnbrücken mit Brückentafel, Längsträgern, Geländern, Pfeilern und Widerlagern, Straßenüberführungen mit Deck, Brüstungen, Widerlagern, Rampen und Laternen, Tunnel (Portalwände mit Bogenöffnung, Bogenkranz, Wangenmauern, Namensschild, Röhrenauskleidung, Betonrippen alle 12 m, Gehwege, Handläufe, Kabelkanäle, Leuchtleisten alle 8 m, Fahrdraht mit Aufhängungen), Alpenpanorama. Alle Teile werden in Abschnittskoordinaten gebaut (x = quer, z = Längsrichtung, y = Höhe); die Abschnittsgruppe setzt der Streamer an die Abschnittslage |
| `src/sim3d/world/noise.js` | Deterministische Zufalls- und Farbhelfer |
| `src/sim3d/station.js` | Bahnhofsbaukasten: Bogenhalle (`metro`), Flachdach-Bahnsteig (`hbf`/`bhf`), Haltepunkt (`halt`); Bahnsteige, Überdachung, Bänke, Anzeigetafeln, Uhr, Beleuchtung, Empfangsgebäude, Schilder mit eigenem Namen |
| `src/sim3d/chunks.js` | Ein Weltabschnitt: Geländebänder ab ±5,2 m bis ±870 m, Kammfläche über der Röhre (sonst Gelände unter dem Gleisbett), Gleis, kurvenfolgende Oberleitung (setzt im Tunnel aus), Vegetation mit Waldmaske und dichter Bewuchs auf dem Tunnelkamm, Felder, Schilder, Signale, Windräder, Bahnhöfe, Gebäude, Bauwerke inklusive Tunnel |
| `src/sim3d/WorldStreamer.js` | Laden/Entladen der Abschnitte mit Höhe und Längsneigung, feste Wasserflächen und Alpenpanorama, Profilabfrage |
| `src/sim3d/environment.js` | Profilabhängiger Himmel, Nebel, Licht, Schatten, Bodenfläche, PMREM-Umgebung |
| `src/sim3d/TrainWorld.js` | Renderer, Kameras, Zugsteuerung; `worldS = leadIn + routePos · 1000`; Umgebungswechsel nach Landschaftsregion; Kameraführung nach Höhenprofil, Portalansicht in der Außenansicht, Tunnelblende und warmes Licht im Tunnel |
| `src/sim3d/trainModel.js`, `textures.js`, `materials.js` | Zugwagen und Führerstand folgen Höhe und Neigung der Trasse; Tunnelnamensschild-Textur und Materialien für Auskleidung, Rippen, Gehwege, Portal, Gesims und Leuchten |
| `src/simulator/data.js` | Streckendaten für die Oberfläche aus den Geodaten (Halte, km, Kartenlinie, Neigungsprofil, reale Länge, Höhenprofil mit Bahnhöfen und Tunnelbändern) |
| `src/simulator/physics.js` | Neigungsprofil aus demselben 0,25-km-Profil wie die 3D-Trasse, sonst alte Ersatzfunktion |
| `src/simulator/DbSimulator.jsx`, `SetupModal.jsx`, `GermanyMap.jsx` | Fahrmodus ohne künstliche Runde, Zielankunft, Regions- und Tunnelanzeige im Fahrplan (Tunnelname bis 28 m vor dem Portal), Höhenprofil mit Zugmarke in der Fahrtenanzeige, Neigung/Höhe/Bremsweg, Texte mit Spiel-km und realer Länge; vierte Strecke in der Kartenauswahl, Zielmarke oben rechts neben dem letzten Halt |
| `scripts/check-world.mjs` | Automatische Prüfung der Weltbasis ohne Browser inklusive Höhenprofil und Tunnel |

### Strecken (Maßstab 1:10)

| Strecke | Halte | Länge im Spiel | real ca. | Abschnitte | Siedlungen | Tunnel |
| --- | --- | --- | --- | --- | --- | --- |
| Hamburg – München (`nord-sued`) | 26 | 77,9 km | 790 km | 1231 | 107 | – |
| Berlin – Köln (`berlin-koeln`) | 18 | 56,1 km | 570 km | 890 | 70 | – |
| Frankfurt – München (`frankfurt-muenchen`) | 17 | 36,5 km | 420 km | 584 | 61 | – |
| München – Mittenwald (`muenchen-alpen`) | 5 | 12,0 km | 110 km | 200 | 12 | 3 |

Die Strecken sind über gemeinsame Bahnhöfe verbunden: Hannover Hbf (Hamburg–München und
Berlin–Köln), München-Pasing (Hamburg–München und Frankfurt–München) sowie München Hbf
(Hamburg–München, Frankfurt–München und München–Mittenwald).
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
- **München – Mittenwald:** Münchner Umland & Holzkirchner Ebene → Isarwinkel & Voralpen →
  Wetterstein & Ammergauer Alpen → Karwendel & Alpenrand. Die Strecke beginnt am bestehenden
  München Hbf und endet in Mittenwald vor der Alpenkulisse; die Halte sind München Hbf,
  Holzkirchen, Lenggries, Garmisch-Partenkirchen und Mittenwald.

Jede Region hat eigenes Höhenprofil, Farbpalette (Felder, Wiesen, Wald, Laub-/Nadelanteil),
Siedlungsdichte, Baustil und Himmel. Der Übergang ist 620 m breit und wird pro Abschnitt
weich überblendet; das HUD zeigt die aktuelle Region im Fahrplan, im Tunnel den Tunnelnamen.

### Höhenprofil und Tunnel

**Sichtbares Höhenprofil.** Die Gleise steigen und fallen im 3D-Raum; Fahrphysik und
Darstellung nutzen dasselbe Profil:

- Jeder 64-m-Abschnitt ist eine starre Scheibe, die um ihre Längsneigung gekippt ist (Höhe `y`,
  Neigung `pitch`). Gleis, Schwellen, Oberleitung, Gelände, Gebäude, Bahnhöfe und die
  Fahrzeugwagen folgen dieser Lage; an Abschnittsgrenzen gibt es keine Höhensprünge
  (Prüfung: unter 1 mm). Bahnsteige und Bahnhofsbereiche bleiben waagerecht.
- Die stärkste Neigung beträgt 22 ‰. Die Strecke München–Mittenwald hat ein eigenes
  Spiel-Höhenprofil: München Hbf 0 m, Holzkirchen 46 m, Lenggries 24 m (Gefälle),
  Garmisch-Partenkirchen 97 m, Mittenwald 126,9 m (Zielwert 127 m, durch die
  Abschnittsrundung minimal gestaucht).
- Die übrigen Strecken leiten ihre Zielhöhen aus den echten Bahnhofshöhen ab; jede Lücke wird
  auf 22 ‰ begrenzt und notfalls gestaucht. Größte Spielhöhen über dem Start:
  Hamburg–München 480,8 m, Berlin–Köln 80,0 m (Ende 20,0 m), Frankfurt–München 414,8 m.
- Das Neigungsprofil der Fahrphysik (`grades`, 0,25-km-Stufen) wird an den tatsächlichen
  Abschnittsneigungen abgetastet, nicht an einer geglätteten Wunschkurve.
- Die Fahrtenanzeige zeigt unten ein Höhenprofil der Strecke mit Halte-Punkten, Tunnelbändern
  und roter Zugmarke auf der Kurve; links unten stehen Neigung, Spielhöhe über dem
  Startbahnhof und Bremsweg.

**Tunnel.** Drei Tunnel liegen südlich von München:

| Tunnel | Lage (Spiel-km) | Länge | Neigung | Hügel über der Röhre |
| --- | --- | --- | --- | --- |
| Tunnel Otterfing | 3,33–4,15 | 820 m | −9,4 ‰ (Gefälle) | 36 m |
| Tunnel Isarwinkel | 6,57–8,07 | 1500 m | +20,5 ‰ (Steigung) | 46 m |
| Tunnel Klamm | 10,22–11,04 | 820 m | +16,9 ‰ (Steigung) | 38 m |

- Die Tunnelbereiche (mit 14 m Vorlauf) werden in der Achse gerade gehalten. Auf der Trasse
  liegen keine Siedlungen, Überführungen, Brücken oder Windräder.
- Über der Röhre liegt ein bewaldeter Höhenkamm (`tunnelHillAt`): Er beginnt 0,6 m hinter der
  Portalwand mit 10,6 m Höhe (von der Portalwand verdeckt), erreicht nach 72 m seine volle
  Höhe und läuft vor und hinter den Portalen auf 56 m Länge aus. Neben dem Portal läuft der
  Hügel quer über 30 m aus, statt als hohe Wand direkt am Gleis zu stehen. Der Kamm wird als
  eigene Geländefläche zwischen ±5,2 m gebaut; die äußeren Geländebänder schließen bei ±5,2 m
  mit derselben Höhenfunktion an. Die Querspalten liegen auch an Portalvorder- und -rückseite,
  die 1,7 m dicke Portalwand verdeckt die Naht. So bleibt die Portalöffnung frei, es gibt keine
  Geländelücke im Korridor und der Berg liegt über der Röhre.
- Die Röhre ist ein Bogenprofil (lichte Halbbreite 4,8 m, Kämpferhöhe 2,85 m, Scheitel 7,65 m)
  mit Auskleidung, Betonrippen alle 12 m, Gehwegen, Handläufen, Kabelkanälen, warmen
  Leuchtleisten alle 8 m, Fahrdraht und Aufhängungen. Die Portale haben eine 1,7 m dicke,
  12,4 m hohe Wand mit Bogenöffnung, vorgeblendetem Bogenkranz, Wangenmauern mit
  Sockelabschluss (4,55 m), kleinen Leuchten und dem Namen des Tunnels als Schild. Ein
  zusätzliches Schultergesims auf halber Höhe gibt es nicht; die Portalwand bildet die
  Schulter selbst, die Bogenöffnung bleibt frei.
- Wasserflächen folgen der Trassenhöhe: Flüsse liegen 1,66 m, Seen 1,70 m unter dem örtlichen
  Gleis. Auf steigenden und fallenden Abschnitten bleiben sie so sichtbar und liegen über dem
  Flussbett bzw. Seegrund.
- Oberleitung, Signale und Streckenausrüstung setzen im Tunnel aus; im Tunnel liegt ein warmes
  Punktlicht. Bäume stehen dichter auf dem Tunnelkamm, aber nicht in der Röhre oder vor dem
  Portal (Freihaltung 46 m um den Tunnel, 22 m querab; Kammbäume erst 12 m hinter dem Portal).
- Kameras: In der Außenansicht blickt die Kamera 270–150 m vor der Einfahrt nach vorn auf
  Portal und Berg (weicher Blickwechsel um die Kamera herum), hält die Portalansicht bis 50 m
  vor dem Portal und dreht auf den letzten 50–28 m in einem kurzen Schwenk zum Zug zurück.
  Erst danach beginnt die Röhrenblende (26 m vor dem Portal bis 2 m dahinter, Ausblenden 2 m
  vor dem Ende bis 28 m danach), sodass sich die beiden Blickwechsel nicht überlappen. Im
  Stand und unter 15 km/h bleibt die normale Zugansicht; voll greift die Portalansicht ab
  45 km/h. Im Tunnel wechselt die Außenansicht auf eine schmale Frontansicht in der Röhre,
  die Verfolgung rückt näher heran; alle Kameras folgen der Längsneigung der Trasse. Die
  Fahrplanzeile zeigt den Tunnelnamen bis 28 m vor dem Portal statt der Region.
- In den Alpen werden Gebäude und Bauernhöfe nur auf tiefem, wenig geneigtem Gelände gebaut
  (bis 12 m über Gleis, im ±8-m-Umfeld höchstens 4,5 m Unterschied); sonst stünden
  Häuserreihen wie Treppen am Berg.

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
| M3 – Mehrere verbundene Städte und Strecken | **umgesetzt (Grundlage)**: 4 Strecken, 62 Bahnhöfe, Verknüpfung in Hannover, München-Pasing und München Hbf (drei Strecken); Wechsel über die Auswahl, noch kein Umstieg während der Fahrt |
| M4 – Größere geografische Regionen | **teilweise**: Nord-, Mittel- und Süddeutschland inklusive Rhein/Ruhr und Alpen; übrige Länder fehlen |
| M5 – Süddeutschland mit Alpenlandschaft und Höhenunterschieden | **umgesetzt (Spielmaßstab)**: Strecke München–Mittenwald mit sichtbarem Höhenprofil (bis 22 ‰, München 0 m → Mittenwald 126,9 m), drei Tunneln mit Portalen und Röhren im Hang, Alpenregion und Alpenpanorama; die übrigen Strecken haben ebenfalls ein sichtbares Höhenprofil, aber keine Tunnel |
| M6 – Systematische Erweiterung auf weitere Teile Deutschlands | **offen**: neue Strecken brauchen nur neue Einträge in `geo.js` |

## 4. Fahrphysik und Datenfluss

- `DbSimulator.jsx` integriert Geschwindigkeit und Fahrstrecke (`routePos` in km im Spiel)
  mit `physics.js`. Das Neigungsprofil wird an den tatsächlichen Neigungen der
  64-m-Abschnitte abgetastet (0,25-km-Stufen, höchstens 22 ‰) und in der 3D-Welt an der
  Zugposition als `worldS = leadIn + routePos · 1000` abgebildet.
- Die 3D-Engine setzt Zug, Wagenlage (Höhe und Neigung), Türen, Kamera, Cockpit, Licht,
  Himmel, Tunnelblende und den regionalen Umgebungswechsel um.
- Die Kameras: Außenansicht (Standard, Maus/Finger dreht, Rad zoomt; im Tunnel schmale
  Frontansicht in der Röhre), Führerstand, Verfolgung (im Tunnel näher heran); `C` wechselt.
  Alle folgen der Längsneigung der Trasse, die Sicht wird kurz vor dem Portal weich umgestellt.
- Die Kräfte der Fahrphysik bleiben Spielwerte (siehe Phase 4 der früheren Entwicklung):
  Die Neigung wirkt mit demselben Spiel-Höhenprofil wie die sichtbare Trasse.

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
- **Grenzen:** Die Tunnel liegen nur auf der Strecke München–Mittenwald, folgen der geraden
  Achse und sind einspurig; der Tunnelkamm ist ein prozeduraler Hügel, kein echtes Höhenmodell.
  Die Spielhöhen und die Höhenanzeige im HUD sind auf den Maßstab 1:10 und 22 ‰ begrenzt und
  relativ zum Startbahnhof, keine echten Meter über NN. Bahnhofsgebäude und Bogenhallen sind
  stilisierte Eigenkonstruktionen; die Alpen sind Kulisse und prozedurale Hänge, kein echtes
  Höhenmodell; Züge anderer Linien und Passagiere fehlen; ICE Spezial nutzt im 3D-Modell
  weiterhin die normale Länge.
- Streckenwechsel ist nur über die Auswahl möglich, nicht durch Verlassen eines Zuges am Bahnsteig.

## 6. Einzeldatei für den Browser

`public/db-simulator-3d.html` ist eine vollständig eigenständige HTML-Datei (ca. 1,0 MB)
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
| `C` | Kamera wechseln (Außen, Führerstand, Verfolgung; im Tunnel automatisch angepasst) |
| `H` | Signalhorn (schaltet den Ton bei Bedarf ein) |
| `M` | Ton an/aus |
| `F` | Vollbild |
| `Esc` / `P` | Pause |
| Maus/Finger in Außenansicht | Ziehen zum Drehen, Mausrad zum Zoomen, Doppelklick zum Zurücksetzen |

## 8. Prüfungen (Stand: Alpenstrecke mit Höhenprofil und Tunneln)

### Automatisch

- `node scripts/check-world.mjs`: **alle Prüfungen bestanden** (Exit-Code 0), 4 Strecken,
  62 Bahnhöfe, 9 Regionen. Geprüft werden weiterhin Koordinaten und Höhen aller Bahnhöfe,
  Haltefolge und -abstände, Länge und Maßstab (1:10 im Bereich 1:8 bis 1:12,5), Auslauf für
  Zielbahnhöfe, Krümmung ≤ 1/650, lückenlose Abschnittslagen, vollständiges Landschaftsprofil
  alle 50 m, Stadtgebiete je Bahnhof, Siedlungsgrenzen, Flüsse, Seen, Brücken, Überführungen,
  Wahrzeichen, Windräder, Abschnittsdaten und die Verknüpfung der Strecken.
  Neu dazu: Neigung ≤ ±22 ‰ (Fahrphysik und sichtbare Abschnitte), gültige Höhenlage und
  Längsneigung an jeder 20-m-Probe, Höhensprünge an Abschnittsgrenzen < 1 cm (gemessen max.
  0,04 mm), Übereinstimmung des 0,25-km-Neigungsprofils mit den Abschnittsneigungen,
  waagerechte Bahnsteige, Trassenhöhe = Bahnhofshöhe, gerade Tunnelabschnitte, Tunnel in jedem
  Abschnitt, Kammhöhe über der Röhre (> 7,8 m; in der Mitte > 12 m), nahtloser Anschluss
  Kamm/Hang bei ±5,2 m, freie Portalzufahrten sowie keine Siedlungen, Überführungen, Brücken
  oder Windräder im Tunnelbereich. Dazu kommen: Wasserspiegel über Flussbett und Seegrund und
  unter dem Gleis, lückenlose Geländefläche im Korridor vor, auf und nach jedem Portal, keine
  Kammfläche in der Portalwand, kein hoher Geländekeil direkt neben dem Portal (< 0,6 m in
  6,2 m Abstand) und ein seitlich auslaufender Tunnelhügel.
  Ergebnis Alpenstrecke: 12,04 km, 200 Abschnitte, max. 22,00 ‰, Bahnhofshöhen 0 / 46,0 /
  24,0 / 97,0 / 126,9 m; Tunnel Otterfing (−9,4 ‰), Tunnel Isarwinkel (+20,5 ‰), Tunnel Klamm
  (+16,9 ‰). Die anderen Strecken: max. 21,90 ‰, Endhöhen 480,8 / 20,0 (max. 80,0) / 414,8 m.
- `npm run build` (Vite 5.4.21): erfolgreich, Exit-Code 0; Einzeldatei ca. 1,0 MB.
  Hinweis: Das Haupt-Bundle ist wegen Three.js größer als 500 kB (Warnung, kein Fehler).

### Browser (Cloud-Chromium, WebGL 2, Software-Renderer, Dev-Server)

Geprüft mit Screenshots (`qa/alpen-*.png`, nicht im Repository) und Debug-Hooks:

- **Auswahl:** Vier Strecken; die vierte ist „München – Mittenwald · Alpen · 12 km im Spiel ·
  5 Halte“ mit „real ca. 110 km“. In der Kartenvorschau erscheinen die fünf Halte südlich von
  München und die Zielmarke; Startknopf „ICE 4 · München → Mittenwald“.
- **Fahrt (Live-Stück im Tunnel Isarwinkel):** Außenansicht, ab km 6,44 mit ca. 120 km/h.
  In 1,8 s: km 6,46 → 6,63, Tunnelblende 0 → 0,58 → 1,00, Fahrplanzeile wechselt von
  „Wetterstein & Ammergauer Alpen“ zu „Tunnel Isarwinkel“, Wagenhöhe 34,5 → 38,0 m,
  Längsneigung 20,5 ‰, HUD „Neigung +20,5 ‰ · Höhe 35 → 38 m“, 21 geladene Abschnitte,
  keine Seitenfehler. Beim Bergen der Steigung sank die Geschwindigkeit im Rollen leicht
  (120 → 115 km/h).
- **Tunnel und Portale (Screenshots):** Portal 1 und Portal 3 aus der Verfolgung, Portal 2 aus
  Führerstand und Verfolgung, Röhre 2 innen aus Führerstand und Außenansicht. Sichtbar:
  Portalwand mit Bogenkranz und Schild, Röhre mit Auskleidung, Rippen, Gehweg, Handlauf,
  Leuchten und Fahrdraht, warmes Licht, Bäume auf dem Kamm. Die Außenansicht zeigt im Tunnel
  die schmale Frontansicht in der Röhre. Nach den Korridor- und Portal-Fixes: Portal 2 ohne
  Querwand und mit weichen Hängen (Führerstand), sauberes Portal 3 (Führerstand). Nach dem
  Entfernen des schwebenden Schultergesimses: Portal 2 aus der Führerstandansicht bei km 6,555
  mit freier Öffnung, sauberen Wangenmauern und Sockelabschluss.
- **Außenansicht bei der Einfahrt (Screenshots, pausiert bei 120 km/h):** Standard-Außenkamera
  auf dem Weg zu Portal 2: bei km 6,44 Blick geradeaus auf Portal, Kamm und Bäume; bei
  km 6,51 Nahansicht des Portals mit Schild „TUNNEL ISARWINKEL“, freier Bogenöffnung und Blick
  in die beleuchtete Röhre; bei km 6,53 schräger Blick auf Portal und Hang; bei km 6,54 Schwenk
  zurück zum Zug; bei km 6,55 normale Zugansicht, kurz bevor die Röhrenblende einsetzt (0,02).
  Im Stand bei km 6,44 (0 km/h) zeigt die Außenansicht den Zug statt der Portalansicht. Der
  Schwenk zurück läuft über 22 m und ist bei 120 km/h rund 0,7 s lang; die Röhrenblende
  beginnt erst danach. Einzelne Frames mitten im Schwenk zeigen den Hang neben dem Gleis.
- **Wasser:** Ammersee in erhöhter Sicht über dem Bahnhof: Wasserfläche liegt sichtbar im Tal
  (Spiegel 1,70 m unter dem Gleis). Elbe-Brücke auf Hamburg–München bei km 1,45 aus der
  Verfolgung: Fluss Wasser links neben der Brücke sichtbar. Die Wasserhöhen folgen der
  Trassenhöhe (Spanne 138–413 m auf Frankfurt–München, 0–474 m auf Hamburg–München).
- **Kartenauswahl:** Zielmarke „Ziel · Mittenwald“ liegt rechts neben dem letzten Halt und
  überdeckt keine Zwischenhalte.
- **Höhenprofil und HUD:** Kurve mit Halten, drei Tunnelbändern und roter Zugmarke;
  Beschriftung „Höhenprofil · 5 Halte“; im Tunnel „Tunnel Isarwinkel“; Bergfahrt bei km 11,3
  mit „Höhe 118 m“ und „+20,5 ‰“ (Screenshot). Live-Wert im Tunnel: Höhe 50 m bei km 7,21.
- **Umgebung der Alpenstrecke:** Holzkirchen (Bahnsteig, Dach, Dorf), Lenggries (Bahnsteig im
  grünen Tal), Garmisch-Partenkirchen (Empfangsgebäude, Bahnsteig, Berge), Mittenwald (Dorf im
  Tal, Hänge ohne Häuserreihen); Alpenpanorama hinter Mittenwald.
- **Andere Strecke (Stichprobe):** Hamburg–München, km 31,2, 180 km/h: Engine `3d`, Profil mit
  26 Halten, Höhe 164 m, Neigung +1,4 ‰, Wagenhöhe 164 m, keine Seitenfehler.
- **Einzeldatei:** `/db-simulator-3d.html` nach dem letzten Build: vier Strecken, Alpenstrecke
  gestartet, Engine `3d`, fünf Halte, drei Tunnelbänder, Beschriftung „Höhenprofil · 5 Halte“,
  keine Debug-Hooks, keine Seitenfehler.
- **Während der Prüfung gefunden und behoben:**
  - Die Kammfläche schloss die Portalöffnung mit einer grünen Geländefläche, weil das Feld vor
    dem Portal bis zur ersten Kammstützstelle gebaut wurde. `lidQuadAllowed` überspringt
    dieses Übergangsfeld jetzt; die Portalöffnung zeigt die Röhre.
  - Der Tunnelhügel war zu hoch und steil; jetzt flachere, breitere Kämme (36/46/38 m, Fuß
    72/92/76 m), Innenrampe 72 m, Seitenrampe 56 m und dichterer Baumbewuchs auf dem Kamm.
  - In Mittenwald standen Häuserreihen wie Treppen am Hang; alpine Gebäude entstehen jetzt nur
    bis 12 m über Gleis und bei höchstens 4,5 m Höhenunterschied im ±8-m-Umfeld.
  - Die mittlere Beschriftung unter dem Höhenprofil zeigte am Ziel den Ortsnamen doppelt; sie
    lautet jetzt „Höhenprofil · n Halte“.
  - Wasserflächen lagen auf angehobenen Strecken fest auf Höhe 0 und waren im Gelände begraben;
    jetzt folgen Flüsse und Seen der örtlichen Trassenhöhe.
  - Am Korridor |d| < 5,2 m gab es an den Portalen Geländelücken, und eine Kammfläche kreuzte
    die Portalwand. Stützstellen an Portalvorder- und -rückseite und eine Prüfung auf Flächen in
    der Torwand schließen das jetzt.
  - Das Portalgesims kreuzte als durchgehendes Band die Bogenöffnung; die geteilte Zwischenlösung
    schwebte über den Wangenmauern. Jetzt entfällt das Schultergesims ganz, die Öffnung bleibt
    frei und die Wangenmauern enden mit ihrem Sockelabschluss bei 4,55 m.
  - Neben den Portalen stand eine steile Geländewand am Gleis; der Tunnelhügel läuft quer über
    30 m aus (Prüfung: unter 0,6 m in 6,2 m Abstand).
  - Die Standard-Außenkamera zeigte bei der Einfahrt nur den Zug, nicht das Portal; jetzt blickt
    sie bei Fahrt auf Portal und Berg. Bei Stillstand, langsamer Fahrt und im kurzen Schwenk
    zum Zug ist die normale Außenansicht zu sehen; Portal- und Röhrenblende überlappen nicht
    mehr (vorher drehte die Kamera auf den letzten Metern um etwa 140° in wenigen Frames).
  - Der HUD-Tunnelname endete zu früh (14 m vor dem Portal); jetzt gilt er bis 28 m davor.
  - Bauernhöfe hatten keine Alpengrenze; jetzt gelten dieselben Grenzen wie für andere
    Gebäude in den Alpen.
  - Die Zielmarke in der Kartenauswahl lag über Zwischenhalten; jetzt steht sie oben rechts
    neben dem letzten Halt.

### Nicht oder nur eingeschränkt geprüft

- **Komplette Echtzeitfahrt München–Mittenwald:** nicht durchgehend gefahren; geprüft wurde
  ein Live-Stück (ca. 170 m) mit Sprüngen zu Prüfpunkten.
- **Alle Tunnel mit allen Kameras:** Röhre und Portale per Screenshot geprüft, aber nicht jeder
  Tunnel in jeder Kamera und nicht in voller Fahrt.
- **Bildrate:** Der Cloud-Browser rendert ohne GPU; auf echter Hardware nicht gemessen. Die
  zusätzlichen Rippen, Leuchten, Bäume und Kammflächen sind nicht auf Performance unterwegs
  gemessen.
- **Ton, Mobil-Layout des Höhenprofils, 2D-Fallback, `file://`-Aufruf der Einzeldatei:**
  nicht geprüft.
- **Höhenprofil auf allen Strecken:** vollständig rechnerisch geprüft; im Browser nur für
  München–Mittenwald und als Stichprobe für Hamburg–München angesehen.
- **Frühere Prüfungen** zu Brücken, Überführungen, Bahnhöfen und Alpenpanorama gelten weiter;
  sie wurden in dieser Runde nicht einzeln wiederholt.

## 9. Nächste Schritte

1. **Mehr Strecken (M6):** Karlsruhe–Stuttgart, Dresden–Berlin/Dresden–München, Köln–Hamburg
   als weitere `LINES`-Einträge; das Planungsmodul ist darauf ausgelegt.
2. **Umstieg im Bahnhof:** an Halten aussteigen und mit einer anderen Linie weiterfahren,
   statt über die Auswahl neu zu starten.
3. **Tunnel-Ausbau:** weitere Tunnel auf anderen Strecken, gekrümmte Röhren, zweigleisige
   Querschnitte und an echte Streckenführungen angenäherte Lagen.
4. **Open-Data-Einbindung:** echte Bahnstreckenführungen und Höhenmodelle nach Lizenzprüfung,
   getrennt von den eigenen Daten.
5. **Ausbau der Städte und Bahnhöfe:** mehr Details (Straßenraster, Kreuzungen, Passagiere,
   Zugzielanzeiger), Steuerung im Führerstand.
6. **Deutschlandweites Netz:** Planungskonzept für fünf Hauptkorridore, zentrale
   Streckendatenbank und schrittweise Umsetzung in [NETZPLANUNG.md](NETZPLANUNG.md).

## 10. Visuelle Überarbeitung – Nachtpass (Grafik, Modelle, Animationen)

Ziel: deutlich mehr Detail und Lebendigkeit im bestehenden stilisierten Grafikstil, ohne
Funktionen zu entfernen. Die Welt blieb während der ganzen Runde startbar; nach jeder
größeren Änderung liefen `node scripts/check-world.mjs`, `npm run build` und eine
Sichtprüfung im Entwicklungsbrowser.

### Züge (`src/sim3d/trainModel.js`)
- Räder sind jetzt echte, mehrteilige Instanzmodelle mit Radscheibe, Nabe, sechs Schrauben
  und einer hellen Speichenmarkierung; die Rotation ist über `update()` an die Geschwindigkeit
  gekoppelt und dadurch auch aus der Ferne sichtbar. Alle vier Zugvarianten nutzen diesen Baukasten.
- Drehgestelle ergänzt um Sekundärfedern, Achslager, Bremszangen, Querstreben, Luftfedern und
  Längslenker.
- Dächer ergänzt um Lüftungs- und Klimageräte mit Lamellen, Kühlgebläsen, Funkantenne,
  Wirbelstrombremsen-Modul, Revisionsklappen und Dachlaufstegen (Mittel- und Endwagen).

### Städte und Gebäude (`src/sim3d/world/buildings.js`)
- Fenster haben echte 3D-Simse, Stürze und Sprossen; Wohnhäuser zusätzlich Fensterläden,
  Sockel, Gesimse, Eingangsrahmen mit Vordach, Regenfallrohr, Gauben und zwei Kamine.
- Mehrgeschossige Häuser und Blöcke haben Balkone mit Geländer, Pfosten und Blumenkästen;
  Läden haben Schaufensterrahmen, Markisen und Türrahmen.
- Frankfurt erhält eine eigene Skyline aus neun unterschiedlich geformten Türmen
  (Pyramiden-, Rundturm-, Zwillings-, Kronen- und Stufentürme), dazu Sockel- und Blockbebauung.
  Der Berliner und Stuttgarter Fernsehturm sind jetzt zwei verschiedene Bauwerke.
- Für sieben Großstädte (Frankfurt, München, Berlin, Hamburg, Köln, Stuttgart, Karlsruhe) sind
  eigene Fassaden-, Dach- und Dichtepaletten angelegt. Auf den vorhandenen Strecken sind sechs
  davon sichtbar; Karlsruhe ist für eine künftige Strecke vorbereitet.
- Nach dem Audit behobene Platzierungsfehler: Fundamente rechnen jetzt relativ zur
  Gebäudebasis (vorher lagen Sockel auf Hügeln zu hoch), die Frankfurter Skyline hat ein
  durchgehendes, auf 144 × 152 m vergrößertes Sockelgeschoss, Säulenpappeln sind an ihrer
  Krone verankert statt im Boden versunken, Balkone sitzen auf der tatsächlichen Fensterreihe,
  Reihenhäuser erhalten zur Geschosszahl passende Höhe, und der Berliner Fernsehturm schließt
  ohne Spalt an seine Kugel an. Die alten, doppelten Dachgeräte der Züge wurden entfernt.

### Landschaft und Vegetation (`src/sim3d/chunks.js`, `src/sim3d/materials.js`)
- Laubbäume: neunteilige, asymmetrische Kronen; zusätzliche Baumart Säulenpappel; Fichten mit
  fünf unregelmäßigen, überhängenden Nadelquirl-Etagen; Stämme mit drei sichtbaren Hauptästen;
  Büsche aus vier Blattballen. Mehr Bäume pro Abschnitt, weiterhin vollständig instanziert.
- Wind-Shader für alle Baumkronen, Pappeln, Nadelbäume und Büsche (Vertexverschiebung plus
  leichte Helligkeitsmodulation, Weltzeit-gesteuert).
- Gleis: vier Klemmplatten je Schwelle als eigene Instanzgeometrie, helleres Schotter-Material.

### Himmel, Licht, Wasser (`src/sim3d/environment.js`, `src/sim3d/materials.js`)
- Himmel: blaueres Horizontblend, zwei Wolkenschichten (Haufenwolken und hohe Cirrusstreifen),
  warmer Dunstsaum und Sonnenglanz; Wolken ziehen weiter mit der Zeit.
- Wasser: neuer Wellen-Shader auf der Standard-Wasserfläche (drei überlagerte Wellenbewegungen
  verändern die Normale, dadurch wandern Reflexionen und Glanzlichter).
- Wind- und Wasser-Zeit werden im Render-Takt von `TrainWorld.js` gesetzt.

### Geprüft
- `node scripts/check-world.mjs`: 4 Strecken, 62 Bahnhöfe, 0 Fehler; `npm run build` inkl.
  Einzeldatei-Build erfolgreich (1023 kB).
- Entwicklungsbrowser (Software-WebGL): ICE 4 in Frankfurt (Außen-, Führerstand- und
  Verfolgerkamera, Frankfurt-Skyline), München Hbf (Frauenkirche, Alpenpanorama), ländliche
  Szene bei Ulm; IC 2 in Berlin (Führerstand, Außenansicht) und bei Live-Fahrt mit ca. 159 km/h
  (Tempolampen, Überführung, Dorfkirche, Wind in Bäumen). Türen öffnen/schließen animiert,
  Räder drehen, keine JS-Fehler in der Konsole.
- **Nicht geprüft:** ICE 3 und ICE Spezial wurden in dieser Runde nicht einzeln im Browser
  angesehen (gemeinsamer Baukasten, Build fehlerfrei). Performance auf echter GPU nicht
  gemessen; im Software-Renderer griff die adaptive Auflösung auf 0,5 wie zuvor.
- **Offen (in Abschnitt 11 umgesetzt):** keine animierten Straßenfahrzeuge, keine Passagiere, keine Zugsicherung/LOD-Stufen
  für Gebäude; Brücken, Tunnel und Bahnhofsgebäude wurden nicht grundlegend umgebaut.

## 11. Offene Punkte aus dem Nachtpass – Straßen, Verkehr, Reisende, Signale, LOD

Alle damals offenen Punkte wurden in einem zweiten Durchgang gebaut. Der stilisierte
Grafikstil blieb unverändert; geprüft wurde wieder mit `node scripts/check-world.mjs`,
`npm run build` und Sichtprüfungen im Entwicklungsbrowser (Software-WebGL).

### Straßen, Parks und Stadtviertel (`src/sim3d/world/streets.js`, `buildings.js`)
- Neues, reines JS-Raster für Städte (21 × 19 m Zellen): Quer- und Längsstraßen auf jeder
  dritten Zellreihe, dazwischen 2×2-Blöcke. Straßenzellen werden nicht mehr überbaut, sondern
  als Fahrbahn, Bürgersteig, Bordstein, Grünstreifen, Mittellinien, Zebrastreifen, Laternen
  und Straßenbäumen ausgelegt.
- Jede vierte Blockecke ist in Großstädten ein kleiner Park mit Platz, Brunnen (Wasser-Shader),
  Bänken, Blumenbeeten und Bäumen.
- Städte kompensieren die Fläche der Straßen- und Parkzellen mit höherer Baudichte und
  Doppelhäusern (zwei schmalere Reihenhäuser je Zelle), damit sie nicht dünner wirken als
  vorher. Jede Zelle gehört genau einem Abschnitt, damit an Abschnittsgrenzen nichts doppelt
  gebaut wird. Wahrzeichen-Freihaltungen wurden vergrößert (Skyline 132 × 104 m, übrige
  58 × 52 m), damit Straßen nicht in Sockel oder Fundamente laufen.
- Stadtteile: München-Altstadt (mehr Wohnblöcke, weniger Türme/Hallen), Berliner Außenring
  als Plattenbau mit durchgehenden Fensterbändern und 4–6 Geschossen, Frankfurter
  Bahnhofsviertel (mehr Blöcke), Hamburger Kontorhäuser (mehr Hallen).

### Fahrzeuge (`src/sim3d/world/traffic.js`)
- Pkw, Transporter und Linienbusse als vertexgefärbte 3D-Modelle (Räder, Fensterbänder,
  Scheinwerfer, Rücklichter), je Abschnitt und Art ein `InstancedMesh` mit Instanzfarbe.
- Geparkte Fahrzeuge am Fahrbahnrand und fahrende Fahrzeuge auf Quer- und Längsstraßen
  (Rechtsverkehr, Spur ±1,33 m, Parkbuchten ±3,4 m, Geschwindigkeit 6–10 m/s, Höhen aus
  der Geländetabelle) sowie drei Fahrzeuge je Straßenüberführung (Fahrt über Deck und Rampen).
  Fahrzeuge einer Überführung gehören nur noch zum Abschnitt ihrer Mitte. Busse fahren
  vereinzelt auf Längsstraßen; bewegte Fahrzeug-Meshes sind vom Frustum-Culling ausgenommen,
  weil ihre Hüllkugel sonst veraltet.
- Bewegung wird nur in nahen Abschnitten (Detailstufe 0) aktualisiert.

### Reisende (`src/sim3d/people.js`, `station.js`)
- Wartende einzeln und in Gruppen (Blick zum Gleis oder seitlich), teils mit Koffer und Rollen;
  Sitzende auf den echten Bankpositionen; gehende Personen mit Hin- und Rückweg und leichtem
  Wippen. Körper (Haut, Haare, Hose, Schuhe) und Oberteile sind getrennte Instanz-Meshes,
  damit die Kleidung je Person gefärbt werden kann.
- Neue Bahnhofsausstattung: Fahrkartenautomaten (Bildschirm, Bedienfeld, Leuchte),
  Info-Vitrinen mit Reiseplakat, Pflanzkübel mit Strauch und Blüten, Fahrradständer am
  Bahnsteigende (Metro- und große Bahnhöfe) sowie eine große Fassadenuhr am Hauptbahnhof
  mit Bogenhalle. Bahnhofs-Punktbauteile (Laternen, Schilder, Bänke, Automaten …) gehören
  genau einem Abschnitt; Wartende stehen im freien Bahnsteigbereich vor der Möblierung.

### Brücken, Überführungen, Oberleitung, Signale (`structures.js`, `geo.js`, `chunks.js`)
- Brückenart richtet sich nach der Flussbreite: Bogenbrücke ab 44 m (Rippen, Hänger,
  Windverband, Querriegel, steinerne Bogenanfänger), Fachwerkbrücke ab 26 m (Pfosten,
  Diagonalen, Ober-/Untergurte, Querriegel), sonst Vollwandträger mit Aussteifungsrippen.
  Dazu Geländerpfosten auf dem Deck und Laternen an beiden Brückenenden.
- Der Main verläuft jetzt bei Frankfurt und wird auf Frankfurt–München über eine Bogenbrücke
  gequert; `check-world.mjs` bestätigt die Strecken weiterhin ohne Fehler.
- Oberleitungsmasten sind jetzt zweibeinige Fachwerkmasten mit Quer- und Diagonaldruck,
  Ausleger und Spanngewichten an jedem dritten Mast.
- Ks-Signale haben eine dynamische Stellung: grün vor dem Zug, rot bis 640 m dahinter,
  gelb weiter zurück (eigene aktive Linse mit wechselndem Material).

### Detailstufen (`chunks.js`, `WorldStreamer.js`)
- Nahe Abschnitte (bis 2 Abschnitte Abstand) zeigen alle Kleinteile (Fensterdetails,
  Regenrohre, Balkongeländer, Schienenklammern, Baumstämme, Büsche, Straßenbäume, Reisende,
  Fahrzeuge) und die vollen Baumkronen. Ferne Abschnitte blenden diese Details aus und
  tauschen Laub-, Pappel- und Nadelkronengeometrien gegen stark vereinfachte Low-Poly-Kronen.
- Fahrzeuge und gehende Personen werden nur in nahen Abschnitten bewegt; Signale werden in
  allen geladenen Abschnitten aktualisiert, damit die Stellung beim Heranfahren stimmt.
- `getDebug()` meldet jetzt zusätzlich `drawCalls`, `triangles` und `geometries`.

### Geprüft (Entwicklungsbrowser, Software-WebGL, Qualitätsstufe 0,5)
- `node scripts/check-world.mjs`: alle Prüfungen bestanden; `npm run build`: Einzeldatei 1048 kB.
- Frankfurt–München mit ICE 4: Frankfurt Hbf (Bahnsteig mit Wartenden, Koffer, Sitzenden auf
  Bänken, Automaten, Vitrinen, Pflanzkübel, Fachwerkmasten), Stadtansicht mit Straßen,
  Zebrastreifen, Laternen, parkenden und fahrenden Fahrzeugen, Main-Bogenbrücke, Neckar-
  Fachwerkbrücke, Amper-Vollwandbrücke, Überführung mit Fahrzeugen, München Hbf.
- Berlin–Köln mit ICE 3: Berlin Hbf mit Bogenhalle und Fahrgästen, Stadtansicht mit Straßen,
  Fahrzeugen und Blöcken im Außenring.
- Frankfurt–München mit ICE Spezial: Fahrzeug am Bahnsteig in Außen- und Verfolgeransicht.
- Messwerte in diesen Szenen: 17–21 geladene Abschnitte, 108–470 Draw Calls, rund 0,2–0,8 Mio.
  Dreiecke, 274–706 Geometrien. In Frankfurt (21 Abschnitte) 1043 Fahrzeug-Instanzen
  (852 Pkw, 178 Transporter, 13 Busse), davon 316 fahrend, 34 gehende Personen und 46
  statische Reisenden-Meshes; keine doppelt gebauten Fahrzeuge an Abschnittsgrenzen,
  bewegte Fahrzeug- und Personen-Meshes ohne veraltetes Frustum-Culling. Detailstufen
  geprüft: nahe Abschnitte 6/6 Details sichtbar und volle Kronen, ferne 0/6 Details und
  Low-Poly-Kronen. Signale wechselten an drei Zugpositionen die Stellung (grün → rot),
  `windTime`/`waterTime` liefen in zwei Wasseraufnahmen weiter (98,0 → 102,75). Keine
  JS-Fehler in der Konsole. Nach dem Audit nachgeprüft: Straßenbild Frankfurt mit
  Doppelhäusern, Bussen und parkenden Fahrzeugen sowie Bahnsteigansicht Frankfurt.
- **Teilweise / nicht geprüft:** Laufruhe und Bildrate auf echter GPU nicht gemessen
  (Software-Renderer griff wie zuvor auf Qualitätsstufe 0,5 zurück); Wellen- und Windbewegung
  nur im Standbildvergleich geprüft, nicht im Bewegtbild; gehende Personen haben keine
  Beinanimation (nur Wippen); Passagiere gibt es nur auf Bahnsteigen, nicht auf Vorplätzen;
  Fahrradständer und Fassadenuhr wurden nicht einzeln im Bild angesehen.
- **Weiter offen (nicht Teil dieses Durchgangs):** weitere Korridore (M6), Umstiege/Umleitungen,
  Open-Data-Anbindung, Detailstufen für einzelne Gebäudeteile (bisher nur Abschnittsstufe),
  Fahrzeuge auf Landstraßen und innerörtliche Nebenstraßen.

## 12. Durchgang 02 – Fahrzeuge, Sound, Böschungen und ein Tiefland-Fehler

Schwerpunkt dieses Durchgangs waren vier Bereiche mit direkt sichtbarem bzw. hörbarem Nutzen:
Fahrzeugfronten, Fenster mit Blick in den Fahrgastraum, ein vollständiges synthetisches
Soundsystem und die Überführungsböschungen. Bei den Tests kam ein schwerer Geländefehler
hinzu, der sofort behoben wurde.

### Fahrzeugfronten je Baureihe (`src/sim3d/trainModel.js`)
- Bisher teilten sich alle Züge eine einzige Nasenform. Jetzt hat jede Baureihe eigene
  Parameter (`spec.nose`: Spitzenbreite, Spitzenhöhe, Absenkung, Breitenverlauf, Querschnitt)
  und eine eigene Nasenlänge:

| Baureihe | Nasenlänge | Spitze | Charakter |
| --- | --- | --- | --- |
| ICE 4 | 5,4 m | breit (22 % der Wagenbreite), hoch (24 % des Querschnitts) | kurz, hoch, stumpf |
| ICE 3 | 7,0 m | 17 %, 16 % | lang, rund, flach |
| IC 2 | 4,4 m | 20 %, 55 % | hohe Doppelstockfront, steil |
| ICE Spezial | 7,6 m | 10 %, 10 % | sehr lang und spitz |

- Scheinwerfer, Zierstreifen, Führerstandsscheibe und Kupplung sitzen weiterhin auf der
  parametrierten Karosserie und folgen der neuen Kontur (im Bild geprüft).

### Fenster mit Blick in den Fahrgastraum (`textures.js`, `trainModel.js`)
- `makeSaloonTexture(doubleDeck)` (512 × 256) ersetzt das fast schwarze Fensterglas: helle
  Decke mit Lichtband, Gepäckablage, helle Fenster der Gegenseite, Sitzreihen mit Kopfstützen,
  Haltestangen, Fahrgast-Silhouetten, diagonale Glasreflexe und Randabdunklung. Der IC 2 hat
  eine eigene Doppelstock-Variante (tiefere Sitzreihen, kürzere Fenster).
- Das Material ist jetzt ein `MeshPhysicalMaterial` mit Textur, Clearcoat und Umgebungs-
  reflexion; der ICE Spezial behält seinen warmen Farbton. Die Texturen werden beim Abbau
  des Zuges mit freigegeben (`mats.textures`, Material-Schleife mit `isMaterial`-Prüfung).
- `makeVestibuleTexture()` (128 × 256): warmer, beleuchteter Vorraum mit Gang, gelber
  Haltestange und Trittkante. Er liegt als eigene Fläche (`mats.vestibule`) in jeder Türnische
  hinter den Türblättern und wird sichtbar, sobald die Türen auffahren.

### Soundsystem (`src/simulator/audio.js`, `DbSimulator.jsx`)
- Vollständig neu geschriebene Web-Audio-Synthese (keine Audiodateien), rund 15 Quellen:
  tiefes Rollen (Tiefpass-Rauschen), Roll- und Laufgeräusch (Bandpass, wandert mit dem Tempo),
  Fahrtwind (Hochpass, steigt quadratisch mit der Geschwindigkeit), Traktionsstrom
  (Sägezahn + Dreieck, lastabhängig) mit leisem Inverter-Pfeifen, Bahnhofsatmosphäre
  (nur im Umkreis von 260 m um einen Bahnhof und unter 40 km/h, mit langsamer
  Frequenzwanderung), Bremsenquietschen
  (nur beim Bremsen unter etwa 75 km/h), Türsignal und Türklack beim Schließen bzw. Öffnen,
  Hinweis-Zweiklang bei Wechsel des nächsten Halts in Fahrt und ein Zweiklang-Signalhorn.
- Alle Pegel werden mit `setTargetAtTime` geglättet; die Dynamikkompression verhindert
  Übersteuern. Die Perspektive geht ein: im Führerstand sind Rollen und Wind gedämpft.
- `update(drawState, playing)` ersetzt das alte `(ratio, active)`; Taste `H` löst das Horn aus
  (und schaltet den Ton ein, falls nötig). Die Tastenliste im Startdialog nennt `H`.
- Die Bahnhofsnähe kommt als eigenes Feld `stationDist` (Abstand zum nächsten Bahnhof in
  Metern) aus `DbSimulator.jsx`; `stationName` allein ist der nächste Haltebahnhof und wäre
  als Bedingung falsch. Das Tempo wird auf 260 km/h bezogen, der ICE Spezial bleibt darüber
  auf dem Höchstwert.

### Überführungsböschungen (`world/structures.js`)
- Die Rampen hatten senkrechte grüne „Vorhänge“ statt Böschungen. Jetzt fallen echte Schrägen
  vom Fahrbahnrand ins Gelände ab (Breite aus Höhendifferenz, höchstens 13 m, Neigung etwa
  1 : 1,45) mit einem zweiten, flacheren Übergangsstreifen in hellerem Grün.
- Auf der Böschungskante liegt eine Schutzplanke (Rundstab + Pfosten je Rammenteil), wo die
  Straße mehr als 1,4 m über dem Gelände verläuft.
- An Überführungen werden Bäume jetzt im Bereich ±19 m längs und bis 64 m quer zur Straße
  freigehalten, Sträucher im Bereich ±19 m und bis 16 m quer. Vorher wuchsen Bäume und
  Sträucher in die verbreiterten Böschungen (Audit-Nachbesserung).
- Das Front-Logo neigt sich nicht mehr fest mit 0,64 rad, sondern folgt der Steigung der
  Nasenoberseite an seiner Position (aus der Höhenänderung über 16 cm berechnet).

### Behobener Fehler: Horizontfläche verdeckte Tiefland
- Beim Testen auf Frankfurt–München (etwa km 2–3) lag die riesige grüne Horizontfläche
  (`groundDisc`) fest auf −1,98 m und damit über der Trasse (dort −7,5 bis −10 m). Sie
  verdeckte Landschaft, Gleis und Zug vollständig; es war nur eine grüne Fläche mit
  Baumspitzen zu sehen.
- Die Fläche folgt jetzt der örtlichen Trassenhöhe (`focus.y − 4,6`, also wie zuvor knapp
  unter dem Wasserspiegel). Im Bild geprüft: Dorf, Kirche, Haltepunkt mit Person, Felder,
  Bahnsteig und ICE 4 sind dort wieder vollständig sichtbar.

### Geprüft (Entwicklungsbrowser, Software-WebGL, Qualitätsstufe 0,5)
- `node scripts/check-world.mjs`: Exit-Code 0. `npm run build`: Einzeldatei 1056 kB.
- Außen- und Seitenansichten aller vier Baureihen (Frankfurt–München, Frankfurt Hbf,
  IC 2 auf offener Strecke, ICE Spezial am Bahnsteig): Fronten klar unterscheidbar,
  Fenster zeigen Innenraum, keine JS-Fehler.
- Offene Türen (ICE Spezial am Bahnsteig, Türwert 0,97): warmer Vorraum hinter den Türen
  sichtbar.
- Überführung bei km 0,70: Vorher-Nachher-Bild (`qa/m2-base-ice4-out.png` gegen
  `qa/m2-overpass-after.png`): schräge, zweifarbige Böschungen statt grüner Wände, Front
  des ICE 4 kürzer und höher.
- Fahrt mit 235 km/h (ICE 4, km 5–5,9): Außenansicht mit Tempolinien, Führerstand mit
  Instrumentenanzeige 250 km/h, Blickfeldweitung auf 64°, 292 Draw Calls, keine Fehler.
- München–Mittenwald (ICE 3, km 4,2): Tunnelportal mit Schild, Berg, Nadelwald und Bahnsteig
  vollständig verbunden; Führerstand mit Alpenblick.
- Tiefland bei km 2–3 nach der Korrektur: vollständige Szene sichtbar.
- Sound: Ein- und Ausschalten sowie Taste `H` ohne Fehler im Browser ausgeführt.
- Nach dem Audit nachgebessert und erneut gebaut (`check-world` Exit 0): Bahnhofsatmosphäre
  über `stationDist`, Freihaltung an Überführungen, Logo-Neigung aus der Nasenform,
  vereinfachte Tempo-Normierung im Sound.
- **Nicht geprüft / offen:** Der Klang wurde nicht angehört (nur Laufzeitfehler und
  Zustandswechsel geprüft; der Auditor hat die Pegel mit einer Web-Audio-Attrappe geprüft);
  Bildrate auf echter GPU nicht gemessen. Die Verfolgerkamera
  taucht an der Überführung (km 0,70) kurz in das Widerlager ein. Am IC 2 sind an der
  Nasenspitze kleine rote Streifenreste sichtbar. Ein begehbarer Innenraum, Tageszeiten
  und Wetter gehören nicht zu diesem Durchgang; M6, Umstiege und Open Data bleiben offen.

## 13. Durchgang 03 – Alle 62 Bahnhöfe nach realen Vorbildern

Auftrag: Jeder Bahnhof an den vier Strecken soll so aussehen wie sein reales Vorbild – im
gleichen comic-haften Stil wie der Rest der Welt. Umgesetzt ohne neue Abhängigkeiten.

### Vorgehen
- Für alle 62 Bahnhöfe wurden zuerst Eckdaten des echten Gebäudes recherchiert (Baujahr,
  Bauart, Farben, Dachform, Turm, Bahnsteighalle, Besonderheiten).
- Neue Stiltabelle `src/sim3d/world/stationStyles.js` (62 Einträge, `STATION_STYLES`,
  `getStationStyle`; Rang-Vorlage als Rückfall). Jeder Eintrag beschreibt Gebäude und Halle
  über Bausteine:
  - Gebäudearten: `hist` (großer Historismusbau), `classic` (klassizistischer Putzbau),
    `brick` (Backstein), `postwar` (Nachkriegsmoderne), `glass` (Glasfassade), `alpine`
    (alpenländisch mit Holz), `halt` (kleiner Haltepunkt), dazu Sonderbauten `hundert`
    (Uelzen), `cube` (Berlin Hbf), `pavilion` (Vaihingen) und `none` (nur Technikhäuschen,
    Allersberg/Kinding).
  - Bauteile: Sockel, Pilaster, Bänder, Fenster (Rundbogen, Rechteck, Band, gar keine),
    Risalit (Giebel, Uhr, Bögen, Kuppel, Laterne, Atlas, Glas, Holz), Portikus, Türme
    (Uhr, Block, Türmchen; Pyramide/Kuppel/Flachdach, Stern), Anbauten (Flügel, Holz-Glas),
    Flughafen-Tower, Lichtkunst (Celle), Fachwerk (Melsungen), Freskenband und Balkon
    (alpin), Hundertwasser-Patchwork mit goldenem Zwiebelturm und Dachbaum.
  - Hallen: `arch` (große Stahlbogenhalle, auch mit Kupferhaut), `vault` (Tonnengewölbe),
    `flat` (Flachdach), `wave` (Wellenschale), `small` (kleiner Unterstand). Die Halle
    bestimmt weiterhin den Bahnsteig (Dach, Stützen, Aufhängung für Schilder).
- `src/sim3d/station.js` neu geschrieben: ein allgemeiner, stilversteuerter Baukasten
  erzeugt aus dem Stil Halle, Gebäude und Ausstattung. Alle Maße bleiben innerhalb der
  Bahnhofszone (Gebäude `x + depth ≤ 33`, Hallen überspannen beide Bahnsteige).
- Bahnhofsnamen: neue helle Schriftvariante `makeStationTitleTexture(name, 'light')` für
  dunkle/gläserne Fassaden; Titel stehen je nach Bauart auf dem Dach, an der Fassade oder
  auf Glas.
- Material: `M.buildingGlass` (helleres Fensterglas) und helle Fensterrahmen/Sprossen,
  damit Fenster im Hallenschatten lesbar sind.
- `chunks.js`: Bäume (bis 32 m Abstand) und Büsche werden in Bahnhofszonen nicht mehr
  gepflanzt (vorher stand ein Busch auf dem Bahnsteig).
- Bestehender Fehler behoben: Die Trägerkästen von Schildern und Tafeln (9–16 cm dick)
  lagen vor der Textfläche und verdeckten sie; jetzt sind sie 1 cm dick, alle Schilder sind
  lesbar.
- `TrainWorld.js`: `api.setOrbit({ yaw, elev, zoom })` nur im Entwicklungsmodus als
  QA-Hilfe (Maus-Ziehen war im Prüfbrowser zu langsam).
- `scripts/check-world.mjs`: neuer Abschnitt 1b prüft alle 62 Stile (Bauart, Dach, Hallentyp,
  Gebäude innerhalb der Zone, Halle über beiden Bahnsteigen, Grenzen von Risalit, Turm und
  Anbau). Ausgabe: „Deutschland-Weltprüfung · 4 Strecken, 62 Bahnhöfe, 62 Bahnhofsstile“.

### Bahnhofsliste (Vorbild → Umsetzung)
| Bahnhof | Reales Vorbild | Im Spiel |
|---|---|---|
| Hamburg Hbf | 1906, Sandstein, zwei Uhrentürme, große Stahlbogenhalle | `hist`, Sandstein, Mittelgiebel mit Uhr, Doppeluhrturm, Bogenhalle mit Kupferhaut |
| Hamburg-Harburg | 1897, Backstein mit romanisch-gotischen Formen | `brick`, roter Backstein, Giebeluhr, Flachdach |
| Lüneburg | 1847, klassizistischer Putzbau mit Sandsteingliederung | `classic`, heller Putz, erhöhter Mittelbau mit Uhr |
| Uelzen | Hundertwasser-Bahnhof (2000), bunte Fassade, goldene Zwiebeltürme, grüne Dächer | `hundert`, Patchwork-Fassade, goldener Zwiebelturm, Dachbaum, Wellendach in Gelb/Weiß |
| Celle | 1922–24, schlichter Massivbau; Lichtkunstbahnhof | `classic`, helle Fassade mit Leuchtstreifen, Uhr |
| Hannover Hbf | 1879, gelber Backstein mit roten Bändern, drei riesige Eingangsbögen | `hist`, gelb/rot, drei Bogenportale im Risalit, Uhr, flaches Glasdach |
| Hildesheim | 1961, niedriger Funktionalismus | `postwar`, helle Fassade, Bandfenster |
| Northeim | 1960er, schlichter Kasten | `postwar` (klein), Glasfront |
| Göttingen | 1854, Sandstein-Rundbogenbau | `hist`, Sandstein, Bogenfenster, Uhr, Flachdach |
| Kassel-Wilhelmshöhe | 1991, gläserne Brückenbau, riesiges flaches Vorplatzdach | `glass`, Glasraster, breites Flachdach mit Stützen |
| Melsungen | Bildungsbahnhof im Fachwerkstädtchen | `halt` mit Fachwerk, kleines Satteldach |
| Bad Hersfeld | 1883, neuromanischer Sandsteinbau mit Uhrgiebel | `classic`, rötlicher Sandstein, Uhr |
| Fulda | 1946–54, breiter Zweiflügelbau, erhöhte Mittelhalle | `postwar`, zwei Geschosse, Mittelrisalit mit fünf hohen Fenstern und Uhr |
| Schlüchtern | 1868, zweigeschossiger Putzbau, Rundbogenfenster | `classic`, Putz, Bogenfenster |
| Gemünden | um 1870, Neorenaissance-Dreiflügelbau | `classic`, Sockel mit Bögen, Mittelrisalit |
| Würzburg Hbf | 1953–61, vollständig verglaste Front, Betonstützen | `postwar`, Glasvorhang, Stützen, Dachschrift |
| Neustadt a. d. Aisch | 1864/65, spätklassizistischer Sandsteinbau | `classic`, Sandstein, Rechteckfenster |
| Fürth | 1863/64, Spätklassizismus, drei Eingangsbögen | `classic`, drei Bögen im Risalit |
| Nürnberg Hbf | 1900–06, Neobarock, Kuppelrisalit | `hist`, Muschelkalk, Kuppel über dem Risalit, Bogenhalle |
| Allersberg | 2006, Haltepunkt ohne Empfangsgebäude | `none`, nur Technikhäuschen, kleiner Unterstand |
| Kinding | 2006, Haltepunkt im Altmühltal | `none`, nur Technikhäuschen, kleiner Unterstand |
| Ingolstadt Hbf | 1957, zweigeschossiger Nachkriegskasten | `postwar`, zwei Geschosse mit Rechteckfenstern, Dachschrift |
| Pfaffenhofen | 1867, bayerischer Standardbau | `classic`, Backsteinband, Bögen |
| Dachau | 1867, Satteldachbau | `classic`, Satteldach, Giebel |
| München-Pasing | 1873, bayerische Neorenaissance | `hist`, Quaderbau, Bögen, Uhr |
| München Hbf | 1958–60, Flachdach-Gleishalle mit hellen Stahlbindern, gläserne Front | `glass`, Tonnengewölbe mit weißen Bindern, Dachschrift |
| Holzkirchen | 1860, Satteldach, Rundbogenfenster | `classic`, Satteldach, Uhr |
| Lenggries | um 1924, alpenländisch mit Giebel und Holz | `alpine`, großes Satteldach, Holzbalkon, Fachwerk |
| Garmisch-Partenkirchen | DB-Gebäude + Zugspitz-Bahnhof aus Glas und Holz | `alpine` mit Holzbalkon, daneben dunkler Holz-Glas-Anbau |
| Mittenwald | 1912, alpenländisch mit Giebel und Freskenband | `alpine`, Satteldach, Freskenband, Holzbalkon, kleiner Unterstand |
| Berlin Hbf | 2006, gläserner Kubus, Tonnendach | `cube`, hoher Glaskubus, Tonnengewölbe mit weißen Rippen, Titel auf Glas |
| Berlin-Spandau | 1998, blaue Glas-Tonnengewölbe, Backsteinpfeiler | `glass` mit Backsteinsockel, Tonnengewölbe |
| Stendal | 1869–71, roter Backstein, zwei hohe Giebel | `brick`, zwei Uhr-/Schmuckgiebel |
| Oebisfelde | 1871, Gründerzeit-Backsteinbau | `brick`, Satteldach, Giebeluhr |
| Wolfsburg | 1957, Funktionalismus der 1950er | `postwar`, Bandfenster, Dachschrift |
| Gifhorn | 1988, eingeschossiger Zweckbau | `postwar` (klein), Glasfront |
| Lehrte | 1844, klassizistischer Putzbau | `classic`, Walmdach, Uhr |
| Minden | 1847/48, Porta-Sandstein, Doppelgiebel mit Türmchen | `hist`, Stufengiebel, Türmchen in der Mitte |
| Herford | 1902, Historismus/Jugendstil, Schieferdach | `hist`, drei Bögen im Risalit, Uhr |
| Bielefeld | 1907–10, Spätjugendstil, vierbogiges Portal | `hist`, Kalkstein, vier Bögen, Uhr |
| Gütersloh | 1951–53, funktionalistische Halle neben Walmdachflügel | `postwar` mit erhaltenem Flügel-Anbau |
| Hamm | 1920, neobarocker Putzbau, große Uhr | `hist`, heller Putz, Uhr im Mittelgiebel |
| Dortmund Hbf | 1952, Funktionalismus mit großer Glasfront | `postwar`, Glasvorhang, Stützen, Dachschrift |
| Essen Hbf | 1952–65, Nachkriegsmoderne mit Hochhaus | `postwar` mit 34 m hohem Blockturm |
| Duisburg Hbf | 1931–34, grauer Funktionalismus; neue Wellenschale (ab 2022) | `postwar`, Wellendach mit Stützen |
| Düsseldorf Hbf | 1932–36, rotbrauner Backstein, rechteckiger Uhrturm | `brick` mit Bänderung, Flachdach-Uhrturm, Bogenhalle |
| Köln Hbf | 1957, gläserne Halle, rote Klinkerwände, dreischiffige Tonnenhalle | `glass`, rotbraune Wände, Glasraster, große Bogenhalle |
| Frankfurt Hbf | 1883–88, gelber Sandstein, Mittelgiebel mit Atlas, Tonnenhallen | `hist`, fünfachsiger Risalit mit Uhr und Atlas, Bogenhalle |
| Frankfurt Flughafen Fernbf | 1999, gläserne Halle, daneben Flughafen-Tower | `glass`, Tonnengewölbe, Titel auf Glas, ATC-Turm |
| Groß-Gerau | 1956/57, Stahlskelett, hohe Glas-Schalterhalle | `postwar`, Glasvorhang, Dachschrift |
| Biblis | 1869, steiles dunkles Satteldach | `halt`, Satteldach |
| Mannheim Hbf | 1872–76, Neorenaissance, Triumphbogen, Glaskuppel | `hist`, drei Bögen, Kuppel über dem Risalit, Bogenhalle |
| Vaihingen (Enz) | 1986–91, runder Glas-Pavillon und roter Backstein-Signalturm | `pavilion`, Glasrundbau, roter Signalturm |
| Stuttgart Hbf | 1914–28, Bonatzbau, Muschelkalk, Uhrturm mit Stern | `hist`, großer Uhrturm mit Stern, Bogenhalle |
| Esslingen | 1882/83, italienische Renaissance, Arkade | `classic`, Arkadenstellung, Bögen, Uhr |
| Göppingen | 1961–64, Nachkriegsmoderne mit Glas-Eingangshalle | `postwar`, verglaster Risalit |
| Geislingen | 1849, Rundbogenstil | `classic`, Bögen, Uhr |
| Ulm Hbf | 1953/2024–27, schwarze Aluminium-Glas-Fassade, Holz-Glas-Atrium | `glass`, dunkle Fassade, Holzgiebel-Atrium, Dachschrift |
| Günzburg | 1853, heller Putzbau, Uhrengiebel | `classic`, Uhr |
| Augsburg Hbf | 1843–46, Spätklassizismus, Portikus, Dachlaterne | `hist`, sechssäuliger Portikus, Laterne |
| Mering | 1910er, niedriger Bau mit Satteldach | `halt`, Satteldach |
| Olching | 1972, niedriger S-Bahn-Bau | `postwar` (klein), kleiner Unterstand |

### Geprüft
- `node scripts/check-world.mjs`: Exit-Code 0 („62 Bahnhöfe, 62 Bahnhofsstile … Alle
  Prüfungen bestanden“). `npm run build`: Exit-Code 0, Einzeldatei 1090 kB.
- Neuer Node-Smoketest `scripts/smoke-stations.mjs` (mit Canvas-Attrappe, Aufruf `node
  scripts/smoke-stations.mjs`): baut alle 463 Abschnitte mit Bahnhofsanteil über alle vier
  Strecken – 0 Fehler; Dreiecke im Schnitt 62–91 Tausend pro Abschnitt, Maximum 161 Tausend.
- Entwicklungsbrowser (Software-WebGL, 1280×720), Seitenansicht vom linken Bahnsteig:
  Hamburg Hbf, Hamburg-Harburg, Lüneburg, Uelzen, Celle, Hannover Hbf, Göttingen,
  Kassel-Wilhelmshöhe, Fulda, Würzburg, Ingolstadt, Nürnberg, München Hbf (Halle),
  Holzkirchen, Lenggries, Garmisch-Partenkirchen, Mittenwald (nur Bahnsteig),
  Berlin Hbf, Berlin-Spandau, Stendal, Wolfsburg, Bielefeld, Hamm, Dortmund, Essen,
  Duisburg, Düsseldorf, Frankfurt Hbf, Frankfurt Flughafen, Mannheim, Vaihingen,
  Stuttgart, Ulm, Augsburg – 33 Bahnhofsgebäude im Bild angesehen, keine JS-Fehler.
  Draw Calls 116–171 in der jeweiligen Szene.
- Vorher-Nachher: Hamburg Hbf vorher (`qa/m2-base-ice4-out.png` u. a., dunkler Kasten mit
  Standardhalle) gegen jetzt (`qa/m3-hamburg2.png` Fassade, `qa/m3-hh-dev.png` Schild).
- Unterwegs gefunden und behoben: verdeckte Schilder (Trägerkästen), Busch auf dem
  Bahnsteig, dunkle Fenster ohne Rahmen, `glass is not defined` beim Fulda-Titel auf dem
  Dach (Titel wird jetzt direkt in den Glas-Beutel gezeichnet; danach erneut geprüft:
  Fulda, Würzburg, München ohne Fehler).
- Nach erneuter Sichtprüfung der Fassaden nachgebessert:
  - Hamburg: Die Kupferhaut der Bogenhalle lag als geschlossene Wand vor dem
    Empfangsgebäude und verdeckte es. Jetzt ist die Halle verglast, Kupfer liegt nur auf
    der Außenseite (Gegenseite des Gebäudes).
  - Stationsnamen: Die Standardplatzierung wich Risalit, Turm oder Portikus nicht aus und
    lag hinter Pilastern. Der Name wird jetzt frei von diesen Bauteilen platziert (Mitte,
    sonst freie Seite, bei schmalen Fassaden kleinere Tafel) und 26 cm vor der Wand
    geführt; die Platzlogik steht als reine Funktion `placeTitle` in `stationStyles.js`.
    Geprüft: `qa/fix-lueneburg.png` (vorher `qa/audit-lueneburg-titel.png`, Name
    abgeschnitten), `qa/fix-badhersfeld.png` (vorher `qa/audit-bad-hersfeld.png`, Name
    hinter dem Risalit), `qa/fix-hamburg.png`, `qa/fix-fulda.png`.
- Nach dem Audit behoben und erneut geprüft:
  - Celle: Die Leuchtbänder der Fassade wurden nie gebaut (`lightArt` gesetzt, aber
    `B.style === 'lightArt'` abgefragt). Jetzt hängen sie an `B.lightArt`; im Bild
    sichtbar (`qa/fix2-celle.png`).
  - Mittenwald: Als Bahnhof mit Rang `bhf`, aber kleinem Stil bekam es zusätzlich ein
    276 m langes Standarddach über dem rechten Bahnsteig. „Halt“ richtet sich jetzt nach
    der Halle (`h.type === 'small'`) statt nach dem Rang – in `station.js`, `people.js`
    und `chunks.js` (Oberleitungsmasten). Mittenwald hat jetzt kurzen Bahnsteig und
    kleinen Unterstand (`qa/fix2-mittenwald.png`); große Bahnhöfe mit Rang `halt`
    (z. B. Bad Hersfeld, Lehrte, Geislingen) haben den vollen Bahnsteig mit Bänken,
    Automaten und Hängeschildern.
  - Dachschilder: Die zweite Textebene lag 6 mm innerhalb der 0,34 m dicken Tafel und
    schlug durch (Hildesheim, Kassel wirkten verwaschen). Beide Ebenen liegen jetzt vor
    der Vorder- bzw. Hinterkante; geprüft in `qa/fix2-hildesheim.png`
    („HILDESHEIM HBF“ klar) und `qa/scan-guetersloh-annex.png` („GÜTERSLOH HBF“ klar).
  - Ingolstadt: `win: 'rect'` wurde durch `style: 'postwar'` überstimmt (Bänder, davon
    eines auf dem Sims). Jetzt zwei saubere Fensterreihen (`qa/fix2-ingolstadt.png`);
    Bandfenster gibt es nur noch bei `win: 'ribbon'`, und keine Bandreihe liegt auf der
    Erdgeschossfront.
  - Walmdächer: Die Bedingungen für die Walmdreiecke an den Dachenden waren vertauscht.
    Dadurch hatte jedes Walmdach an jeder Abschnittsgrenze (alle 64 m) eine Lücke mit
    dunklen Dreiecken (sichtbar in `qa/scan-lehrte.png` vor der Korrektur, ebenso
    Herford und Hamm). Jetzt gibt es Walmkappe und Kürzung nur an echten Gebäudeenden,
    an Abschnittsgrenzen überlappen die Dachflächen; geprüft: Lehrte, Minden,
    Gütersloh-Anbau (`qa/scan-lehrte.png`, `qa/scan-minden.png`,
    `qa/scan-guetersloh-annex.png`).
- `check-world.mjs` prüft zusätzlich: kleine Halle nur mit Gebäude vor ds 156, Namenstafel
  frei von Risalit/Turm/Portikus und innerhalb des Gebäudes, und dass jedes Feld der
  Stiltabelle in `station.js` auch gelesen wird (67 Felder; `lightArt` wäre damit
  aufgefallen).
- Entwicklungsbrowser (Software-WebGL, 1280×720), Seitenansicht vom linken Bahnsteig,
  keine JS-Fehler: Hamburg Hbf, Hamburg-Harburg, Lüneburg, Uelzen, Celle, Hannover Hbf,
  Göttingen, Northeim, Kassel-Wilhelmshöhe, Melsungen, Bad Hersfeld, Fulda, Schlüchtern,
  Gemünden, Würzburg, Neustadt (Aisch), Fürth, Nürnberg, Allersberg, Kinding, Ingolstadt,
  Pfaffenhofen, Dachau, München-Pasing, Holzkirchen, Lenggries, Garmisch-Partenkirchen,
  Mittenwald, Berlin Hbf, Berlin-Spandau, Stendal, Oebisfelde, Wolfsburg, Gifhorn, Lehrte,
  Minden, Herford, Bielefeld, Gütersloh, Hamm, Dortmund, Essen, Duisburg, Düsseldorf,
  Frankfurt Hbf, Frankfurt Flughafen, Groß-Gerau, Biblis, Mannheim, Vaihingen, Stuttgart,
  Esslingen, Göppingen, Geislingen, Ulm, Günzburg, Augsburg, Mering, Olching – 60 der 62
  Empfangsgebäude im Bild angesehen (Bilder `qa/m3-*.png`, `qa/scan-*.png`, `qa/fix*.png`).
  Draw Calls 116–171 in der jeweiligen Szene.
- Vorher-Nachher: Hamburg Hbf vorher (`qa/m2-base-ice4-out.png` u. a., dunkler Kasten mit
  Standardhalle) gegen jetzt (`qa/fix-hamburg.png` Fassade durch die Glasbogenhalle).
- **Nicht geprüft / offen:** Köln Hbf und München Hbf wurden nur mit Bahnsteig und Halle
  angesehen, nicht mit Empfangsgebäude: Beide liegen am Streckenende, der Zug hält dort am
  Bahnsteiganfang und das Gebäude steht weiter vorn. Ein direkter Foto-Vergleich fand
  nicht statt; die Vorbilddaten stammen aus der Recherche. Dach- und Hallenformen sind
  bewusst vereinfacht (Comic-Stil), keine originalgetreuen Nachbauten. Bei klassizistischen
  Bauten mit zwei Geschossen und niedriger Traufhöhe (z. B. Minden, Pfaffenhofen) überlappt
  die obere Fensterreihe optisch mit den Erdgeschossbogen; im Bild liest sich das als
  hohes Bogenfenster mit Kämpfer, ist aber keine originalgetreue Zweiteilung. Bildrate auf
  echter GPU nicht gemessen.

## 14. Paket für die Weitergabe

Für die Weitergabe an andere baut `bash scripts/make-package.sh` das Archiv
`DB-Simulator-3D-Paket.zip` im Projektordner. Das Archiv steht in `.gitignore`, damit die
3-MB-Datei nicht bei jedem Neu-Bau in die Versionsgeschichte wandert. Der Ordner im Archiv
heißt `DB-Simulator-3D/` und enthält:

- `DB-Simulator-3D.html`: die Einzeldatei (Kopie von `public/db-simulator-3d.html`), direkt
  im Browser spielbar.
- `ERKLAERUNG.md` und `ERKLAERUNG.html`: eine Erklärung für Leser ohne Vorkenntnisse – was das
  Spiel ist, wie man es startet, was gebaut ist, was fehlt, was nicht geprüft ist, wie der
  Quellcode benutzt wird und eine Bilderübersicht. Die HTML-Fassung erzeugt
  `scripts/md-to-html.mjs` aus dem Markdown (ohne Abhängigkeiten, druckbar).
- `Bilder/`: 14 Screenshots als JPEG (1280 × 720; Bild 13 und 14 wurden aus 992 × 659
  vergrößert). `01-start.jpg` und `02-ice3-berlin.jpg` sind Aufnahmen aus der Einzeldatei
  selbst (Startbildschirm; Fahrtbeginn in Berlin Hbf, nächster Halt Berlin-Spandau); die
  übrigen stammen aus den Sichtprüfungen der Durchgänge 02 und 03 (`qa/`, nicht im Paket).
- alle Projektdateien, die Git kennt oder die neu und nicht ignoriert sind (Quellcode,
  `docs/`, `scripts/` inklusive `smoke-stations.mjs`, `public/`, `supabase/`, Konfiguration
  und der ältere Royale-Teil). Das Skript übernimmt damit auch noch nicht committete Dateien
  und weist am Ende darauf hin, wenn der Arbeitsstand nicht committet ist.

Nicht im Paket: `node_modules`, `dist`, `qa`, `.git` und das Archiv selbst. Die Dateirechte
im Archiv sind auf 755 für Ordner und 644 für Dateien gesetzt.

Geprüft beim Bau des Pakets: `unzip -t` (Archiv heil), entpacktes Paket: `node
scripts/check-world.mjs` Exit-Code 0, `node scripts/smoke-stations.mjs` 463 Abschnitte mit
0 Fehlern, `npm ci` und `npm run build` erfolgreich, neu gebaute Einzeldatei identisch mit der
mitgelieferten; Einzeldatei im Vorschau-Browser als alleinige Datei geladen (alle anderen
Anfragen gesperrt): Startbildschirm mit 4 Zügen und 4 Strecken, Fahrt „ICE 3 · Berlin → Köln“
gestartet, keine JavaScript-Fehler; `ERKLAERUNG.html` im Browser bei 1100 px und 390 px
Breite ohne Überlauf, 14 Bilder geladen, 6 Tabellen. Ein Aufruf per `file://` (Doppelklick)
ist im Prüfbrowser durch den Administrator gesperrt und daher nicht automatisiert geprüft;
die Einzeldatei enthält keine externen Verweise (nur das Favicon als `data:`-URL).
