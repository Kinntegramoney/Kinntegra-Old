#!/bin/bash
# =============================================================================
# kinntegraapi startup — fast boot with cached chromium runtime deps.
#
# WHY: the previous startup command ran `apt-get update && apt-get install
# chromium && npm install -g node@18.17.1 --force && npm install --force`
# on EVERY container recycle, pushing cold start to 10-25 minutes. The
# chromium package is 150+MB of downloads whose only purpose is to pull in
# shared libraries (libnss3, libgbm1, etc.) that puppeteer's bundled
# Chromium at /home/site/wwwroot/.cache/puppeteer/chrome/ actually needs.
#
# This script:
#   1. Caches the .deb packages to /home/apt-cache/ (persistent across restarts).
#   2. On subsequent boots, `dpkg -i` the cached .debs — no network, ~15s instead of 5+ min.
#   3. Skips the destructive `npm install -g node@18.17.1 --force` (base image
#      ships Node 20 LTS, which puppeteer v22 supports fine).
#   4. Skips `npm install --force` because /home/site/wwwroot/node_modules
#      is persistent and already populated. Falls back only if truly empty.
# =============================================================================
set -e

APT_CACHE="/home/apt-cache"
APT_ARCHIVES="$APT_CACHE/archives"
APP_DIR="/home/site/wwwroot"
LOG_PREFIX="[kinntegra-startup $(date -u +%H:%M:%S)]"

echo "$LOG_PREFIX node $(node --version 2>/dev/null || echo '(missing)'), start"

# -----------------------------------------------------------------------------
# Step 1 — ensure chromium runtime deps are installed. Use /home/apt-cache
# as a persistent .deb cache so apt-get only has to download them once.
# -----------------------------------------------------------------------------
if ! ldconfig -p 2>/dev/null | grep -q 'libnss3\.so'; then
    mkdir -p "$APT_ARCHIVES"

    if [ -z "$(ls -A $APT_ARCHIVES 2>/dev/null)" ]; then
        echo "$LOG_PREFIX apt cache empty — downloading chromium deps (one-time)"
        apt-get update -yy
        # Download-only; the .debs land in /var/cache/apt/archives/
        apt-get install -yy --no-install-recommends --download-only chromium
        cp /var/cache/apt/archives/*.deb "$APT_ARCHIVES/" 2>/dev/null || true
        echo "$LOG_PREFIX cached $(ls $APT_ARCHIVES | wc -l) .deb files to $APT_ARCHIVES"
    fi

    echo "$LOG_PREFIX installing chromium deps from cache"
    # Install from cached .debs; apt resolves deps and uses local archives.
    apt-get install -yy --no-install-recommends -o Dir::Cache::Archives="$APT_ARCHIVES" chromium \
        || { echo "$LOG_PREFIX cache install failed, falling back to apt-get"; apt-get update -yy && apt-get install -yy --no-install-recommends chromium; }
else
    echo "$LOG_PREFIX libnss3 already present — skipping chromium install"
fi

# -----------------------------------------------------------------------------
# Step 2 — ensure node_modules is present. It's persistent at
# /home/site/wwwroot/node_modules, so only install if truly empty.
# -----------------------------------------------------------------------------
cd "$APP_DIR"
if [ ! -d "$APP_DIR/node_modules" ] || [ -z "$(ls -A $APP_DIR/node_modules 2>/dev/null)" ]; then
    echo "$LOG_PREFIX node_modules missing — running npm ci"
    npm ci --omit=dev --no-fund --no-audit || npm install --no-fund --no-audit
else
    echo "$LOG_PREFIX node_modules ok ($(ls $APP_DIR/node_modules | wc -l) packages) — skipping npm install"
fi

# -----------------------------------------------------------------------------
# Step 3 — launch the app.
# -----------------------------------------------------------------------------
echo "$LOG_PREFIX node $(node --version), starting app"
exec npm run start
