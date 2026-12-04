#!/usr/bin/env bash
# Run any npm command inside a throwaway container that can see this project
# folder and nothing else: no home directory, no AWS login, no SSH keys.
# The site's npm packages are third-party code, so they never run on the host.
#
#   ./scripts/npm.sh run dev        # live preview at http://localhost:4321 (shows drafts, search works)
#   ./scripts/npm.sh run build      # production build into dist/
#   ./scripts/npm.sh run preview    # serve dist/ at http://localhost:4321
#   ./scripts/npm.sh install        # after changing package.json
set -euo pipefail

cd "$(dirname "$0")/.."
image="docker.io/library/node:24-bookworm-slim"
runtime="$(command -v podman || command -v docker)"

args=("$@")
# The dev and preview servers must listen on all interfaces inside the container;
# the port is published on localhost only.
#
# --ignore-lock: Astro notes the process ID of a running server in .astro/ and
# refuses to start while that process looks alive. Every container numbers its
# processes from 1 again, so a note left by a stopped preview matches an unrelated
# process and blocks the next start. The published port already prevents two
# previews at the same time.
if [[ "${1:-}" == "run" && ( "${2:-}" == "dev" || "${2:-}" == "preview" ) ]]; then
  args+=(-- --host 0.0.0.0 --ignore-lock)
fi

tty=()
[[ -t 0 && -t 1 ]] && tty=(-it)

exec "$runtime" run --rm "${tty[@]}" \
  --cap-drop=all --security-opt no-new-privileges \
  -p 127.0.0.1:4321:4321 \
  -v "$PWD":/work -w /work \
  -e npm_config_cache=/tmp/npm-cache \
  -e npm_config_update_notifier=false \
  -e ASTRO_TELEMETRY_DISABLED=1 \
  -e SHOW_DRAFTS="${SHOW_DRAFTS:-0}" \
  "$image" npm "${args[@]}"
