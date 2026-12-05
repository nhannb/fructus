#!/usr/bin/env bash
# Styles for the local preview (dev/styles/, not committed). Inside Wealthfolio an add-on gets the host's prebuilt
# stylesheet only, so a class the host app does not use itself (text-right, for one) does nothing there.
#   bash dev/fetch-styles.sh main-XXXX.css   the real thing: a running Wealthfolio's /assets/main-*.css, saved to a
#                                            file. Then `node dev/check-classes.mjs` lists classes it lacks.
#   bash dev/fetch-styles.sh                 an approximation: Wealthfolio's stylesheet source at a tag, compiled
#                                            with the UI kit's classes only (some host-only classes are missing).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/styles"
if [ $# -ge 1 ]; then
  cp "$1" "$here/styles/globals.css"
  cp "$1" "$here/styles/host.css"
  echo "dev/styles: host stylesheet $(basename "$1")"
  exit 0
fi
v="${WEALTHFOLIO_VERSION:-v3.13.1}"
base="https://raw.githubusercontent.com/afadil/wealthfolio/$v/apps/frontend/src"
curl -fsSL "$base/themes/generated/themes.css" -o "$here/styles/themes.css"
curl -fsSL "$base/globals.css" \
  | grep -vE '^@import "(tw-animate-css|@fontsource)|^@plugin|^@source' \
  | sed 's#^@import "tailwindcss";#@import "tailwindcss" source(none);#; s#@import "./themes/generated/themes.css";#@import "./themes.css";\n@source "../../node_modules/@wealthfolio/ui/dist";#' \
  > "$here/styles/globals.css"
echo "dev/styles: compiled from Wealthfolio $v source (approximation)"
