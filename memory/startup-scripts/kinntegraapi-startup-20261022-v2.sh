#!/bin/bash
# =============================================================================
# kinntegraapi startup — fast boot with cached chromium runtime deps.
#
# WHY the previous command was slow:
#   apt-get update -yy && apt-get install chromium -yy             (~5-7m: full apt download)
#   && npm install -g node@18.17.1 --force                         (~1-2m: downloads & installs Node 18)
#   && npm install --force                                          (~3-5m: reinstalls all deps)
#   && npm run start                                                (starts app)
#   => total 10-15m per cold start.
#
# Why Node 18 is needed: canvas@2.11.2 and sharp@0.33.5 native binaries at
# /home/site/wwwroot/node_modules were compiled for NODE_MODULE_VERSION 108
# (Node 18). On Node 20 (NODE_MODULE_VERSION 115) the app crashes immediately
# with "The module ... was compiled against a different Node.js version".
# Rebuilding on Node 20 is a separate migration — not done here.
#
# What this script does:
#   1. Install chromium runtime libs from a persistent /home/apt-cache/ (one-time
#      download on first boot; dpkg from cache on every subsequent boot).
#   2. Install Node 18.17.1 globally (same as before — the npm install step is
#      still the main unavoidable cost, ~1-2m).
#   3. Skip `npm install --force` because /home/site/wwwroot/node_modules is
#      persistent and already populated (435+ packages). Only reinstall if the
#      directory is truly missing.
#   4. Start the app.
#
# Rollback: restore the original startup command via Azure Portal → kinntegraapi
# → Configuration → General settings → Startup Command. The original string is
# preserved at /app/memory/startup-command-before-20261022.json inside the agent
# workspace.
# =============================================================================
set -e

APT_CACHE="/home/apt-cache"
APT_ARCHIVES="$APT_CACHE/archives"
APP_DIR="/home/site/wwwroot"
LOG_PREFIX="[kinntegra-startup $(date -u +%H:%M:%S)]"

log() { echo "$LOG_PREFIX $*"; }

log "boot start, node $(node --version 2>/dev/null || echo missing)"

# -----------------------------------------------------------------------------
# Step 1 — ensure chromium runtime libs are installed. The /usr/* filesystem is
# wiped on every container recycle, so we re-apply them each boot — but from a
# persistent .deb cache in /home/apt-cache/.
# -----------------------------------------------------------------------------
if ! ldconfig -p 2>/dev/null | grep -q 'libnss3\.so'; then
    mkdir -p "$APT_ARCHIVES"

    # First-ever boot: download .debs once into /home/apt-cache/archives/.
    if [ -z "$(ls -A $APT_ARCHIVES 2>/dev/null)" ]; then
        log "apt cache empty — downloading chromium deps (one-time, ~5m)"
        apt-get update -yy
        apt-get install -yy --no-install-recommends --download-only chromium
        cp /var/cache/apt/archives/*.deb "$APT_ARCHIVES/" 2>/dev/null || true
        log "cached $(ls $APT_ARCHIVES | wc -l) .deb files to $APT_ARCHIVES ($(du -sh $APT_ARCHIVES | cut -f1))"
    fi

    log "installing chromium from cached .debs"
    # Point apt at the cached archives dir. If anything is missing, fall back to
    # a fresh apt-get install so we never block the boot on a cache miss.
    apt-get install -yy --no-install-recommends -o Dir::Cache::Archives="$APT_ARCHIVES" chromium \
        || { log "cache install failed — falling back to apt-get"; apt-get update -yy && apt-get install -yy --no-install-recommends chromium; }
    log "chromium deps installed"
else
    log "libnss3 already present — skipping chromium install"
fi

# -----------------------------------------------------------------------------
# Step 2 — install Node 18.17.1 globally so the Node 18-compiled canvas/sharp
# native binaries load correctly. This is unchanged from the previous startup
# command and is the only remaining ~1-2m step.
# -----------------------------------------------------------------------------
CURRENT_NODE=$(node --version 2>/dev/null || echo none)
if [ "$CURRENT_NODE" != "v18.17.1" ]; then
    log "node is $CURRENT_NODE — installing Node 18.17.1"
    npm install -g node@18.17.1 --force
    log "node downgraded to $(node --version)"
else
    log "node already v18.17.1 — skipping global install"
fi

# -----------------------------------------------------------------------------
# Step 3 — ensure node_modules is present. It's persistent and already
# populated; only reinstall if genuinely missing.
# -----------------------------------------------------------------------------
cd "$APP_DIR"
if [ ! -d "$APP_DIR/node_modules" ] || [ -z "$(ls -A $APP_DIR/node_modules 2>/dev/null)" ]; then
    log "node_modules missing — running npm install --force"
    npm install --force --no-fund --no-audit
else
    log "node_modules ok ($(ls $APP_DIR/node_modules | wc -l) packages) — skipping npm install"
fi

# -----------------------------------------------------------------------------
# Step 4 — launch the app.
# -----------------------------------------------------------------------------
log "starting app on node $(node --version)"
exec npm run start
