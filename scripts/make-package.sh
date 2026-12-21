#!/usr/bin/env bash
# Baut das Weitergabe-Paket DB-Simulator-3D-Paket.zip im Projektordner.
# Inhalt: alle Projektdateien (versioniert oder neu und nicht in .gitignore), die Einzeldatei
# oben im Paket, die Erklärung (Markdown und HTML) und die Screenshots unter Bilder/.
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

# 1. Alle Projektdateien übernehmen: versionierte und neue, die nicht in .gitignore stehen.
#    node_modules, dist, qa, .git und das Archiv selbst sind dadurch automatisch draußen.
git ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' f; do
  case "$f" in
    "$ZIP"|"ERKLAERUNG.html"|"qa/package/"*) continue ;;
  esac
  [ -f "$f" ] || continue   # gelöschte, noch versionierte Dateien überspringen
  mkdir -p "$STAGE/$(dirname "$f")"
  cp "$f" "$STAGE/$f"
done

# 2. Die frisch erzeugte HTML-Erklärung und die Einzeldatei zusätzlich ganz oben ins Paket.
cp ERKLAERUNG.html "$STAGE/"
cp public/db-simulator-3d.html "$STAGE/DB-Simulator-3D.html"

# 3. Rechte vereinheitlichen (für Windows, Linux und macOS).
find "$STAGE" -type d -exec chmod 755 {} +
find "$STAGE" -type f -exec chmod 644 {} +

# 4. ZIP schreiben.
rm -f "$ZIP"
( cd "$STAGE/.." && zip -r -q -X "../../$ZIP" "$NAME" -x '*.DS_Store' )
echo "Paket geschrieben: $ZIP ($(du -h "$ZIP" | cut -f1), $(find "$STAGE" -type f | wc -l) Dateien)"

if git status --porcelain | grep -q .; then
  echo "Hinweis: Das Paket enthält den aktuellen Arbeitsstand; es gibt noch nicht committete Änderungen."
fi
