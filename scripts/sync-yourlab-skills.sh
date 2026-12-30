#!/usr/bin/env bash
# Pins the yourlab skills the platform ships (projects/docs/claude-skills-plan.md): copies skills/
# from a checkout of yourlabpt/yourlab-skills and records its version and commit.
# Usage: scripts/sync-yourlab-skills.sh [path to yourlab-skills]   (default: ../../yourlab-skills)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${1:-$ROOT/../../yourlab-skills}"
DEST="$ROOT/projects/vendor/yourlab-skills"
[[ -f "$SRC/.claude-plugin/plugin.json" ]] || { echo "Not a yourlab-skills checkout: $SRC" >&2; exit 1; }
if [[ -n "$(git -C "$SRC" status --porcelain -- skills)" ]]; then echo "Uncommitted changes in $SRC/skills: commit them first." >&2; exit 1; fi
rm -rf "$DEST" && mkdir -p "$DEST"
cp -R "$SRC/skills" "$DEST/skills"
# The scanner of yourlab-scan is this platform's own code in one file: here Claude has the tool (sincronizar_repositorio).
rm -rf "$DEST/skills/yourlab-scan/scripts"
# The manifests too: the copy is itself an installable plugin and marketplace (claude plugin marketplace add <this folder>).
cp -R "$SRC/.claude-plugin" "$DEST/.claude-plugin"
VERSION="$(node -p "require('$SRC/.claude-plugin/plugin.json').version")"
COMMIT="$(git -C "$SRC" rev-parse --short HEAD)"
printf '{ "version": "%s", "commit": "%s" }\n' "$VERSION" "$COMMIT" > "$DEST/VERSION.json"
echo "Pinned yourlab skills $VERSION ($COMMIT) in projects/vendor/yourlab-skills"
