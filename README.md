# ROYALE
npm install && npm run dev  |  Deploy: Netlify (netlify.toml liegt bei)
Neue Spiele: Eintrag in src/games/registry.js + Route in src/App.jsx.

## DB Simulator (3D, geobasierte Deutschland-Welt 1:10)
Der Zugsimulator unter `/` nutzt eine Three.js-Engine (`src/sim3d/`) mit 3D-Zugmodell,
Führerstand, drei Kameras und gestreamter Landschaft. Der bisherige 2D-Renderer bleibt als Fallback.
Die Welt entsteht aus echten Bahnhofskoordinaten (Maßstab 1:10, `src/sim3d/world/`):
vier Strecken (Hamburg–München 78 km, Berlin–Köln 56 km, Frankfurt–München 37 km,
München–Mittenwald 12 km im Spiel), 62 Bahnhöfe, neun genutzte Landschaftsprofile, Flüsse,
Seen, Brücken, Straßenüberführungen, Städte und Dörfer. Die Gleise folgen einem sichtbaren
Höhenprofil (höchstens 22 ‰); südlich von München liegen drei Tunnel (Tunnel Otterfing,
Tunnel Isarwinkel, Tunnel Klamm) mit Portalen, Röhren im Hang und Innenausbau.
Die Fahrtenanzeige zeigt Neigung, Spielhöhe über dem Startbahnhof und ein Höhenprofil der
Strecke mit Tunnelbändern. Weltabschnitte von 64 m Länge werden rund um den Zug geladen
und wieder entladen.
Die Fahrphysik liegt als eigenes Modul in `src/simulator/physics.js` (Masse, Zugkraft, Trägheit,
Neigung aus demselben Höhenprofil wie die 3D-Trasse, Bremswege) und läuft mit `timeScale: 1`.
Bedienung: `W` fahren, `S` bremsen, `T` Türen, `C` Kamera, `G` Freie Fahrt, `Esc` Pause.
Prüfung der Weltbasis ohne Browser: `node scripts/check-world.mjs`.
Bautest aller Bahnhofsabschnitte in Node: `node scripts/smoke-stations.mjs` (nach `npm install`).

**Einzeldatei für den Browser:** `public/db-simulator-3d.html` (ca. 1,0 MB, alles inline) –
gebaut mit `npm run build` oder `npm run build:single`, erreichbar unter `/db-simulator-3d.html`.
Die Datei enthält keine externen Skript- oder Stilressourcen; getestet ist der Aufruf über
die Vorschau-URL, ein direkter `file://`-Doppelklick ist nicht automatisiert geprüft.
**Weitergabe an andere:** [ERKLAERUNG.md](ERKLAERUNG.md) (auch als [ERKLAERUNG.html](ERKLAERUNG.html))
erklärt ohne Vorkenntnisse, was gebaut ist und was fehlt; die Screenshots liegen in `Bilder/`.
Das komplette Paket (Einzeldatei, Quellcode, Erklärung, Bilder) baut `bash scripts/make-package.sh`
→ `DB-Simulator-3D-Paket.zip` (nicht versioniert, steht in `.gitignore`).
Stand, Grenzen und nächste Schritte: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).
Planung für das deutschlandweite Netz mit fünf Hauptkorridoren und zentraler
Streckendatenbank: [docs/NETZPLANUNG.md](docs/NETZPLANUNG.md).

## Supabase (Schritt 1)
1. supabase/schema.sql im Supabase SQL Editor ausführen.
2. Authentication: "Allow anonymous sign-ins" einschalten.
3. URL und Publishable Key stehen in src/supabase.js (oder als VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).
