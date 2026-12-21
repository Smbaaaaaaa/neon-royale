#!/usr/bin/env bash
# Baut das Weitergabe-Paket DB-Simulator-3D-Paket.zip im Projektordner.
# Inhalt: alle versionierten Projektdateien, die Einzeldatei oben im Paket,
# die Erklärung (Markdown und HTML) und die Screenshots unter Bilder/.
# Aufruf: bash scripts/make-package.sh
set -euo pipefail
cd "$(dirname "$0")/.."

NAME="DB-Simulator-3D"
ZIP="DB-Simulator-3D-Paket.zip"
STAGE="qa/package/$NAME"

git rev-parse --is-inside-work-tree > /dev/null 2>&1 || { echo "Fehler: Dieses Skript braucht den Git-Projektordner." >&2; exit 1; }
[ -f public/db-simulator-3d.html ] || { echo "Fehler: public/db-simulator-3d.html fehlt. Zuerst npm run build ausführen." >&2; exit 1; }
[ -f ERKLAERUNG.md ] || { echo "Fehler: ERKLAERUNG.md fehlt." >&2; exit 1; }

node scripts/md-to-html.mjs ERKLAERUNG.md ERKLAERUNG.html

rm -rf qa/package
mkdir -p "$STAGE"

# 1. Alle versionierten Dateien übernehmen (ohne das Paket selbst und die erzeugte HTML-Erklärung).
git ls-files -z | while IFS= read -r -d '' f; do
  if [ "$f" = "$ZIP" ] || [ "$f" = "ERKLAERUNG.html" ]; then continue; fi
  mkdir -p "$STAGE/$(dirname "$f")"
  cp "$f" "$STAGE/$f"
done

# 2. Erklärung und Bilder übernehmen (auch wenn sie noch nicht versioniert sind).
cp ERKLAERUNG.md ERKLAERUNG.html "$STAGE/"
mkdir -p "$STAGE/Bilder"
cp Bilder/*.jpg "$STAGE/Bilder/"

# 3. Die Einzeldatei liegt zusätzlich ganz oben im Paket.
cp public/db-simulator-3d.html "$STAGE/DB-Simulator-3D.html"

# 4. Rechte vereinheitlichen (für Windows, Linux und macOS).
find "$STAGE" -type d -exec chmod 755 {} +
find "$STAGE" -type f -exec chmod 644 {} +

# 5. ZIP schreiben.
rm -f "$ZIP"
( cd "$STAGE/.." && zip -r -q -X "../../$ZIP" "$NAME" -x '*.DS_Store' )
echo "Paket geschrieben: $ZIP ($(du -h "$ZIP" | cut -f1), $(find "$STAGE" -type f | wc -l) Dateien)"
