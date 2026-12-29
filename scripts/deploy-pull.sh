#!/usr/bin/env bash
# Pull latest code and OVERWRITE local project data with the repository version.
# Use this on the production server so requirements/documents match what was
# committed from the local dev environment (store.json, uploads, proposals).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

REMOTE="${DEPLOY_REMOTE:-origin}"
BRANCH="${DEPLOY_BRANCH:-master}"

if git rev-parse --verify "$BRANCH" >/dev/null 2>&1; then
  : # local branch exists
elif git rev-parse --verify "${REMOTE}/${BRANCH}" >/dev/null 2>&1; then
  git checkout -B "$BRANCH" "${REMOTE}/${BRANCH}"
else
  echo "Branch ${REMOTE}/${BRANCH} not found." >&2
  exit 1
fi

BEFORE_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"

echo "==> Fetching ${REMOTE}/${BRANCH}..."
git fetch "$REMOTE" "$BRANCH"

# Project data the server changed since the last deploy (tracked files under projects/data and
# projects/uploads) is about to be overwritten by the reset. Keep a copy first, always; with
# KEEP_SERVER_DATA=1 the server's versions are put back after the reset instead of the repo's.
CHANGED_DATA="$(git diff --name-only HEAD -- projects/data projects/uploads 2>/dev/null || true)"
BACKUP_DIR=""
if [[ -n "$CHANGED_DATA" ]]; then
  BACKUP_DIR="${DEPLOY_BACKUP_DIR:-$REPO_ROOT/../yourlab-deploy-backups}/$(date +%Y%m%d-%H%M%S)-${BEFORE_SHA}"
  mkdir -p "$BACKUP_DIR"
  while IFS= read -r file; do
    [[ -f "$file" ]] || continue
    mkdir -p "$BACKUP_DIR/$(dirname "$file")"
    cp -p "$file" "$BACKUP_DIR/$file"
  done <<< "$CHANGED_DATA"
  echo "==> Server data changed since the last deploy, backed up to ${BACKUP_DIR}:"
  echo "$CHANGED_DATA" | sed 's/^/      /'
fi

echo "==> Resetting to ${REMOTE}/${BRANCH} (discards local code/data edits)..."
git reset --hard "${REMOTE}/${BRANCH}"


AFTER_SHA="$(git rev-parse --short HEAD)"
echo "==> Git: ${BEFORE_SHA} -> ${AFTER_SHA}"

echo "==> Restoring versioned project data from repository..."
git checkout HEAD -- \
  projects/data/store.json \
  projects/uploads \
  generated_proposals \
  2>/dev/null || true

# After the repository's data is in place: the server's, when asked to keep it.
if [[ -n "$BACKUP_DIR" && "${KEEP_SERVER_DATA:-0}" == "1" ]]; then
  echo "==> KEEP_SERVER_DATA=1: putting the server's data back over the repository's..."
  (cd "$BACKUP_DIR" && find projects -type f) | while IFS= read -r file; do
    mkdir -p "$(dirname "$file")"
    cp -p "$BACKUP_DIR/$file" "$file"
  done
elif [[ -n "$BACKUP_DIR" ]]; then
  echo "WARNING: the files above now hold the repository's version. The server's are in ${BACKUP_DIR}." >&2
  echo "         To keep the server's data on a deploy, run with KEEP_SERVER_DATA=1." >&2
fi

# Stamp build version so the UI/API can confirm which commit is live.
BUILD_FILE="projects/public/build-version.txt"
echo "${AFTER_SHA}" > "$BUILD_FILE"
echo "==> Wrote ${BUILD_FILE} (${AFTER_SHA})"

# Sanity check: new UI should NOT list atas inside each delivery phase card.
if grep -q "label: 'Atas'" projects/public/delivery-os-ui.js 2>/dev/null; then
  echo "WARNING: delivery-os-ui.js still contains per-phase Atas sections (old UI)." >&2
else
  echo "==> UI check OK: atas are not rendered per delivery phase."
fi

if [[ -f server/package.json ]]; then
  echo "==> Installing server dependencies..."
  (cd server && npm install --production)
fi

if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files yourlab.service >/dev/null 2>&1; then
  echo "==> Restarting yourlab service..."
  sudo systemctl restart yourlab
  sleep 2
  if systemctl is-active --quiet yourlab; then
    echo "==> yourlab service is active."
  else
    echo "ERROR: yourlab service failed to start. Check: sudo journalctl -u yourlab -n 40" >&2
    exit 1
  fi
else
  echo "WARNING: no yourlab.service on this machine. The files are new, but the server still runs the old code: restart it." >&2
fi

# The files and the process are two things: say which commit is really answering.
RUNNING="$(curl -s --max-time 5 http://127.0.0.1:3000/api/projects/version | grep -o '"running":"[^"]*"' | cut -d'"' -f4 || true)"
if [[ -n "$RUNNING" && "$RUNNING" != "$AFTER_SHA" ]]; then
  echo "WARNING: the server is running ${RUNNING}, not ${AFTER_SHA}. Restart it." >&2
fi

echo ""
echo "==> Deploy complete."
echo "    Commit: ${AFTER_SHA}"
echo "    Verify: curl -s http://127.0.0.1:3000/api/projects/version"
echo "    Browser: hard refresh /projects (Ctrl+Shift+R) or purge Cloudflare cache if needed."
