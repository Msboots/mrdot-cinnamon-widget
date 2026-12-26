#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
dst="$HOME/.local/share/cinnamon/desklets/mrdot-chat@community"
bindir="$HOME/.local/bin"
if [[ -e "$dst" ]]; then echo "Widget already exists: $dst. Back it up/remove it first."; exit 1; fi
for f in bin/*; do [[ ! -e "$bindir/${f##*/}" ]] || { echo "Existing helper: ${f##*/}"; exit 1; }; done
for f in systemd/*.service; do [[ ! -e "$HOME/.config/systemd/user/${f##*/}" ]] || { echo "Existing service: ${f##*/}"; exit 1; }; done
python3 -c 'from PIL import Image'
mkdir -p "$dst" "$bindir"
cp -r desklet/mrdot-chat@community/. "$dst/"
python3 scripts/assets.py "$dst" "$@"
for f in bin/*; do install -m 755 "$f" "$bindir/"; done
mkdir -p "$HOME/.config/systemd/user"
for f in systemd/*.service; do install -m 644 "$f" "$HOME/.config/systemd/user/"; done
echo 'Installed. Add MrDot Chat Launcher in Cinnamon Settings → Desklets. Optional microphone services are NOT started; see README.'
