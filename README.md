# ROYALE
npm install && npm run dev  |  Deploy: Netlify (netlify.toml liegt bei)
Neue Spiele: Eintrag in src/games/registry.js + Route in src/App.jsx.

## DB Simulator (3D, Phase 1/2)
Der Zugsimulator unter `/` nutzt eine Three.js-Engine (`src/sim3d/`) mit 3D-Zugmodell,
Führerstand, drei Kameras und gestreamter Landschaft. Der bisherige 2D-Renderer bleibt als Fallback.
Bedienung: `W` fahren, `S` bremsen, `T` Türen, `C` Kamera, `G` Freie Fahrt, `Esc` Pause.
Stand, Grenzen und nächste Schritte: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).

## Supabase (Schritt 1)
1. supabase/schema.sql im Supabase SQL Editor ausführen.
2. Authentication: "Allow anonymous sign-ins" einschalten.
3. URL und Publishable Key stehen in src/supabase.js (oder als VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).
