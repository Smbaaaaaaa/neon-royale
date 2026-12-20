# ROYALE
npm install && npm run dev  |  Deploy: Netlify (netlify.toml liegt bei)
Neue Spiele: Eintrag in src/games/registry.js + Route in src/App.jsx.

## DB Simulator (3D, geobasierte Deutschland-Welt 1:10)
Der Zugsimulator unter `/` nutzt eine Three.js-Engine (`src/sim3d/`) mit 3D-Zugmodell,
Führerstand, drei Kameras und gestreamter Landschaft. Der bisherige 2D-Renderer bleibt als Fallback.
Die Welt entsteht aus echten Bahnhofskoordinaten (Maßstab 1:10, `src/sim3d/world/`):
drei verbundene Strecken (Hamburg–München 78 km, Berlin–Köln 56 km, Frankfurt–München 37 km
im Spiel), 58 Bahnhöfe, neun Landschaftsprofile (acht als Regionen genutzt), Flüsse, Seen,
Brücken, Straßenüberführungen, Städte und Dörfer.
Weltabschnitte von 64 m Länge werden rund um den Zug geladen und wieder entladen.
Die Fahrphysik liegt als eigenes Modul in `src/simulator/physics.js` (Masse, Zugkraft, Trägheit,
Steigungen aus den Bahnhofshöhen, Bremswege) und läuft mit `timeScale: 1`.
Bedienung: `W` fahren, `S` bremsen, `T` Türen, `C` Kamera, `G` Freie Fahrt, `Esc` Pause.
Prüfung der Weltbasis ohne Browser: `node scripts/check-world.mjs`.

**Einzeldatei für den Browser:** `public/db-simulator-3d.html` (ca. 0,99 MB, alles inline) –
gebaut mit `npm run build` oder `npm run build:single`, erreichbar unter `/db-simulator-3d.html`.
Die Datei enthält keine externen Skript- oder Stilressourcen; getestet ist der Aufruf über
die Vorschau-URL, ein direkter `file://`-Doppelklick ist nicht automatisiert geprüft.
Stand, Grenzen und nächste Schritte: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).

## Supabase (Schritt 1)
1. supabase/schema.sql im Supabase SQL Editor ausführen.
2. Authentication: "Allow anonymous sign-ins" einschalten.
3. URL und Publishable Key stehen in src/supabase.js (oder als VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).
