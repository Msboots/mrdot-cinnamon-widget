# MrDot Cinnamon Widget · 1.2.0

An unofficial local desktop launcher for ChatGPT on Linux Mint / Cinnamon (X11). The avatar is frameless, animated and follows the pointer locally. It can float above other windows. No ChatGPT API, cloud session credentials, personal avatar, or private chat link is bundled.

## Preview

![MrDot desktop widget preview — compact and expanded control states](docs/preview.png)

*Illustrated with the bundled neutral avatar and original control icons, using synthetic demo states. [View the actual isolated GTK test screenshot](docs/demo.png).*

## Features

- Six idle frames and sixteen directional gaze frames; import your own authorized v2 sprite sheet or use the neutral demo.
- Click the avatar to reveal three pixel-style buttons above it, one after another: chat launcher, microphone, pin/unpin. The pin keeps the floating window above other windows. Drag it to move it; pin/unpin keeps the actual avatar position. A deliberate drag requires movement beyond the click threshold. Escape cancels a desktop drag without leaving the cursor grabbed.
- Optional microphone integration: F1 toggles only the unique active native ChatGPT capture stream. If muted, the mic button remains visible even when the other buttons are hidden. F1 is released outside a call. It does not record audio, send any key content, or mute other applications. If the stream is ambiguous, it does nothing.
- Visible work status (`working`, `browser`, `waiting`, `ready`, `idle`, `unknown`), call timer above the avatar (below the flyout controls) and compact customizable microphone dot. Right click → **Настройки виджета…** to show/hide the dot, adjust both colors, or reset. Settings apply immediately.
- Work status is explicitly supplied on the local machine and expires in 180 seconds; it is not a cloud ChatGPT activity API. With no fresh work status, the existing local call monitor supplies a separate fresh signal: «Звонок» during an active call or «Mint» while the monitor responds. The tooltip marks the last work status as stale and explains whether an explicit Dot action signal is fresh. Labels are in Russian.

## Requirements

Linux Mint / Cinnamon X11, Python 3, Pillow, GTK 3 bindings, Python Xlib, PulseAudio or PipeWire with `pactl`, `wmctrl`, `xprop`, `gtk-launch`, and a native `chatgpt.desktop` launcher. Packages for Mint/Ubuntu include:

```bash
sudo apt install python3-pil python3-gi gir1.2-gtk-3.0 python3-xlib pulseaudio-utils wmctrl x11-utils libgtk-3-bin
```

## Install

```bash
bash install.sh
# Or import your own authorized v2 sprite sheet:
bash install.sh --sprite /path/to/spritesheet.png
```

Add **MrDot Chat Launcher** in Cinnamon Settings → Desklets. Install places files in your home directory, refuses to overwrite existing helpers, and does not alter your desktop layout, start services, or restart ChatGPT. The launcher focuses a native ChatGPT window or starts the application. It does not identify a private chat.

### Optional microphone and F1

Run from your normal X11 desktop session, after checking that no other global F1 binding or personal MrDot microphone service conflicts:

```bash
systemctl --user daemon-reload
systemctl --user enable --now mrdot-widget-call.service mrdot-widget-mic-hotkey.service
```

To turn these optional services off:

```bash
systemctl --user disable --now mrdot-widget-mic-hotkey.service mrdot-widget-call.service
```

The code verifies a fresh cache and a single matching active capture stream before toggling it. F1 grabs only that key while a matching call is active; outside calls it behaves normally. While in a call, F1 is reserved for the widget. It may not work with other desktop app variants or Wayland.

### Local task status

```bash
~/.local/bin/mrdot-widget-status working
~/.local/bin/mrdot-widget-status waiting
~/.local/bin/mrdot-widget-status ready
~/.local/bin/mrdot-widget-status unknown
```

Only signal actual task states. Refresh `working` during long-running tasks only while doing that work; an expired or absent signal falls back to local telemetry. The community package does not bundle a remote connector or an official activity API; a remote operator must already have explicitly authorized access to the machine. No personal chats or credentials are read by this integration.

### Explicit remote Dot action signal

An already-authorized remote terminal can explicitly report a current action using:

```bash
~/.local/bin/mrdot-widget-status browser --scope dot --ttl 180
~/.local/bin/mrdot-widget-status working --scope dot --ttl 180
~/.local/bin/mrdot-widget-status idle --scope dot --ttl 180
```

This uses a separate atomic status file, prioritizes only fresh explicit Dot events, and expires them after the selected TTL (maximum 180 seconds). No endpoint, credentials, or automatic cloud-activity inference is added. `waiting` means waiting for a real prerequisite; `ready` means finished, and `idle` means not working. After expiry, the widget falls back to actual local work/call monitor state and marks prior Dot state stale.

## Development and tests

```bash
python3 tests/check.py
```

Tests install into a temporary home, validate 22 neutral frames, check JS/Python syntax, explicit-status freshness and fallback parity, click/drag logic, and pin/unpin coordinate handoff; optional service files are checked without starting them. Development tests require Node.js and Pillow. Actual desktop/audio integration depends on your Cinnamon and ChatGPT build; tests do not toggle a real microphone. The original installed personal widget remains independent of this community edition.

## Remove

Unpin/remove the community widget from Cinnamon Settings first, stop the optional services as above, then remove only the release-specific files/directories under `~/.local/share/cinnamon/desklets/mrdot-chat@community`, `~/.local/bin/mrdot-widget-*`, and `~/.config/systemd/user/mrdot-widget-{call,mic-hotkey}.service`. Optional visual preferences are stored under `~/.config/mrdot-widget-release`. Do not remove unrelated files or user artwork. For an upgrade, first back up your imported sprite and preferences, stop the community services and remove the old community installation; run the new installer, add the desklet again and re-enable only the optional services you use. The installer never overwrites an existing installation.

MIT license applies to the original code and generic demo assets. User-imported artwork is not licensed by this project. Independent project, not an official OpenAI product.
