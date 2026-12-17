#!/usr/bin/env bash
# Installs the frontend updater and its systemd user units, then builds the frontend once.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
state="$HOME/.local/share/t3code-fork"
units="$HOME/.config/systemd/user"
mkdir -p "$state" "$units"
install -m 755 "$here/update-frontend.sh" "$state/update-frontend.sh"
install -m 644 "$here"/systemd/t3code-fork-frontend.{service,path,timer} "$units/"
systemctl --user daemon-reload
systemctl --user enable --now t3code-fork-frontend.path t3code-fork-frontend.timer
systemctl --user start t3code-fork-frontend.service
echo "Custom frontend folder: $state/frontend"
