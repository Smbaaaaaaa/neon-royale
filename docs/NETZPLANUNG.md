# Deutschlandweites Eisenbahnnetz – Planungskonzept

Stand: 20. Dezember 2026. Dieses Dokument ist die Planungsgrundlage für das
Großprojekt „Deutschlandweites Eisenbahnnetz“. Es beschreibt den heutigen
technischen Stand, die Zielarchitektur einer zentralen Streckendatenbank, die
fünf Hauptkorridore und die schrittweise Umsetzung. **In dieser Stufe werden
keine neuen Gleise gebaut.** Die vorhandene Spielwelt bleibt unverändert.

Recherchebasis: DB InfraGO, Digitale Schiene Deutschland, DB-Regio-Kursbücher,
Deutschlandtakt-Abschlussbericht 2022, DB-Liniennetz ICE/IC 2026, Wikipedia-
Streckenartikel und OpenRailwayMap. Wo Quellen abweichen, steht das im Text.
Die Angaben sind Planungsdaten, keine amtlichen Daten.

---

## 1. Bestandsanalyse der heutigen Spielwelt

### 1.1 Was vorhanden ist

| Baustein | Datei | Heute | Wiederverwendbar |
| --- | --- | --- | --- |
| Geo-Projektion | `src/sim3d/world/geo.js` | Maßstab 1:10, äquirektangulär um 51° N / 10,5° O, x = Ost, z = Süd | **ja**, als gemeinsame Koordinatenbasis |
| Bahnhöfe | `geo.js` (`STATIONS`) | 62 Bahnhöfe mit ID, Name, lat/lon, echter Höhe, Rang (`metro`/`hbf`/`bhf`/`halt`), Gleis-Label, festen Kartenpunkten | **teilweise**: IDs und Koordinaten als Startpunkt, Felder müssen erweitert werden |
| Strecken | `geo.js` (`LINES`) | 4 Strecken (78 / 56 / 37 / 12 km im Spiel) mit Stützpunkten, Regionen, Flüssen, Seen, Tunneln, Höhenprofil | **nur als Datenmuster**, nicht als Infrastrukturmodell |
| Achsberechnung | `alignment.js` | Catmull-Rom durch Stützpunkte, Krümmung ≤ 1/650 m, Neigung ≤ 22 ‰, 64-m-Scheiben, starre Neigung | **ja für Einzelachsen**, muss auf Netzabschnitte umgestellt werden |
| Streckenplan | `plan.js` | Siedlungen, Flüsse, Seen, Brücken, Überführungen, Tunnelkamm, Wasser; `PLAN_CACHE` je Strecken-ID | **teilweise**: Planung je Kante statt je Strecke |
| Gelände und Regionen | `surface.js`, `regions.js`, `chunks.js` | 9 Landschaftsprofile, prozedurales Gelände relativ zur Trasse, 64-m-Abschnitte, Bäume, Felder, Gebäude | **ja als Baukasten**, braucht gemeinsame Geländequelle für geteilte Bereiche |
| Bauwerke und Bahnhöfe | `structures.js`, `station.js`, `trainModel.js` | Tunnel mit Portal/Röhre/Kamm, Brücken, Bahnhofstypen, Zugmodell, Neigung, Kameras, HUD-Höhenprofil | **ja**, Tunnel- und Brückenbauer müssen georeferenzierte Längen und Lagen aufnehmen |
| Streaming | `WorldStreamer.js` | 11 Abschnitte voraus, 9 zurück; statisches Wasser und Panorama je Strecke | **ja**, Schlüssel muss auf Netzkacheln/Edge-Chunks umgestellt werden |
| Oberfläche | `DbSimulator.jsx`, `GermanyMap.jsx`, `data.js` | Auswahl aus 4 Strecken, schematische SVG-Karte mit festen `[x,y]`-Punkten, HUD, Fahrphysik | **Bedienlogik ja**, Karte und Streckenauswahl müssen netzfähig werden |
| Prüfung | `scripts/check-world.mjs` | prüft 4 Strecken, 62 Bahnhöfe, Höhen, Tunnel, Wasser, Korridore | **erweitern** um Netz-, Kanten- und Datenbankregeln |

### 1.2 Harte Befunde

1. **Keine physisch zusammenhängende Welt.** Die vier Strecken sind getrennte
   Achsen. Gemeinsame Bahnhöfe (Hamburg, Hannover, Frankfurt, Mannheim,
   München) sind nur über dieselbe ID verbunden. Beim Streckenwechsel wird die
   Welt neu aufgebaut (`streamer.reset`). Es gibt keine gemeinsamen Kanten,
   keine Weichen und keine durchgehende Geometrie.
2. **Strecke und Zugdienst sind vermischt.** `LINES` beschreibt gleichzeitig
   einen Korridor, eine ICE-Linie und die Haltefolge. „Halte“ sind heute alle
   Stützpunkte, auch reine Regionalhalte wie Allersberg, Kinding, Melsungen
   oder Schlüchtern. Ein ICE 25 hält dort nicht. Damit verstößt das alte Modell
   gegen die Regel „keine erfundenen Halte“.
3. **Keine echten Streckendaten.** Stützpunkte sind wenige Ortskoordinaten,
   dazwischen glättet Catmull-Rom. Streckennummern, Elektrifizierung,
   Gleisanzahl, Bahnsteigkanten und reale Bauwerkslagen fehlen.
4. **Gleis- und Bahnsteigangaben fehlen.** `platform` ist heute nur ein Text
   wie „Gleis 14“. Es gibt keine Zahl der Gleise, keine Bahnsteigzahl, keine
   Trennung von Fern- und Regionalbahnsteigen.
5. **Strukturen sind relativ, nicht geografisch verortet.** Tunnel hängen als
   `{ near, start, length }` an einem Bahnhof, Flüsse und Seen als Versatz.
   Reale Bauwerke wie Saale-Elster-Talbrücke (8,6 km), Mündener Tunnel
   (10,5 km) oder Bleßbergtunnel (8,3 km) brauchen km-Angaben auf der Kante.
6. **Maßstab und Fahrphysik begrenzen die Realität.** 1:10 verkürzt alle
   Längen. Echte Kurvenradien werden dadurch zehnmal enger: Aus 3.000 m real
   werden 300 m im Spiel. Die heutige Grenze von 650 m erzwingt starke
   Glättung. Ebenso deckelt die 22-‰-Grenze die Schnellfahrstrecke Köln–
   Rhein/Main (real bis 40 ‰). Das ist eine bewusste Spielentscheidung, die
   für das Netz neu getroffen werden muss (siehe Abschnitt 6).
7. **Karte ist eine Zeichnung.** `GermanyMap.jsx` nutzt feste Kartenpunkte
   `[x,y]`; sie sind nicht aus lat/lon berechnet und kennen keine Netzknoten.
8. **Einzeldatei wächst mit.** Heute ca. 1,0 MB. Daten für fünf Korridore
   dürfen nicht vollständig in jedes Bundle; geplant ist eine kompakte
   Netzdatenbasis plus prozedural erzeugte Details. Die Einzeldatei lädt
   nichts nach (keine externen Ressourcen); deshalb müssen die Netzdaten
   kompakt bleiben.

### 1.3 Urteil zur Erweiterbarkeit

Die vorhandene Engine ist **erweiterbar, aber nicht durch bloßes Hinzufügen
von fünf `LINES`-Einträgen**. Der richtige Weg ist ein Schichtenmodell:

- **Netzschicht (neu):** eindeutige Bahnhöfe, Knoten, Kanten, Bauwerke,
  Dienste. Rein geometrisch, ohne Three.js, in Node prüfbar.
- **Weltableitung (vorhanden, umbauen):** erzeugt aus Kanten und Regionen
  Abschnitte, Gelände, Bahnhöfe, Brücken und Tunnel. Geteilte Kanten werden
  einmal gebaut.
- **Darstellung (vorhanden):** Three.js-Streamer, Kameras, HUD, Karte, Physik.
  Bleibt weitgehend erhalten, bekommt aber Netzknoten und eine echte Karte.

---

## 2. Zentrale Streckendatenbank

### 2.1 Grundsätze

1. **Ein Ort, ein Bahnhof.** Jeder Bahnhof hat genau einen Datensatz und eine
   ID. Mehrere Korridore verweisen nur darauf.
2. **Eine Kante, ein Gleisabschnitt.** Jeder physische Abschnitt zwischen zwei
   Netzknoten existiert genau einmal. Korridore und Zugdienste setzen sich aus
   Kanten zusammen.
3. **Dienst getrennt von Infrastruktur.** ICE-, IC- und Regionaldienste sind
   eigene Datensätze mit eigener Haltefolge über dieselben Kanten.
4. **Georeferenz statt Näherung.** Koordinaten und Geometrie kommen aus
   offiziellen/offenen Quellen; Bauwerke haben Strecken-km von/bis.
5. **Keine stillen Platzhalter.** Jeder Datensatz hat einen Status
   (`verified`, `planned`, `conflict`) und eine Quellenangabe.

### 2.2 Tabellen und Pflichtfelder

**`stations` – Bahnhöfe**

| Feld | Typ | Pflicht | Quelle / Beispiel |
| --- | --- | --- | --- |
| `id` | String | ja | stabile eigene ID, z. B. `de:muenchen-hbf`, `de:hamburg-hbf` |
| `name` | String | ja | offizieller Name: `München Hbf`, `Kassel-Wilhelmshöhe` |
| `shortName` | String | ja | Anzeige: `München` |
| `identifiers` | Objekt | ja | `ds100`, `uic`, `bfNr`, `dhid`, `eva` (soweit vorhanden) |
| `lat`, `lon` | Zahl | ja | WGS84, mindestens 5 Dezimalstellen |
| `state` | String | ja | Bundesland |
| `stationClass` | Enum | ja | `fernverkehr` / `regional` / `halt` (verkehrliche Rolle) |
| `priceClass` | 1–7 | nein | optional; DB-Stationspreisliste, nur nach Klärung der Weiterverbreitungsrechte (keine ausgewiesene Open-Lizenz) |
| `tracksTotal` | Zahl | ja | Gleise im Bahnhofsbereich |
| `tracksPlatform` | Zahl | ja | Gleise mit Bahnsteigkante |
| `platforms` | Zahl | ja | Bahnsteige |
| `platformEdges` | Liste | ja | Gleisnummern, Höhe, Länge, soweit aus OpenStation |
| `edges` | Liste | abgeleitet | aus `edgeStations` erzeugt, nicht von Hand pflegen |
| `connections` | Liste | abgeleitet | erreichbare Bahnhöfe über direkte Kanten, aus `edgeStations` erzeugt |
| `services` | Liste | abgeleitet | aus `services.stops` erzeugt |
| `environment` | Objekt | ja | Landschaftsregion, Höhenlage, Gewässer, Besonderheiten |
| `map` | `{x,y}` | abgeleitet | aus lat/lon berechnet, nicht handgepflegt |

**`nodes` – Netzknoten und Abzweige:** `id`, `kind` (`station` / `junction`),
`lat`, `lon`, `stationId` (falls Bahnhof), `edges`. Abzweige ohne Bahnhof sind
eigene Knoten, z. B. Abzw Köln Steinstraße, Abzw Edesheim, Abzw Molzau.

**`edgeStations` – Bahnhof an Kante (Quelle der Wahrheit):** `edgeId`,
`stationId`, `km` (Lage auf der Kante ab Kantenanfang), `order`,
`platformTracks` (Gleise mit Bahnsteigkante an dieser Kante). Ein Bahnhof kann
an mehreren Kanten liegen (Knoten); die Verknüpfung Bahnhof–Kante–km steht
nur hier. `stations.edges`, `stations.connections`, `stations.services` und
`edges.corridors` sind daraus abgeleitete, im Prüfskript kontrollierte Caches.

**`edges` – Gleisabschnitte**

| Feld | Typ | Pflicht | Inhalt |
| --- | --- | --- | --- |
| `id` | String | ja | z. B. `de:edge:2200:hamburg-bremen` |
| `name` | String | ja | Streckenname |
| `vzg` | Liste | ja | Streckennummern nach DB-InfraGO, z. B. `["2200"]` |
| `from`, `to` | Knoten-ID | ja | Endknoten |
| `geometry` | Liste | ja | `[lat, lon, km]` entlang der realen Führung |
| `lengthRealKm` | Zahl | ja | aus Geometrie/km |
| `trackCount` | Zahl | ja | 1, 2, 4 … abschnittsweise |
| `electrified` | Boolean | ja | 15 kV / 16,7 Hz |
| `maxSpeedKmh` | Zahl | ja | Streckenhöchstgeschwindigkeit |
| `maxGradePermille` | Zahl | ja | reale Neigung |
| `corridors` | Liste | abgeleitet | aus `corridors.edges` erzeugt, nicht von Hand pflegen |
| `structures` | Liste | ja | Tunnel- und Brücken-IDs auf der Kante |
| `landscape` | Liste | ja | Regionen mit km-Bereichen |
| `status` | Enum | ja | `verified` / `planned` / `conflict` |

**`structures` – Tunnel und Brücken:** `id`, `kind` (`tunnel` / `bridge`),
`name`, `edgeId`, `kmFrom`, `kmTo`, `lengthM`, `heightM` (bei Brücken, soweit
bekannt), `notes`, `source`. Keine Länge wird geschätzt; unbekannte Werte
bleiben `null` mit Quellenvermerk.

**`services` – Zugdienste:** `id`, `line` (z. B. `ICE 28`, `IC 56`, `RE 1`),
`category` (`ice` / `ic` / `ec` / `re` / `rb`), `corridorId`, `edges` (geordnet),
`stops` (geordnet mit `stationId`, `kmEdge`, `role`: `core` / `optional` /
`regional` / `pass`), `variants`, `notes`.

**`corridors` – Planungskorridore:** `id` (`K1`…`K5`), `name`, `hubOrder`,
`edges` (geordnet, führend für die Korridor-Kantenzugehörigkeit), `services`
(Beispiel-Linien), `notes`. Varianten erhalten eigene IDs, z. B.
`K5-Variante-Bruchsal`; sie werden nie stillschweigend der Hauptkante
zugerechnet.

**Führende Richtung der Beziehungen:** `edges` führt Geometrie, Gleise,
Tempo, Elektrifizierung und Bauwerke. `edgeStations` führt die Lage der
Bahnhöfe auf Kanten. `services` führt Kantenfolge und Halte. `corridors`
führt die geordnete Kantenfolge. Alle übrigen Listen sind daraus abgeleitet
und werden im Prüfskript gegen die führenden Tabellen verglichen.

**`regions` – Landschaft:** vorhandene 9 Profile werden zu geografischen
Regionen erweitert (z. B. Havelland, Altmark, Thüringer Wald, Fränkische Alb,
Oberrheinebene, Rheintal, Ruhrgebiet, Schwäbische Alb, Alpenvorland). Jede
Region hat Parameter für Gelände, Wald, Felder, Siedlungen, Himmel und
typische Bauwerke.

### 2.3 Beispiel eines Bahnhofs

```json
{
  "id": "de:kassel-wilhelmshoehe",
  "name": "Kassel-Wilhelmshöhe",
  "shortName": "Kassel",
  "identifiers": { "ds100": "FKW", "bfNr": "…", "uic": "…" },
  "lat": 51.3117, "lon": 9.4467,
  "stationClass": "fernverkehr",
  "tracksTotal": "aus Datenimport", "tracksPlatform": "aus Datenimport", "platforms": "aus Datenimport",
  "edgeStations": [
    { "edgeId": "de:edge:1733:hannover-kassel", "km": 144.0, "order": 1 },
    { "edgeId": "de:edge:1733:kassel-fulda", "km": 0.0, "order": 2 }
  ],
  "environment": { "region": "nordhessische-senke", "landscape": "Kasseler Becken" }
}
```

Die Gleis- und Bahnsteigzahlen werden in Phase 0 aus DB InfraGO und
OpenStation befüllt. Sie werden nicht aus dem Gedächtnis geschätzt.

### 2.4 Datenbeschaffung und Lizenzen

| Quelle | Inhalt | Lizenz | Nutzung |
| --- | --- | --- | --- |
| **DB InfraGO Infrastrukturdaten** (Mobilithek) | Streckenabschnitte mit VzG-Nummer, Gleisen, Elektrifizierung, Tempo; Betriebsstellen mit DS100 und Koordinaten; Brücken und Tunnel mit km und Länge; WKT-Geometrien | CC BY 4.0 | **Kernquelle** für Kanten, Knoten, Bauwerke |
| **DB InfraGO OpenStation** | Bahnsteige, Bahnsteigkanten, Gleisnummern, Zugänge, Ausstattung; NeTEx/XML | CC0 | **Kernquelle** für Bahnsteige und Gleise |
| **DB Stationspreisliste 2026/2027** | Bahnhofsnummer, Name, Preisklasse 1–7, Bundesland | veröffentlichte Entgeltliste, keine ausgewiesene Open-Lizenz | Preisklasse; Rechtslage vor Massenveröffentlichung klären |
| **Wikidata** | DS100, UIC, Bahnhofsnummer, Koordinaten, OSM-Verknüpfung | CC0 | Abgleich der Kennungen |
| **OpenStreetMap / OpenRailwayMap** | Gleisgeometrie, Weichen, Bahnsteige, Brücken/Tunnel, Feinprüfung | ODbL 1.0 (Namensnennung, Share-Alike) | nur ergänzende Schicht, getrennt halten |
| **DB StaDa** | Bahnhofsausstattung, Koordinaten | CC BY 4.0 | optional für Ausstattung |
| **BKG/StreckeDB** | sehr genaue Geodaten | nur Bundesbehörden, Weitergabe verboten | **nicht verwenden** |
| **Deutschlandtakt, DB-Liniennetz** | Zielnetz und Linien | Planungsdokumente (PDF) | fachliche Referenz |

**Pipeline (Phase 0):** Rohdaten herunterladen → in ein getrenntes
Importverzeichnis legen → auf die Korridor-Kanten filtern → Kennungen über
DS100/BfNr/UIC zusammenführen → Konflikte markieren → in `stations`, `edges`,
`structures` schreiben → gegen OSM/OpenRailwayMap stichprobenartig prüfen →
Prüfskript laufen lassen. OSM-Daten werden nicht mit den DB-Daten in einer
Tabelle vermischt, um die ODbL-Pflichten sauber zu halten.

### 2.5 Dateistruktur im Projekt (Vorschlag)

```
src/sim3d/world/network/
  projection.js     gemeinsame Projektion (aus geo.js)
  stations.js       Bahnhofsstammdaten (generiert + kuratiert)
  edges.js          Kanten und Knoten
  structures.js     Tunnel, Brücken, km-Lagen
  services.js       Korridore und Zugdienste
  regions.js        geografische Landschaftsregionen
  validate.js       reine Prüfregeln für Node und Browser
src/sim3d/world/
  alignment.js      Achsberechnung je Kante (statt je Linie)
  plan.js           Planung je Kante/Netzkachel
  chunks.js         Weltabschnitt aus Netzknoten und Kante
```

Die bestehende `geo.js` bleibt während der Migration bestehen. Die neuen
Module lösen sie erst ab, wenn die erste Strecke vollständig umgestellt und
geprüft ist.

---

## 3. Die fünf Korridore

Legende Stationen: **K** = Kernhalt des Korridors, **O** = optionaler oder
wechselnder Fernverkehrshalt, **F** = weiterer Fernverkehrsbahnhof,
**R** = Regionalbahnhof, **H** = Haltepunkt. Die verkehrliche Einordnung ist
funktional; die DB-Preisklasse wird in der Datenbank getrennt geführt.
Koordinaten sind Bahnhofslagen, auf drei Dezimalstellen gerundet. Die
Regionalhalte sind die in der Recherche belegten Halte der jeweiligen
Strecken; die vollständige Liste aller Halte liefert der Datenimport (DB
InfraGO/OpenStation). Status: alle genannten Fernverkehrs- und Regional-
bahnhöfe sind recherchiert (`verified`, Koordinaten gerundet); Regionalhalte
ohne Einzelprüfung und noch fehlende Halte stehen auf `planned`, bis der
Datenimport sie bestätigt.

Alle fünf Korridore sind **Arbeitsgliederungen**, keine offiziellen
DB-Korridornummern. Die Längenangaben sind Planwerte (± wenige Prozent).

---

### K1 Hamburg – Berlin – Leipzig – Erfurt – Nürnberg – München

**Charakter:** Nord–Süd-Ost-Achse über die Hauptstadt, Mitteldeutschland und
Franken nach Oberbayern. **Real ca. 950 km → ca. 95 km im Spiel.**
Kein einzelner Zug bedient alle genannten Halte; die ICE-Linien 18, 28 und 29
nutzen unterschiedliche Zweige (Halle statt Leipzig, Augsburg statt Ingolstadt).

| Abschnitt | Strecke / VzG | Reale Führung |
| --- | --- | --- |
| Hamburg–Berlin | Berlin-Hamburger Bahn, **6100** | Hamburg Hbf – Bergedorf – Büchen – Ludwigslust – Wittenberge – Nauen – Berlin-Spandau – Berlin Hbf; 278 km Korridorlänge, 230 km/h |
| Berlin–Leipzig | Anhalter Bahn **6132** + Bitterfeld–Leipzig **6411** | Berlin Hbf – Südkreuz – Lutherstadt Wittenberg – Bitterfeld – Leipzig Hbf; 185 km, 200 km/h |
| Leipzig–Erfurt | VDE 8.2, **5919** | Leipzig Hbf – Leipzig Messe – Flughafen Leipzig/Halle – NBS – Erfurt Hbf; 123 km, 300 km/h |
| Erfurt–Nürnberg | VDE 8.1 **5919**, dann **5100** und **5900** | Erfurt – Thüringer Wald – Ebensfeld – Bamberg – Forchheim – Erlangen – Nürnberg; 300 km/h auf der NBS, Altstrecke ab Ebensfeld |
| Nürnberg–München | NBS **5934** + ABS Ingolstadt–München | Nürnberg – Allersberg – Kinding – Ingolstadt Hbf – München Hbf; 300 km/h auf der NBS |

**Varianten:** Berlin–Leipzig–Erfurt über **Halle (Saale) Hbf** statt Leipzig
(ICE 18/29, Halle–Erfurt 8,9 km zweigleisig angebunden); Erfurt–Nürnberg mit
Zusatzhalt **Coburg** über Verbindungskurven; Nürnberg–München über
**Donauwörth – Augsburg** (ICE 18, Altstrecke, 200 km/h). Auf dem Leipziger
Ast ist der Flughafen Leipzig/Halle nur Regional- und IC-50-Halt.

| Station | lat, lon | Rolle |
| --- | --- | --- |
| Hamburg-Altona | 53.553, 9.935 | F (O) |
| Hamburg Dammtor | 53.561, 9.990 | F (O) |
| **Hamburg Hbf** | 53.553, 10.007 | **K** |
| Hamburg-Bergedorf | 53.490, 10.216 | O (selten) |
| Büchen | 53.480, 10.621 | O (selten) |
| Ludwigslust | 53.325, 11.495 | O/K (wechselnd) |
| Wittenberge | 52.998, 11.759 | O/K (wechselnd) |
| Berlin-Spandau | 52.535, 13.197 | K/O |
| **Berlin Hbf** | 52.525, 13.369 | **K** |
| Berlin Südkreuz | 52.476, 13.365 | K/O |
| Lutherstadt Wittenberg Hbf | 51.868, 12.648 | O/K |
| Bitterfeld | 51.624, 12.318 | O |
| **Leipzig Hbf** | 51.345, 12.382 | **K** |
| Halle (Saale) Hbf (Variante) | 51.478, 11.986 | K (Variante) |
| **Erfurt Hbf** | 50.973, 11.038 | **K** |
| Coburg (Variante) | 50.260, 10.958 | O |
| Bamberg | 49.901, 10.899 | K/O |
| Erlangen | 49.596, 11.001 | O |
| **Nürnberg Hbf** | 49.446, 11.082 | **K** |
| Ingolstadt Hbf | 48.765, 11.437 | K/O (zweistündlich) |
| **München Hbf** | 48.140, 11.559 | **K** |

**Regionalhalte (belegt):** Aumühle, Schwarzenbek, Boizenburg, Grabow,
Neustadt (Dosse), Friesack, Nauen, Falkensee (Hamburg–Berlin); Jüterbog,
Leipzig Messe, Flughafen Leipzig/Halle (Berlin–Leipzig); Fürth (Bay) Hbf,
Erlangen-Bruck, Forchheim, Hirschaid, Hallstadt, Breitengüßbach, Zapfendorf,
Ebensfeld (Erlangen–Nürnberg); Allersberg (Rothsee), Kinding (Altmühltal),
Ingolstadt Nord (Nürnberg–München). Augsburg-Variante: Treuchtlingen,
Donauwörth, Augsburg Hbf, München-Pasing.

**Verknüpfungen:** Berlin Hbf (K3, K4), Leipzig Hbf (K3-Umleitung/Bau),
Halle (Saale) Hbf, Erfurt Hbf (Thüringer Bahn nach Frankfurt), Nürnberg Hbf
(Knoten; die Augsburg-Variante verbindet zur K5 in Augsburg), München Hbf
(K5, Alpenstrecke), Hamburg Hbf (K2). Abzweige u. a. in Bitterfeld,
Wittenberg, Bamberg, Fürth, Ingolstadt und Donauwörth.

**Bauwerke:** Elbbrücke Lauenburg (517 m); Havelbrücke Berlin-Spandau
(121 m). Saale-Elster-Talbrücke (8.577 m inkl. 2.112 m Halle-Abzweig, längste
Eisenbahnbrücke Deutschlands), Unstrut-Talbrücke (2.668 m), Finnentunnel
(6.970 m), Bibratunnel (6.466 m), Osterbergtunnel (2.082 m), Gänsebach-Talbrücke
(1.012 m) auf Leipzig–Erfurt. Bleßbergtunnel (8.310 m), Silberbergtunnel
(7.315–7.407 m), Eierberge-Tunnel (3.756 m), Reitersbergtunnel (2.975 m),
Augustaburgtunnel (1.404 m), Ilmtalbrücke (1.681 m), Talbrücke Froschgrundsee
(798 m), Grümpentalbrücke (1.106 m), Geratalbrücke Ichtershausen (1.130 m)
auf Erfurt–Ebensfeld. Euerwangtunnel (7.700 m), Irlahülltunnel (7.260 m),
Geisbergtunnel (3.289 m), Göggelsbuchtunnel (2.287 m), Denkendorftunnel
(1.925 m), Offenbautunnel (1.333 m), Stammhamtunnel (1.320 m), Auditunnel
(1.070 m), Schellenbergtunnel (650 m), Main-Donau-Kanal-Brücke (141 m) auf
Nürnberg–Ingolstadt.

**Landschaft:** Norddeutsche Tiefebene (Hamburg, Stormarn, Prignitz, Elbe bei
Lauenburg/Wittenberge, Havelland) → Fläming und Mitteldeutsche Ebene
(Wittenberg, Bitterfeld, Leipzig/Halle, Saale-Elster) → Thüringer Becken und
Finne (Erfurt, Ilmtal, Thüringer Wald, Rennsteig) → Franken (Coburg, Obermain,
Bamberg, Fränkische Schweiz, Erlangen, Nürnberg) → Fränkische Alb und
Altmühltal (Kinding) → Donautal und Hallertau (Ingolstadt) → Münchner
Schotterebene.

**Unsicherheiten:** Längen weichen je Quelle ab (Hamburg–Berlin 278 vs.
286,7 km; Saale-Elster 6.465 vs. 8.577 m). Halte wie Büchen, Ludwigslust,
Wittenberge und Bitterfeld schwanken fahrplan- und baubedingt. Die
ABS Nürnberg–Ebensfeld ist noch nicht fertig ausgebaut.

---

### K2 Hamburg – Bremen – Dortmund – Essen – Düsseldorf – Köln – Frankfurt – Mannheim – Karlsruhe – Freiburg

**Charakter:** große Nord–Süd-West-Achse von der Elbe über das Ruhrgebiet,
die Schnellfahrstrecke Köln–Rhein/Main und die Oberrheinebene bis Freiburg.
**Real ca. 950–980 km → ca. 95–98 km im Spiel.**

| Abschnitt | Strecke / VzG | Reale Führung |
| --- | --- | --- |
| Hamburg–Bremen | Wanne-Eickel–Hamburg **2200** | Hamburg Hbf – Harburg – Buchholz – Tostedt – Rotenburg (Wümme) – Ottersberg – Bremen Hbf |
| Bremen–Münster–Dortmund | **2200**, **2000**, **2100** | Bremen – Diepholz – Osnabrück – Lengerich – Münster – Lünen – Dortmund |
| Dortmund–Köln | **2158, 2160, 2300, 2184, 2650** | Dortmund – Bochum – Essen – Mülheim – Duisburg – Düsseldorf – Köln |
| Köln–Frankfurt | Schnellfahrstrecke Köln–Rhein/Main **2690** | Köln Hbf – Hohenzollernbrücke – Messe/Deutz – Siegburg/Bonn – Montabaur – Limburg Süd – Frankfurt Flughafen – Frankfurt Hbf; ca. 180 km |
| Frankfurt–Mannheim | Riedbahn **4010** | Frankfurt – Flughafen – Walldorf – Mörfelden – Groß-Gerau-Dornberg – Biblis – Lampertheim – Mannheim; 74,8 km |
| Mannheim–Karlsruhe | Rheintalbahn **4000** / Westvariante **4020** | Ost: Mannheim – Heidelberg – Bruchsal – Durlach – Karlsruhe; West: Mannheim – Schwetzingen – Graben-Neudorf – Rastatt – Karlsruhe |
| Karlsruhe–Freiburg | Rheintalbahn **4000**, ABS/NBS **4280** | Karlsruhe – Rastatt – Baden-Baden – Offenburg – Lahr – Emmendingen – Freiburg; südlich Fortsetzung Basel |

**Varianten:** Köln–Frankfurt über die linke Rheinstrecke (Bonn – Koblenz –
Mainz) ist belegt, aber kein regelmäßiger durchgehender ICE; deshalb nur als
Ausweichstrecke führen. Mannheim–Karlsruhe: Ostvariante über Heidelberg oder
Westvariante über Graben-Neudorf. Dortmund–Köln alternativ über Wuppertal/
Hagen (ICE 31/EC 30).

| Station | lat, lon | Rolle |
| --- | --- | --- |
| Hamburg-Altona | 53.551, 9.935 | F (O) |
| Hamburg Dammtor | 53.561, 9.989 | F (O) |
| **Hamburg Hbf** | 53.553, 10.007 | **K** |
| Hamburg-Harburg | 53.456, 9.992 | F (O) |
| **Bremen Hbf** | 53.083, 8.814 | **K** |
| Osnabrück Hbf | 52.273, 8.062 | F |
| **Münster (Westf) Hbf** | 51.957, 7.635 | **K** |
| **Dortmund Hbf** | 51.518, 7.459 | **K** |
| Bochum Hbf | 51.478, 7.222 | F |
| **Essen Hbf** | 51.451, 7.014 | **K** |
| Duisburg Hbf | 51.430, 6.776 | F |
| Düsseldorf Flughafen | 51.291, 6.786 | F |
| **Düsseldorf Hbf** | 51.220, 6.794 | **K** |
| **Köln Hbf** | 50.943, 6.959 | **K** |
| Köln Messe/Deutz | 50.941, 6.974 | F (pass/vereinzelt) |
| Siegburg/Bonn | 50.794, 7.204 | F |
| Montabaur | 50.438, 7.825 | F |
| Limburg Süd | 50.399, 8.053 | F |
| Frankfurt Flughafen Fernbf | 50.053, 8.570 | **K/F** |
| **Frankfurt (Main) Hbf** | 50.107, 8.664 | **K** |
| **Mannheim Hbf** | 49.479, 8.469 | **K** |
| Heidelberg Hbf | 49.404, 8.675 | O (fast nur Regional) |
| **Karlsruhe Hbf** | 48.994, 8.401 | **K** |
| Baden-Baden | 48.791, 8.191 | F |
| Offenburg | 48.477, 7.947 | F |
| **Freiburg (Breisgau) Hbf** | 47.998, 7.841 | **K** |

Weitere Fernverkehrsbahnhöfe an Varianten/Abzweigen: Köln/Bonn Flughafen,
Wiesbaden Hbf, Bonn Hbf, Koblenz Hbf, Mainz Hbf, Wuppertal Hbf, Solingen Hbf,
Hagen Hbf, Hamm (Westf) Hbf, Darmstadt Hbf; südlich Freiburg Basel Bad Bf
(außerhalb des Korridors).

**Regionalhalte (belegt):** Buchholz, Tostedt, Rotenburg, Ottersberg,
Bremen-Oberneuland, Sagehorn; Syke, Bassum, Twistringen, Diepholz, Lengerich,
Hasbergen; Münster-Amelsbüren, Davensberg, Capelle, Werne, Lünen Hbf, Lünen
Preußen; Mülheim (Ruhr) Hbf, Leverkusen Mitte, Köln-Mülheim, Düsseldorf-Benrath,
Langenfeld; Riedbahn: Mannheim-Waldhof, Lampertheim, Biblis, Gernsheim,
Riedstadt-Goddelau, Groß-Gerau-Dornberg, Mörfelden, Walldorf, Frankfurt Stadion,
Bürstadt, Bobstadt, Riedstadt-Wolfskehlen, Groß-Gerau-Dornheim; Mannheim–
Karlsruhe: Schwetzingen, Graben-Neudorf, Waghäusel, Rastatt, Bruchsal,
Karlsruhe-Durlach; Karlsruhe–Freiburg: Rastatt, Lahr, Emmendingen,
Riegel-Malterdingen. Auf der KRM gibt es keine Regionalhalte.

**Verknüpfungen:** Hamburg Hbf (K1), Dortmund/Essen/Düsseldorf/Köln (K3),
Frankfurt Hbf (K4), Mannheim (Schnellfahrstrecke nach Stuttgart), Karlsruhe
(K5), Bremen (Abzweig Wunstorf–Hannover), Osnabrück (Rheine–Löhne),
Münster/Hamm (Westfalen), Köln–Aachen (K3), Freiburg (Höllentalbahn, Basel).

**Bauwerke:** Hohenzollernbrücke Köln (409 m je Zug, sechs Gleise),
Lengericher Tunnel (581 m), KRM mit 27–30 Tunneln (ca. 40–47 km) und 18
Brücken (ca. 6 km; Digitale Schiene Deutschland, Zählung je nach Quelle
unterschiedlich): u. a. Siegauentunnel (2.502 m), Ittenbachtunnel (1.145 m),
Aegidienbergtunnel (1.240 m), Rottbitzetunnel (990 m), Dernbacher Tunnel
(3.305 m), Himmelbergtunnel (2.395 m), Limburger Tunnel (2.395 m),
Idsteintunnel (2.069 m), Niedernhausener Tunnel (2.765 m), Schulwaldtunnel
(4.500 m), Tunnel Breckenheim (1.150 m), Kelsterbacher Tunnel (994 m),
Frankfurter-Kreuz-Tunnel (1.559/1.883 m); Hallerbachtalbrücke (992 m),
Wiedtalbrücke (387 m), Wörsbachtalbrücke (528 m), Wallbachtalbrücke (534 m),
Theißtalbrücke (484 m), Mainbrücke Eddersheim (324 m). ABS/NBS Karlsruhe–
Basel: Tunnel Rastatt (4.270 m, Inbetriebnahme laut Quellen Dezember 2026),
Katzenbergtunnel (9.385 m, seit 2012 in Betrieb). Nicht als Bestand bauen:
Tunnel Offenburg und Mengener Tunnel (Planung).

**Landschaft:** Hamburger Elbmarsch und Nordheide → Wümme- und Weserniederung
→ Bremer Becken und Diepholzer Moorniederung → Osnabrücker Hügelland,
Tecklenburger Land, Teutoburger Wald → Münsterland und Lippeaue → Ruhrgebiet
(Dortmund, Bochum, Essen, Duisburg) → Rheinschiene Düsseldorf/Köln → Kölner
Bucht, Siebengebirge, Westerwald, Limburger Becken, Taunus, Mainebene
(KRM) → Hessisches Ried (Riedbahn) → Rhein-Neckar-Raum, Odenwaldrand,
Kraichgau (Mannheim–Karlsruhe) → Oberrheinebene zwischen Rhein und
Schwarzwald (Rastatt, Baden-Baden, Offenburg, Lahr, Freiburg).

**Unsicherheiten:** Kein einzelner Zug fährt die ganze Kette; Frankfurt Hbf
wird nicht von allen KRM-Zügen bedient (viele nur Flughafen Fernbf);
Mannheim–Karlsruhe hat mehrere Führungen; Brückenlängen von Weserbrücke
Dreye, Hamburger Elbbrücken und Riedbahnbrücke Ost sind nicht belegt.

---

### K3 Berlin – Hannover – Bielefeld – Dortmund – Düsseldorf – Köln – Aachen

**Charakter:** Ost–West-Achse von Berlin über die Lehrter Bahn, das
Weserbergland, die Rhein-Ruhr-Schiene und die Kölner Bucht nach Aachen.
**Real ca. 660–670 km → ca. 66–67 km im Spiel.**

| Abschnitt | Strecke / VzG | Reale Führung |
| --- | --- | --- |
| Berlin–Hannover | Lehrter Bahn **6107**, SFS **6185**, Ausbaustrecke **6107/6399** | Berlin Hbf – Spandau – SFS (südliche Umfahrung Stendal) – Oebisfelde – Wolfsburg – Gifhorn – Lehrte – Hannover; SFS 256,2 km |
| Hannover–Hamm | **1700** (Personenbahn), parallel **2990** (Güter) | Hannover – Wunstorf – Minden – Bad Oeynhausen – Löhne – Herford – Bielefeld – Gütersloh – Oelde – Ahlen – Hamm; 64,4 + 112 km |
| Hamm–Dortmund | **2650** | Hamm – Kamen – Dortmund; 31 km |
| Dortmund–Duisburg | **2158, 2160, 2300, 2184** | Dortmund – Bochum – Essen – Mülheim – Duisburg (Rhein-Ruhr-Achse) |
| Duisburg–Köln | **2650** | Duisburg – Düsseldorf Flughafen – Düsseldorf Hbf – Leverkusen – Köln Messe/Deutz – Köln Hbf; 64 km |
| Köln–Aachen | Ausbau-/Schnellfahrstrecke **2600** | Köln – Horrem – Düren – Eschweiler – Stolberg – Aachen Rothe Erde – Aachen Hbf; 70,2 km; 250 km/h nur Köln–Düren |

**Wichtig:** Dortmund–Duisburg verläuft **nicht** auf der klassischen 2650 über
Wanne-Eickel/Gelsenkirchen, sondern über Bochum–Essen–Mülheim. Köln–Aachen ist
eine ausgebaute Bestandsstrecke, keine separate Neubaustrecke. Die SFS
Berlin–Hannover ist seit 2.10.2026 bis 11.12.2027 generalsaniert; Fernzüge
fahren ersatzweise über Potsdam–Magdeburg–Braunschweig. Für die Spielwelt
wird der Regelzustand (SFS befahrbar) gebaut; der Bauzustand ist eine Variante.

| Station | lat, lon | Rolle |
| --- | --- | --- |
| **Berlin Hbf** | 52.525, 13.369 | **K** |
| Berlin-Spandau | 52.534, 13.199 | K/O |
| Stendal Hbf | 52.594, 11.858 | F (O, auf 6107) |
| Wolfsburg Hbf | 52.429, 10.788 | F (regelmäßig, nicht jeder Zug) |
| **Hannover Hbf** | 52.378, 9.740 | **K** |
| Minden (Westf) | 52.291, 8.935 | F (O) |
| Bad Oeynhausen | 52.205, 8.796 | F (einzelne IC) |
| Herford | 52.119, 8.663 | F (O) |
| **Bielefeld Hbf** | 52.030, 8.534 | **K** |
| Gütersloh Hbf | 51.907, 8.385 | F (O) |
| Hamm (Westf) Hbf | 51.678, 7.807 | **K** (Knoten, Halt nicht immer) |
| **Dortmund Hbf** | 51.517, 7.459 | **K** |
| Bochum Hbf | 51.479, 7.224 | F (ICE 10) |
| **Essen Hbf** | 51.451, 7.014 | **K** |
| Duisburg Hbf | 51.430, 6.776 | **K** |
| Düsseldorf Flughafen | 51.292, 6.786 | F |
| **Düsseldorf Hbf** | 51.220, 6.794 | **K** |
| Köln Messe/Deutz | 50.941, 6.975 | F (meist Durchfahrt) |
| **Köln Hbf** | 50.943, 6.959 | **K** |
| Düren | 50.801, 6.482 | O (einzelne ICE) |
| **Aachen Hbf** | 50.768, 6.091 | **K** |

Fernverkehrsbahnhöfe an Varianten: Berlin Ostbahnhof und Berlin Zoologischer
Garten (Stadtbahn-Varianten), Potsdam Hbf, Magdeburg Hbf und Braunschweig Hbf
(im Bauumleitungsverkehr 2026/27), Wanne-Eickel Hbf, Gelsenkirchen Hbf.

**Regionalhalte (belegt):** Wustermark, Rathenow, Gardelegen, Oebisfelde,
Gifhorn, Lehrte sowie kleinere Halte wie Berlin-Staaken, Dallgow-Döberitz, Nennhausen,
Großwudicke, Schönhausen (Elbe), Hämerten, Möringen, Uchtspringe, Mieste,
Meinersen, Dollbergen; Hannover–Minden–Hamm: Wunstorf, Haste, Stadthagen,
Bückeburg, Porta Westfalica, Löhne (Knoten); Hamm–Dortmund: Kamen,
Kamen-Methler, Dortmund-Kurl; Ruhrgebiet: Mülheim (Ruhr) Hbf, Leverkusen
Mitte, Düsseldorf-Benrath, Langenfeld; Köln–Aachen: Horrem, Eschweiler Hbf,
Stolberg Hbf, Aachen Rothe Erde.

**Verknüpfungen:** Berlin Hbf (K1, K4); Hannover Hbf (K4 und SFS Hannover–
Würzburg); Hamm (K2 über Münster–Bremen, Warburg–Kassel); Dortmund, Essen,
Düsseldorf, Köln (K2); Köln–Frankfurt (K2); Aachen (HSL 3 nach Lüttich/Brüssel,
Mönchengladbach). Oebisfelde/Wolfsburg Richtung Magdeburg/Braunschweig;
Lehrte Richtung Celle/Hamburg.

**Bauwerke:** Tunnel Calberlah (965 m unter dem Elbe-Seitenkanal, mit Trögen
ca. 1,97 km, einziger Tunnel der SFS Berlin–Hannover); Elbebrücke Hämerten
(ca. 810 m Brückenzug, Stahlfachwerk-Strombrücke 240 m); Havelbrücke Rathenow
(230 m); Havelkanalbrücke Wustermark (86 m); Mittellandkanalbrücke Oebisfelde
(108 m); Schildescher Viadukt in Bielefeld (28 Bögen, Länge nicht belegt);
Weserbrücke Rehme/Porta Westfalica (viergleisig); Emsbrücke Rheda-Wiedenbrück;
Düsseldorf Flugfeld-Tunnel (800 m); Hohenzollernbrücke Köln (409 m); Buschtunnel
Aachen (alt 691 m, neu 711 m); Eilendorfer Tunnel (357 m), Nirmer Tunnel
(125 m), Ichenberger Tunnel (95 m); Burtscheider Viadukt (251 m); Rurbrücke
Düren; Dreibogenbrücke Eschweiler. Kein Tunnel auf Hannover–Hamm.

**Landschaft:** Berlin/Spandau, Havelland (Wustermark, Rathenow, Havelländisches
Luch) → Elbe-Altmark (Hämerten, Stendal, Gardelegen) → Drömling/Oebisfelde,
Elbe-Seitenkanal, Vorsfelde–Wolfsburg → Lehrte, Hannover → Wunstorf/Haste
(Deister), Bückeburg/Schaumburger Land, Minden/Porta Westfalica → Ravensberger
Hügelland (Herford, Bielefeld), Teutoburger Wald → Gütersloh, Emsniederung,
Ahlen, Hamm (Lippe) → Ruhrgebiet → Rheinschiene → Kölner Bucht, Ville und
Erftland, Dürener Börde/Eifelvorland, Eschweiler/Stolberg, Aachener Wald.

**Unsicherheiten:** Halte in Minden, Bad Oeynhausen, Herford, Gütersloh,
Bochum, Düren schwanken. Mülheim (Ruhr) Hbf ist kein systematischer
Fernverkehrsbahnhof. Schildescher Viadukt-Länge nicht belegt.

---

### K4 Berlin – Magdeburg – Braunschweig – Hannover – Göttingen – Kassel – Frankfurt

**Charakter:** Verbindung von Berlin über die Magdeburger Börde, das
Braunschweiger Land, Hannover und die Schnellfahrstrecke Hannover–Würzburg
durch das Kinzigtal nach Frankfurt. **Real ca. 630 km → ca. 63 km im Spiel.**

**Wichtig:** Kein einzelner Regel-Fernzug fährt die ganze Kette durchgehend.
Die ICE 12/13 aus Berlin fahren zwischen Braunschweig und Göttingen über
**Hildesheim** und umfahren Hannover; die ICE 20/22/25 aus Hamburg nutzen
Hannover–Göttingen–Kassel, fahren aber nicht über Braunschweig. Der IC 56
bedient einzelne Zugpaare über Berlin–Potsdam–Brandenburg–Magdeburg–
Braunschweig–Hannover. Der Korridor wird daher als Kette realer Teilstrecken
mit betrieblicher Durchbindung in Hannover oder Braunschweig modelliert.

| Abschnitt | Strecke / VzG | Reale Führung |
| --- | --- | --- |
| Berlin–Magdeburg | Berlin–Magdeburger Bahn **6109/6118/6110** | Berlin Hbf (Stadtbahn) – Zoo – Charlottenburg – Wannsee – Potsdam Hbf – Werder – Groß Kreutz – Brandenburg Hbf – Genthin – Burg – Biederitz – Magdeburg Hbf |
| Magdeburg–Braunschweig | Braunschweig–Magdeburg **6110/6400/1900** | Magdeburg – Eilsleben – Helmstedt – Königslutter – Weddel – Braunschweig Hbf; 83 km |
| Braunschweig–Hannover | Hannover–Braunschweig **1730** | Braunschweig – Vechelde – Peine – Hämelerwald – Lehrte – Hannover Hbf; 61 km |
| Hannover–Kassel | Schnellfahrstrecke Hannover–Würzburg **1733** | Hannover – Hannover Messe/Laatzen – Göttingen – Kassel-Wilhelmshöhe; 144 km bis Kassel |
| Kassel–Fulda | SFS Hannover–Würzburg **1733** | Kassel-Wilhelmshöhe – Fulda; ca. 85–90 km, 25–27 Tunnel, 18 Brücken |
| Fulda–Frankfurt | Kinzigtalbahn **3600** | Fulda – Neuhof – Flieden – Schlüchtern – Wächtersbach – Gelnhausen – Hanau Hbf – Offenbach – Frankfurt Süd – Frankfurt Hbf |

**Varianten:** Braunschweig–Göttingen über **Hildesheim Hbf** und die
Hildesheimer Schleife (ICE 12/13, ohne Hannover); Kassel–Frankfurt über die
**Main-Weser-Bahn 3900** (Kassel – Marburg – Gießen – Friedberg – Frankfurt,
etwa 200 km, 160 km/h, RE 30 und einzelne ICE 24/26); Hannover–Göttingen über
die Altstrecke 1732 (Northeim, Kreiensen, Elze) für Regionalverkehr;
Kassel–Fulda über die klassische Nord–Süd-Strecke (Bebra, Bad Hersfeld).

| Station | lat, lon | Rolle |
| --- | --- | --- |
| **Berlin Hbf** | 52.525, 13.369 | **K** |
| Potsdam Hbf | 52.392, 13.067 | F (IC 56, Umleitung) |
| Brandenburg Hbf | 52.401, 12.566 | O (einzelne IC 56) |
| **Magdeburg Hbf** | 52.131, 11.628 | **K** |
| Helmstedt | 52.228, 11.011 | O (einzelne IC 55) |
| Peine | 52.319, 10.231 | O (einzelne IC 56) |
| **Braunschweig Hbf** | 52.252, 10.540 | **K** |
| Hildesheim Hbf (Variante) | 52.161, 9.954 | O (ICE 12/13) |
| **Hannover Hbf** | 52.377, 9.742 | **K** |
| **Göttingen** | 51.537, 9.927 | **K** |
| **Kassel-Wilhelmshöhe** | 51.312, 9.447 | **K** |
| **Fulda** | 50.554, 9.685 | **K** |
| Hanau Hbf | 50.121, 8.930 | F |
| **Frankfurt (Main) Hbf** | 50.107, 8.663 | **K** |
| Frankfurt (Main) Süd | 50.099, 8.686 | O (ICE 13/25) |
| Frankfurt Flughafen Fernbf | 50.053, 8.570 | O (ICE 13/25) |

**Regionalhalte (belegt):** Berlin Zoo, Berlin-Charlottenburg, Berlin-Wannsee,
Werder (Havel), Genthin, Burg (Magdeburg), Biederitz, Magdeburg-Neustadt;
Potsdam Charlottenhof, Potsdam Park Sanssouci, Groß Kreutz, Götz, Kirchmöser,
Wusterwitz, Güsen, Möser, Gerwisch, Magdeburg Herrenkrug; Magdeburg-Sudenburg,
Eilsleben, Königslutter, Weddel, Niederndodeleben, Wellen, Ochtmersleben,
Dreileben-Drackenstedt, Ovelgünne, Wefensleben, Marienborn, Frellstedt,
Schandelah; Vechelde, Hämelerwald, Vöhrum, Lehrte; Hannover Messe/Laatzen;
Fulda–Frankfurt: Neuhof, Flieden, Schlüchtern, Steinau, Bad Soden-Salmünster,
Wächtersbach, Gelnhausen, Langenselbold, Offenbach Hbf, Hanau-Wolfgang,
Hailer-Meerholz, Wirtheim. Auf den SFS-Abschnitten Hannover–Göttingen–Kassel–
Fulda gibt es keine Regionalhalte.

**Verknüpfungen:** Berlin Hbf (K1, K3); Magdeburg (Stendal, Leipzig/Halle);
Braunschweig (Wolfsburg/Berlin, Hildesheim, Salzgitter, Bad Harzburg); Lehrte
(K1-Umleitung, Celle/Hamburg); Hannover Hbf (K3, Hamburg–Hannover); Göttingen
(Eichenberg/Bebra, Altstrecke 1732); Kassel-Wilhelmshöhe (Main-Weser-Bahn,
Warburg); Fulda (Würzburg, Gießen, Bebra); Hanau und Frankfurt (K2, Main-
Neckar-Bahn, Mainbahn).

**Bauwerke:** Herrenkrug-Eisenbahnbrücke (680 m, Elbe bei Magdeburg); Berlin–
Magdeburg sonst keine großen Tunnel; Braunschweig–Hannover nur Brücken über
den Mittellandkanal (Längen nicht belegt). SFS Hannover–Würzburg: Escherbergtunnel
(3.687 m), Eichenbergtunnel (1.157 m), Auetalbrücke (1.056 m), Rauhebergtunnel
(5.210 m), Werra-Talbrücke Hedemünden (415 m), **Mündener Tunnel (10.525 m)**,
Fuldatalbrücke Kragenhof (250 m), Fuldatalbrücke Fuldabrück (422 m),
Mülmisch-Talbrücke (870 m), Fuldatalbrücke Morschen (1.450 m), Hainrodetunnel
(5.370 m), Kirchheimtunnel (3.820 m), Fuldatalbrücke Solms (1.628 m),
Rombachtalbrücke (986 m), Dietershantunnel (7.345–7.375 m). Kinzigtalbahn:
Schlüchterner Tunnel (alte Röhre 3.575 m, neue Röhre 3.995 m). Nicht als
Bestand bauen: geplante Neubaustrecke Gelnhausen–Kalbach.

**Landschaft:** Berliner Urstromtal und Stadtbahn → Havel-Seenkette und
Havelland (Wannsee, Potsdam, Werder) → Brandenburg an der Havel, Jerichower
Land, Elbeaue bei Magdeburg → Magdeburger Börde, Hohe Börde, Helmstedter
Raum mit Elm → Ostbraunschweigisches Flachland → Braunschweig-Hildesheimer
Lößbörde, Peiner Raum, Mittellandkanal → Leine-/Innerste-Niederung bei
Hannover → Hildesheimer Wald, Ambergau, Leinegraben, Göttingen → Kaufunger
Wald, Fuldatal, Kasseler Becken → Fuldaer Tal, Vogelsbergrand, Hessischer
Landrücken → Kinzigtal, Main-Kinzig-Kreis, Hanauer Ebene, Frankfurter
Mainebene.

**Unsicherheiten:** Kein durchgehender Regelfahrplan über die ganze Kette;
Bauzustand Lehrte–Berlin 2026/27; Längen der Havelbrücke bei Brandenburg und
der Mittellandkanalbrücken nicht belegt; SFS Kassel–Fulda wird je Quelle mit
25–27 Tunneln gezählt.

---

### K5 München – Augsburg – Ulm – Stuttgart – Karlsruhe

**Charakter:** Süddeutsche Achse vom Alpenvorland über das Lechfeld, die
Schwäbische Alb, das Filstal und den Neckarraum an den Rhein. Verbindet die
Alpenstrecke in München mit der Oberrheinachse in Karlsruhe.
**Real ca. 330–340 km → ca. 33–34 km im Spiel.**

| Abschnitt | Strecke / VzG | Reale Führung |
| --- | --- | --- |
| München–Augsburg | München–Augsburg **5503** (parallel 5543, 5581) | München Hbf – Pasing – Olching – Mammendorf – Mering – Kissing – Augsburg-Hochzoll – Augsburg Hbf; 61,9 km, 230 km/h |
| Augsburg–Ulm | Augsburg–Ulm **5302** | Augsburg – Dinkelscherben – Burgau – Günzburg – Leipheim – Neu-Ulm – Ulm Hbf; 85,0 km, 200 km/h |
| Ulm–Stuttgart | Filstalbahn **4700/4701** und NBS Wendlingen–Ulm **4615/4813** | Ulm – Amstetten – Geislingen (Steige) – Göppingen – Plochingen – Esslingen – Stuttgart Hbf; NBS seit 12/2022: Wendlingen – Merklingen – Ulm, ca. 60 km, 250 km/h |
| Stuttgart–Karlsruhe | Residenzbahn **4800** (Stuttgart–Mühlacker), **4200** (Mühlacker–Karlsruhe) | Stuttgart – Vaihingen (Enz) – Mühlacker – Pforzheim – Karlsruhe-Durlach – Karlsruhe Hbf; ca. 90–91 km |

**Wichtige Korridor-Entscheidung:** Der Korridor heißt „Ulm – Stuttgart –
Karlsruhe“. Die klassische Führung ist die **Residenzbahn über Pforzheim und
Mühlacker** (IC 61, Regionalverkehr). Der heutige ICE 60 München–Karlsruhe
fährt dagegen ab Stuttgart über **Bruchsal** (Schnellfahrstrecke Mannheim–
Stuttgart). Für die Spielwelt wird die Residenzbahn als Korridorkante geplant;
Bruchsal ist eine eigene Variante und bindet an die Schnellfahrstrecke an.
Zwischen Ulm und Stuttgart wird die NBS Wendlingen–Ulm als schnelle Kante
geplant, die Filstalbahn mit der Geislinger Steige als landschaftlich
reizvolle Regional- und Museumsbahn-Kante. Die Neubaustrecke Ulm–Augsburg
ist Planung und keine Bestandsstrecke.

| Station | lat, lon | Rolle |
| --- | --- | --- |
| **München Hbf** | 48.140, 11.559 | **K** |
| München-Pasing | 48.150, 11.462 | F (O) |
| **Augsburg Hbf** | 48.366, 10.886 | **K** |
| Günzburg | 48.455, 10.279 | O |
| **Ulm Hbf** | 48.399, 9.983 | **K** |
| Plochingen | 48.713, 9.418 | O (fast nur Regional/Umleiter) |
| Göppingen | 48.703, 9.657 | O (fast nur Regional/Umleiter) |
| Geislingen (Steige) | 48.620, 9.841 | O (fast nur Regional/Umleiter) |
| **Stuttgart Hbf** | 48.784, 9.182 | **K** |
| Vaihingen (Enz) | 48.932, 8.958 | O |
| Mühlacker | 48.947, 8.841 | O |
| Pforzheim Hbf | 48.894, 8.703 | O |
| Karlsruhe-Durlach | 48.989, 8.473 | O |
| **Karlsruhe Hbf** | 48.994, 8.401 | **K** |

**Regionalhalte (belegt):** München–Augsburg: Langwied, Lochhausen,
Gröbenzell, Olching, Esting, Gernlinden, Maisach, Malching, Mammendorf,
Haspelmoor, Althegnenberg, Mering, Mering-St. Afra, Kissing, Augsburg-Hochzoll,
Augsburg Haunstetterstraße; Augsburg–Ulm: Augsburg-Oberhausen, Neusäß,
Westheim, Diedorf, Gessertshausen, Kutzenhausen, Dinkelscherben, Freihalden,
Jettingen, Burgau, Mindelaltheim, Offingen, Leipheim, Nersingen, Neu-Ulm;
Filstalbahn: Bad Cannstatt, Untertürkheim, Obertürkheim, Mettingen, Esslingen
(Neckar), Oberesslingen, Esslingen-Zell, Altbach, Plochingen, Reichenbach,
Ebersbach, Uhingen, Faurndau, Göppingen, Eislingen, Salach, Süßen, Gingen,
Kuchen, Geislingen West, Geislingen (Steige), Amstetten, Urspring, Lonsee,
Westerstetten, Beimerstetten; NBS: Wendlingen (Neckar), Merklingen
(Schwäbische Alb); Stuttgart–Karlsruhe: Ludwigsburg, Bietigheim-Bissingen,
Bietigheim-Bissingen Ellental, Sachsenheim, Sersheim, Illingen, Mühlacker
Rößlesweg, Enzberg, Niefern, Eutingen (Baden), Wilferdingen-Singen.

**Verknüpfungen:** München Hbf (K1, Alpenstrecke, Rosenheim/Salzburg,
Ingolstadt, Garmisch, Lindau); München-Pasing (Geltendorf/Buchloe, Herrsching);
Augsburg (Donauwörth/Nürnberg, Buchloe/Lindau, Ingolstadt, Ulm); Günzburg
(Mindelheim, Ingolstadt/Donauwörth); Ulm (Friedrichshafen/Lindau, Sigmaringen/
Donaueschingen, Aalen, Neu-Ulm/Memmingen, NBS nach Stuttgart); Plochingen
(Tübingen/Reutlingen); Wendlingen (Kirchheim/Teck, Neckartalbahn); Stuttgart
(Mannheim, Würzburg/Heilbronn, Horb/Singen/Zürich, Aalen, Tübingen); Vaihingen
der NBS nach Mannheim und Bruchsal; Mühlacker (Bretten/Bruchsal); Pforzheim
(Bad Wildbad, Horb/Tübingen); Karlsruhe (Mannheim/Heidelberg, Basel,
Rastatt/Offenburg, Germersheim; K2); Durlach (Heidelberg).

**Bauwerke:** Lechbrücke Augsburg (126 m); Donaubrücke Ulm–Neu-Ulm (123 m),
Tunnel/Deckel Neu-Ulm Ost/West (200/250 m); Filstalbahn: Rosensteintunnel
(331 m), Rosensteinbrücke (244 m), **Geislinger Steige** (5,706 km, 112 m
Höhengewinn, bis 22,5 ‰, kein Tunnel); NBS Wendlingen–Ulm: Neckarbrücke
Wendlingen (136 m), Albvorlandtunnel (ca. 8,17 km), Tunnel Aichelberg (252 m),
Boßlertunnel (ca. 8,81 km), Filstalbrücke (485/472 m, 85 m hoch),
Steinbühltunnel (4.847 m), Albabstiegstunnel (ca. 5,90 km), Donaubrücke NBS
(125 m); Residenzbahn: Enztalviadukt Bietigheim (287 m, 26 m hoch),
Nebenwegtunnel (1.463 m), Pforzheim-Tunnel (903–909 m), Ersingen-Tunnel
(180 m).

**Landschaft:** Münchner Schotterebene, Würm/Amper, Lechfeld (München,
Pasing, Olching, Mammendorf, Mering, Augsburg) → Augsburg-westliche Wälder
und Zusamtal, Donauried (Dinkelscherben, Burgau, Günzburg, Leipheim, Neu-Ulm,
Ulm) → Albhochfläche, Filstal und Geislinger Steige, Neckartal, Stuttgarter
Kessel (Ulm, Geislingen, Göppingen, Plochingen, Esslingen, Stuttgart) →
Strohgäu und Metteraue, Enztal, Pfinz-/Kämpfelbachtal, Rheinebene (Ludwigsburg,
Bietigheim, Vaihingen, Mühlacker, Pforzheim, Karlsruhe).

**Unsicherheiten:** Kernhalt/optional ist fahrplanabhängig; Günzburg,
Plochingen, Göppingen und Geislingen halten nicht in jedem Fernzug. Der
Stuttgarter Tiefbahnhof (S21/Fildertunnel) ist noch nicht in Betrieb; geplant
wird der heutige Kopfbahnhof. Merklingen ist nur ungefähr verortet.

---

## 4. Netzverknüpfung und Mehrfachnutzung

### 4.1 Gemeinsame Bahnhöfe (Auszug)

| Bahnhof | Korridore | Rolle im Netz |
| --- | --- | --- |
| Hamburg Hbf | K1, K2 | nördlicher Knoten; Trennung Berlin-Ast / Bremen-Ast |
| Berlin Hbf | K1, K3, K4 | östlicher Knoten; drei abgehende Achsen |
| Hannover Hbf | K3, K4 | Kreuzung Ost–West und Nord–Süd |
| Dortmund Hbf | K2, K3 | Ruhrgebietsknoten |
| Essen Hbf, Düsseldorf Hbf, Köln Hbf | K2, K3 | gemeinsame Rhein-Ruhr-Schiene |
| Frankfurt (Main) Hbf | K2, K4 | Knoten Rhein/Main |
| Mannheim Hbf | K2 | Übergang zur Schnellfahrstrecke Mannheim–Stuttgart; nicht Teil von K5 |
| Karlsruhe Hbf | K2, K5 | Übergang Oberrhein ↔ Stuttgart/München |
| Nürnberg Hbf | K1 | südöstlicher Knoten; nicht Teil von K5 |
| München Hbf | K1, K5, Alpenstrecke | südlicher Knoten |
| Erfurt Hbf, Leipzig Hbf | K1 | Mitteldeutschland |
| Kassel-Wilhelmshöhe, Fulda, Göttingen | K4 (und Bestandsstrecke Nord–Süd) | SFS-Kette |

### 4.2 Geteilte Kanten (nur einmal bauen)

| Kante | Korridore | Hinweis |
| --- | --- | --- |
| Dortmund – Bochum – Essen – Mülheim – Duisburg – Düsseldorf – Köln | K2, K3 | vollständig geteilt; im Datenmodell eine Kantenfolge |
| Hannover Hbf | K3, K4 | gemeinsamer Knoten, verschiedene Kanten |
| Berlin Hbf | K1, K3, K4 | gemeinsamer Knoten, getrennte Einfahrten |
| Hamburg Hbf | K1, K2 | gemeinsamer Knoten |
| Frankfurt Hbf | K2, K4 | gemeinsamer Knoten |
| Karlsruhe Hbf | K2, K5 | gemeinsamer Knoten |
| München Hbf | K1, K5, Alpenstrecke | gemeinsamer Knoten |

Nicht geteilt: Köln–Frankfurt (KRM) gehört nur zu K2; K5 berührt weder Köln
noch Frankfurt noch Mannheim noch Nürnberg. Die K5-Variante über Bruchsal
nutzt einen Teil der Schnellfahrstrecke Mannheim–Stuttgart und die
Rheintalbahn Bruchsal–Karlsruhe, aber nicht den Bahnhof Mannheim; sie erhält
eine eigene Varianten-ID.

Regel: Verweist ein Korridor auf eine Kante, die schon existiert, wird sie
nicht kopiert. Der Streamer lädt Abschnitte über `edgeId + chunkIndex` und
hält sie im Speicher vor; benachbarte Kanten an einem Knoten erscheinen ohne
sichtbaren Übergang, weil die Welt aus derselben Projektion und denselben
Kacheln kommt.

### 4.3 Bestehende Strecken und Korridore

Die heutigen vier Strecken werden nicht weggeworfen, sondern migriert:

| Heute | Verhältnis zu den neuen Korridoren | Empfehlung |
| --- | --- | --- |
| `nord-sued` (Hamburg–München, ICE 25) | nicht einer der fünf Korridore; enthält echte Abschnitte Hannover–Göttingen–Kassel–Fulda–Würzburg–Nürnberg–Ingolstadt–München | als **Bestands-/Ergänzungsstrecke** behalten und Kanten mit K4 (Hannover–Kassel–Fulda) teilen; Haltefolge bereinigen |
| `berlin-koeln` (ICE 10) | entspricht K3 (Berlin–Hannover–Bielefeld–Hamm–Dortmund–Essen–Duisburg–Düsseldorf–Köln) | in K3 aufgehen lassen |
| `frankfurt-muenchen` (ICE 41) | entspricht teilweise K2/K5 (Frankfurt–Mannheim, Stuttgart–Ulm–Augsburg–München), führt aber über Vaihingen direkt nach Stuttgart | in K5 + K2 aufteilen, Stuttgart–Karlsruhe neu planen |
| `muenchen-alpen` (München–Mittenwald) | eigenständige Alpenstrecke, kein Hauptkorridor | als landschaftliche Nebenstrecke behalten |

---

## 5. Technische Erweiterung der Spielwelt

### 5.1 Netzschicht und Prüfung

- Die neue Netzschicht ist reines JavaScript ohne Three.js, wie `geo.js` und
  `alignment.js`. Sie ist damit in Node vollständig prüfbar.
- `buildAlignment` arbeitet künftig auf einer **Kantenfolge** statt auf einer
  `LINES`-Liste. Jede Kante liefert Geometrie, Länge, Neigung, Bahnhöfe und
  Bauwerke. Eine Strecke (Service) setzt ihre Kanten zu einer durchgehenden
  Fahrt zusammen; an Knoten wird die Geometrie ohne Sprung fortgesetzt.
- **Prüfungen (neu):** eindeutige Stations-IDs, jede Kante hat zwei gültige
  Endknoten, keine doppelten Kanten zwischen denselben Knoten mit gleicher
  VzG-Nummer, jeder Service nutzt nur existierende Kanten in zusammen-
  hängender Reihenfolge, jeder Halt liegt auf einer Kante des Service, jede
  geteilte Kante ist geometrisch identisch, keine Waisen, alle Bauwerke
  innerhalb der Kantenlänge, Maßstab 1:10 je Kante geprüft.
- **Migrationsregel:** Erst wenn die neue Netzschicht alle Prüfungen besteht,
  wird die Oberfläche auf sie umgestellt. Bis dahin bleibt die alte Welt
  spielbar.

### 5.2 Geometrie, Maßstab und Höhenprofil

- **Horizontal 1:10** bleibt: Deutschland misst im Spiel ca. 64 km West–Ost
  und 88 km Nord–Süd. Reale Geometrie wird aus DB-InfraGO-WKT (und ergänzend
  OSM) übernommen und auf 1:10 projiziert.
- **Kurvenradius:** Echte 3.000-m-Radien werden im Spiel zu 300 m. Die starre
  Grenze 650 m würde Hochgeschwindigkeitsstrecken unkenntlich glätten.
  Empfehlung: Netzgrenze auf **250–300 m** senken, abhängig von der realen
  zulässigen Geschwindigkeit; für 300-km/h-Abschnitte 250 m, für Nebenstrecken
  180 m. Die Physik muss Kurven nicht neu rechnen, die Optik profitiert.
- **Vertikale Skalierung:** Bei horizontal 1:10 gibt es zwei Modelle.
  (a) **Echtes 1:10 auch vertikal:** Reale Höhendifferenzen werden durch 10
  geteilt. Neigungen bleiben real, 40 ‰ bleiben 40 ‰; Höhenunterschiede sind
  im Spiel ein Zehntel so hoch. (b) **Spielprofil mit echten Höhenmetern:**
  Werden echte Höhen ungeteilt auf die 1:10-Strecke gesetzt, werden alle
  Neigungen rechnerisch zehnmal so steil und müssen auf 22–40 ‰ gestaucht
  werden. So arbeitet heute die Alpenstrecke (reale Höhen, 22-‰-Deckel).
- **Empfehlung:** Für das Netz **echtes 1:10 auch vertikal** als Standard
  (Modell a), damit reale Neigungen ohne Kunstgriff abgebildet werden; die
  bestehende Alpenstrecke behält vorerst ihr bisheriges 22-‰-Spielprofil.
  Ein späterer globaler Überhöhungsfaktor (z. B. 1,5×) ist nur einheitlich
  und unter Beachtung der 40-‰-Grenze zulässig; keine Strecke wird einzeln
  schöngerechnet.
- **Längsneigung:** Netzgrenze **40 ‰**. Damit werden Schnellfahrstrecken
  (KRM bis 40 ‰, Erfurt–Leipzig bis 30 ‰, Hannover–Würzburg bis 20 ‰) nicht
  flachgerechnet. Die bisherige 22-‰-Grenze gilt nur noch für die bestehende
  Alpenstrecke und alte Prüfungen, bis diese migriert sind.
- **Höhenanzeige:** Das HUD zeigt weiter „Spielhöhe über Startbahnhof“ in
  Metern, nicht Meter über NN. Bei Modell (a) ist das die reale
  Höhendifferenz geteilt durch 10; die Anzeige wird entsprechend benannt.
- **Weltgrenzen:** Die Korridore reichen von 47,5° N (Freiburg) bis 54,0° N
  (Hamburg) und 6,0° O (Aachen) bis 13,5° O (Berlin). Die bestehende
  Projektion deckt das vollständig ab; die äquirektanguläre Verzerrung ist
  über Deutschland klein genug.

### 5.3 Gelände, Gewässer und Landschaft

- Heute erzeugt jeder Streckenplan sein Gelände relativ zur eigenen Achse
  (`terrainY` mit `s, d`). Bei geteilten Kanten oder sich kreuzenden Achsen
  würden zwei Pläne unterschiedliche Höhen liefern. Lösung: Gelände wird aus
  **Netzkacheln** (z. B. 256 m × 256 m oder 512 m × 512 m) mit einem
  gemeinsamen Höhenfeld erzeugt; die Achse liest nur noch daraus und schneidet
  das Gleisbett ein. Eine echte DEM-Quelle (Copernicus DEM, Lizenz prüfen) ist
  optional; zunächst genügen Regionenprofil + deterministisches Rauschen.
- Flüsse, Seen, Brücken und Tunnel werden kantengebunden gespeichert. Der
  vorhandene Baukasten (Flussbett, Brücke, Tunnel mit Portal, Röhre, Kamm,
  Wasserfolge) bleibt nutzbar; Brücken brauchen zusätzlich lange Talviadukte
  (z. B. Saale-Elster, Rombachtal, Filstal) mit mehreren Pfeilern.
- Regionen werden kleinräumiger: Statt 9 großer Profile entstehen rund 25–35
  geografische Regionen (Havelland, Altmark, Magdeburger Börde, Thüringer
  Wald, Franken, Oberrhein, Ruhrgebiet, Schwäbische Alb …). Die vorhandenen
  Parameter bleiben das Grundschema.

### 5.4 Bahnhöfe und Bauwerke

- `station.js` kennt heute vier Ränge. Die Datenbank liefert zusätzlich
  Gleis- und Bahnsteigzahlen. Daraus wird eine Bauvorschrift: Anzahl der
  Bahnsteige, Überdachung, Empfangsgebäude, Kopf-/Durchgangsbahnhof. Große
  Knoten (München, Frankfurt, Köln, Hamburg, Berlin, Stuttgart, Karlsruhe)
  bekommen eigene, wiedererkennbare Merkmale.
- Jeder Bahnhof wird genau einmal gebaut. Kollidieren zwei Kanten an einem
  Knoten, werden Bahnsteige und Gleise der gemeinsamen Station zusammengeführt.
- Brücken und Tunnel folgen der realen Lage (km auf der Kante). Längen werden
  in Spielmeter umgerechnet (1:10), z. B. Mündener Tunnel 10.525 m real → ca.
  1.050 m im Spiel, Saale-Elster-Talbrücke 8.577 m → ca. 860 m.

### 5.5 Streaming, Speicher und Oberfläche

- **Chunk-Cache:** `WorldStreamer` lädt künftig `edgeId:chunkIndex`; geteilte
  Kanten werden einmal geladen. Bei fünf Korridoren entstehen ca. 5.000–6.000
  Abschnitte zu 64 m (ohne Mehrfachzählung geteilter Kanten). 21 geladene
  Abschnitte bleiben ausreichend.
- **Datenmenge und Einzeldatei:** Stations-, Kanten- und Baudaten bleiben
  kompakt (wenige hundert Kilobyte bis 1–2 MB). Ein eigenes Modul hält die
  Daten wartbar, aber Vite bettet importierte Module in die Einzeldatei ein;
  die Datei wächst also um die Netzdaten. Deshalb gibt es keine externen
  Nachladeressourcen und keine doppelten Klartextkopien; Detailgeometrie wird
  prozedural aus den kompakten Kerndaten erzeugt.
- **Karte:** `GermanyMap.jsx` wird aus lat/lon gespeist (Projektion wie in der
  Welt). Sie zeigt alle fünf Korridore, geteilte Abschnitte, Umsteigeknoten
  und Stationen; die Auswahl erlaubt Korridor, Zugdienst und Start-/Zielhalt.
- **Fahrphysik:** Das Neigungsprofil wird je Kante aus den 64-m-Abschnitten
  erzeugt und beim Übergang auf die nächste Kante stetig fortgeschrieben.
- **HUD:** Höhenprofil, Tunnelname und Region funktionieren weiter; bei langen
  Korridoren wird das Profil je Fahrtabschnitt oder mit Zoom dargestellt.

---

## 6. Empfehlung für die erste vollständige Strecke

**Empfehlung: Korridor K5 München – Augsburg – Ulm – Stuttgart – Karlsruhe.**

Begründung:

1. **Machbare Größe:** ca. 330–340 km real → ca. 33–34 km im Spiel, etwa
   halb so lang wie die größten Korridore. Das ist in wenigen Wochen vollständig
   ausbaubar, ohne Qualität zu opfern.
2. **Abwechslung:** Alpenvorland und Lechfeld, Donauried, Schwäbische Alb mit
   Steige und Tunneln, Filstal, Neckarraum, Enztal und Rheinebene.
3. **Technische Paradestücke:** NBS Wendlingen–Ulm mit Albvorland-, Boßler-
   und Albabstiegstunnel und Filstalbrücke; Geislinger Steige; Residenzbahn
   mit Enztalviadukt; klassischer Kopfbahnhof Stuttgart; fünf große Bahnhöfe.
4. **Netzanschluss:** München verbindet zur Alpenstrecke und zu K1, Karlsruhe
   zu K2, Stuttgart und Vaihingen zur Schnellfahrstrecke Mannheim–Stuttgart.
   Damit wird das Schichtenmodell (geteilte Knoten, Netzkarte, spätere
   Korridore) sofort real erprobt.
5. **Zwei Betriebsarten:** ICE/IC über die NBS und Regionalverkehr über die
   Filstalbahn und die Residenzbahn – gut geeignet, um Infrastruktur und
   Zugdienste zu trennen.

**Alternativen:** K1 ist als Rückgrat mit Berlin/Erfurt/Nürnberg strategisch
wichtig, aber mit ca. 95 km im Spiel doppelt so groß und hat viele Varianten.
K3 hat die geteilte Ruhr-Schiene und die Kölner Knoten, ist aber ohne K2
weniger gut angeschlossen. K5 liefert den besten ersten sichtbaren Erfolg.

### 6.1 Arbeitspakete (Vorschlag für mehrere Wochen)

| Phase | Inhalt | Ergebnis / Prüfung |
| --- | --- | --- |
| **P0 – Daten** (Woche 1–2) | DB-InfraGO- und OpenStation-Import, Lizenzvermerke, Kennungen zusammenführen, Stations-, Kanten- und Bauwerkstabellen für alle fünf Korridore anlegen | Datenbank vollständig, Quellenstatus je Datensatz, Prüfskript für Schema und Vollständigkeit |
| **P1 – Netzschicht** (Woche 2–3) | Module `network/`, Graph, 1:10-Projektion, K5-Daten kuratieren (Halte, Gleise, Bahnsteige, Bauwerke) | `node scripts/check-network.mjs` grün; K5 als Kette von Kanten und Diensten |
| **P2 – Achse und Welt** (Woche 3–5) | Kantenachsen aus realer Geometrie, Netz-Kurvenradius, Höhenprofil bis 40 ‰, gemeinsame Geländekacheln, K5 vollständig im Streamer | K5 durchgehend befahrbar, keine Lücken, geteilte Knoten funktionieren |
| **P3 – Ausbau K5** (Woche 5–8) | Alle Bahnhöfe der K5 nach Typ und Gleiszahl, Tunnel und Brücken, Regionen, ICE- und Regionaldienste, Karte mit Netz | K5 im Browser durchgehend erlebbar; Höhenprofil, Tunnel, Brücken, Landschaft wechseln glaubwürdig |
| **P4 – Härtung** (Woche 8–9) | Performance, Speicher, Debug-Hooks, Prüfungen, Doku, Einzeldatei | Build grün, Browser-QA, Definition of Done erfüllt |
| **P5 – Weitere Korridore** | K1, K3, K4, K2 nacheinander auf derselben Netzschicht; geteilte Kanten wiederverwenden | jeder Korridor einzeln abgenommen, Netz wächst ohne Doppelobjekte |

### 6.2 Definition of Done je Korridor

- Jede Station ist ein eindeutiger Datensatz mit Koordinaten, Kennungen,
  Gleis- und Bahnsteigzahlen, Verbindungen und Umgebung.
- Jede Kante ist einmal vorhanden; geteilte Kanten sind referenziert, nicht
  kopiert; Geometrie und Bauwerke sind geprüft.
- Jeder Zugdienst hält nur an belegten Stationen; Kern-, optionale und
  Regionalhalte sind getrennt.
- Durchgehende Fahrt ohne Lücke, ohne plötzlich endendes Gleis, ohne
  unvollständige Brücke; Tunnel und Brücken sitzen an der geplanten Stelle.
- Karte, Auswahl und HUD zeigen das Netz korrekt; die bestehende Alpenstrecke
  bleibt spielbar.
- `check-world.mjs` und `check-network.mjs` sind grün, Build und Browser-QA
  bestanden; Doku und Quellen sind aktuell.

---

## 7. Offene Entscheidungen und Risiken

1. **Höhenmodell:** Entscheidung zwischen echtem 1:10 auch vertikal und
   verstärktem Spielprofil. Empfehlung: echtes 1:10 (reale Höhendifferenz /10),
   Netzgrenze 40 ‰; die Alpenstrecke behält ihr altes Profil bis zur Migration.
2. **Kurvenradius:** 650 m ist bei 1:10 zu streng. Empfehlung: 250–300 m.
   Das ändert die bestehende `check-world`-Grenze und muss dokumentiert werden.
3. **Datenlizenzen:** DB InfraGO (CC BY 4.0) und OpenStation (CC0) sind sauber.
   Die Stationspreisliste hat keine ausgewiesene Open-Lizenz; Preisklassen
   dürfen erst nach rechtlicher Prüfung veröffentlicht werden. OSM bleibt
   getrennt (ODbL).
4. **Vollständigkeit der Regionalhalte:** Die Tabellen in Abschnitt 3 nennen
   die belegten Halte. Die vollständige Liste je Kante kommt aus dem Import.
   Bis dahin kennzeichnet der Status `planned` jede Lücke.
5. **Bauzustand 2026/27:** Lehrte–Berlin ist gesperrt, Rastatt-Tunnel geht
   laut Quellen im Dezember 2026 in Betrieb. Die Spielwelt plant den Regel-
   zustand; Baustellen werden als Varianten geführt.
6. **Zuglängen und Bahnsteiglängen:** Große Bahnhöfe haben heute 160–430 m
   Bahnsteige. Mit echten Gleiszahlen und Bahnsteigkanten müssen Bahnhofs-
   baukasten und Zuglängen (ICE 4, ICE 3, IC, RE) abgeglichen werden.
7. **Rechenlast:** Fünf Korridore mit zusammen ca. 320–365 km Spielgleis
   bedeuten ca. 5.000–5.700 Abschnitte. Durch Laden nur rund um den Zug bleibt
   die Last ähnlich wie heute; trotzdem muss die Chunk-Erzeugung (Bäume,
   Gebäude, Bauwerke) je Kante zwischengespeichert werden.

---

## 8. Quellen

**Offizielle und Betreiberquellen**

- DB InfraGO, Infrastrukturdaten (Mobilithek): https://mobilithek.info/offers/922109165921083392
- DB InfraGO, OpenStation: https://www.dbinfrago.com/web/bahnhoefe/offene-bahnhofsdaten-13771228 · https://github.com/dbinfrago/openstation-docs
- DB InfraGO, Stationspreise 2027: https://dbinfrago.com/resource/blob/14085188/38ab02ec91f8865ebacbb927f755b394/Stationspreisliste-2027-data.pdf
- DB InfraGO, überlastete Schienenwege / PEK Lehrte–Berlin / PEK Strecke 3600: https://www.dbinfrago.com (Dokumente 2026)
- DB, Liniennetz ICE/IC 2026: https://cms.static-bahn.de/wmedia/redaktion/aushaenge/streckenkarte/Liniennetz-ICE-IC-2026-Stand-09-2025.pdf
- DB, Riedbahn-Projekt: https://www.riedbahn.de/
- Digitale Schiene Deutschland, VDE 8.3 und KRM: https://digitale-schiene-deutschland.de/de/projekte/VDE_8.3 · https://digitale-schiene-deutschland.de/de/projekte/SFS_KRM
- BMV, Sachstandsbericht VDE 2025: https://www.bmv.de/SharedDocs/DE/Anlage/G/sachstandsbericht-vde-2025.pdf
- Deutschlandtakt, Abschlussbericht 2022: https://downloads.ctfassets.net/scbs508bajse/7oB2P0qqjFPmrt6FSXSxsy/f2f48d117f4399a3b165cac6ebf4f179/2022-09-01_Abschlussbericht_Deutschlandtakt_3-00.pdf
- DB InfraGO, Streckenprospekt NBS Wendlingen–Ulm: https://www.dbinfrago.com/resource/blob/12383734/a8a25fd8e79d63d799aea3b682e0d02e/2022_28_Download-Streckenprospekt-data.pdf

**Strecken- und Bauwerksdaten (Sekundärquellen, geprüft am 20.12.2026)**

- Wikipedia: Berlin–Hamburger Bahn, Anhalter Bahn, VDE 8, Schnellfahrstrecke Nürnberg–Ingolstadt, Schnellfahrstrecke Hannover–Berlin, Schnellfahrstrecke Hannover–Würzburg, Bahnstrecke Berlin–Magdeburg, Bahnstrecke Braunschweig–Magdeburg, Bahnstrecke Hannover–Braunschweig, Bahnstrecke Frankfurt–Göttingen, Bahnstrecke Wanne-Eickel–Hamburg, Schnellfahrstrecke Köln–Rhein/Main, Bahnstrecke Mannheim–Frankfurt, Bahnstrecke Mannheim–Basel, Bahnstrecke Köln–Duisburg, Bahnstrecke Köln–Aachen, Bahnstrecke München–Augsburg, Bahnstrecke Augsburg–Ulm, Filstalbahn, Bahnstrecke Karlsruhe–Mühlacker, Ausbau- und Neubaustrecke Karlsruhe–Basel.
- Tunnel- und Brückenlisten: Wikipedia „Tunnel der Schnellfahrstrecke Hannover–Würzburg“, „Brücken der Schnellfahrstrecke Hannover–Würzburg“, DAUB-Projektdatenbank, eisenbahn-tunnel-info.de.
- OpenRailwayMap / OpenStreetMap zur geometrischen Gegenprüfung: https://www.openrailwaymap.org/
- Wikidata-Properties P8671 (DS100), P12282 (Bahnhofsnummer), P722 (UIC), P625 (Koordinaten): https://www.wikidata.org/
- BKG/StreckeDB (nur eingeschränkt nutzbar): https://gdz.bkg.bund.de/index.php/default/webdienste/sonstige-digitale-geodaten/wms-streckennetz-deutsche-bahn-wms-bahn.html

**Hinweis:** Alle Zahlen sind Planungsstände. Vor dem Bau jeder Strecke werden
Stations-, Gleis-, Bahnsteig- und Bauwerksdaten gegen DB InfraGO/OpenStation
und den aktuellen Fahrplan geprüft. Abweichende Quellenangaben sind in den
Korridorabschnitten genannt.
