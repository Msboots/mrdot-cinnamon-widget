# MrDot Cinnamon Widget · 1.1.0

An unofficial local desktop launcher for ChatGPT on Linux Mint / Cinnamon (X11). The avatar is frameless, animated and follows the pointer locally. It can float above other windows. No ChatGPT API, cloud session credentials, personal avatar, or private chat link is bundled.

## Features

- Six idle frames and sixteen directional gaze frames; import your own authorized v2 sprite sheet or use the neutral demo.
- Click the avatar to reveal three pixel-style buttons above it, one after another: chat launcher, microphone, pin/unpin. The pin keeps the floating window above other windows. Drag it to move it.
- Optional microphone integration: F1 toggles only the unique active native ChatGPT capture stream. If muted, the mic button remains visible even when the other buttons are hidden. F1 is released outside a call. It does not record audio, send any key content, or mute other applications. If the stream is ambiguous, it does nothing.
- Visible local work status (`working`, `waiting`, `ready`, `unknown`), call timer and compact customizable microphone dot. Right click → **Настройки виджета…** to show/hide the dot, adjust both colors, or reset. Settings apply immediately.
- Status is explicitly supplied on the local machine and expires in 180 seconds; it is not a cloud ChatGPT activity API. Labels are in Russian.

## Requirements

Linux Mint / Cinnamon X11, Python 3, Pillow, GTK 3 bindings, Python Xlib, PulseAudio or PipeWire with `pactl`, `wmctrl`, `xprop`, `gtk-launch`, and a native `chatgpt.desktop` launcher. Packages for Mint/Ubuntu include:

```bash
sudo apt install python3-pil python3-gi gir1.2-gtk-3.0 python3-xlib pulseaudio-utils wmctrl x11-utils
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

Only signal actual local task states. Refresh `working` during long-running tasks; an expired or absent signal becomes unknown. No personal chats or credentials are read by this integration.

## Development and tests

```bash
python3 tests/check.py
```

Tests install into a temporary home, validate 22 neutral frames, check syntax and status helper, and verify optional service files without starting them. They do not toggle a real microphone or validate visual interactions. The original installed personal widget remains independent of this community edition.

## Remove

Unpin/remove the widget from Cinnamon Settings first, then stop optional services as above and remove the release-specific files/directories under `~/.local/share/cinnamon/desklets/mrdot-chat@community`, `~/.local/bin/mrdot-widget-*`, and `~/.config/systemd/user/mrdot-widget-{call,mic-hotkey}.service`. Optional visual preferences are stored under `~/.config/mrdot-widget-release`. Do not remove unrelated files or user artwork.

MIT license applies to the original code and generic demo assets. User-imported artwork is not licensed by this project. Independent project, not an official OpenAI product.
