#!/usr/bin/env bash
# The repository scan in one file, for the yourlab-scan skill: run it after changing lib/ler-codigo.js,
# lib/code-outline.js, lib/desenho-lido.js or lib/packs-leitura.js.
# Usage: projects/scripts/fazer-scan.sh [path to yourlab-skills]   (default: ../../../yourlab-skills)
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
SKILLS="${1:-$AQUI/../../../yourlab-skills}"
[[ -d "$SKILLS/skills" ]] || { echo "Not a yourlab-skills checkout: $SKILLS" >&2; exit 1; }
mkdir -p "$SKILLS/skills/yourlab-scan/scripts"
npx --yes esbuild@0.25 "$AQUI/ler-repositorio.js" --bundle --minify --platform=node --target=node18 --log-level=warning --outfile="$SKILLS/skills/yourlab-scan/scripts/scan.js"
echo "Wrote $SKILLS/skills/yourlab-scan/scripts/scan.js"
