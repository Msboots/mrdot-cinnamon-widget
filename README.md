# MrDot Cinnamon Widget

An unofficial, local desktop launcher for the native ChatGPT application on Linux Mint / Cinnamon (X11). A click focuses the existing ChatGPT window, or launches the desktop application if it is closed. It does not open browser tabs, read chat content, or use API keys.

- Six-frame idle animation and sixteen directional gaze frames; the cursor position is used locally and not stored.
- Right-click the desktop widget and choose **Закрепить поверх окон** to pin an animated floating window above normal windows. Right-click it and choose **Снять закрепление** to return to the desktop. Drag the floating widget to move it.
- An optional local status indicator shows an explicitly supplied Mint task state; stale data displays an unknown state. It is **not** a live API for ChatGPT cloud activity.
- Demo graphics are neutral and generated locally. Import your own v2 1536×2288 sprite sheet instead; no personal avatar or chat identifier is bundled.

## Requirements

Linux Mint / Cinnamon on X11, Python 3, Pillow, Python GTK 3 bindings, `wmctrl`, `xprop`, `gtk-launch`, and a native ChatGPT desktop launcher named `chatgpt.desktop`. If dependencies are missing, Ubuntu/Mint packages include `python3-pil python3-gi gir1.2-gtk-3.0 wmctrl x11-utils`. Installation uses your home directory and does not need sudo.

## Install

```bash
bash install.sh
# Or use your own authorized v2 sprite sheet:
bash install.sh --sprite /path/to/spritesheet.png
```

In Cinnamon Settings → Desklets, add **MrDot Chat Launcher**. The widget is separate from the app's companion. It brings the app's current window forward; deep linking to a particular private chat is not supported. No call or running application is restarted.

## Optional local task status integration

```bash
~/.local/bin/mrdot-widget-status working
~/.local/bin/mrdot-widget-status waiting
~/.local/bin/mrdot-widget-status ready
~/.local/bin/mrdot-widget-status unknown
```

Call these only when the local state is actually known. The status expires after 180 seconds; update the working timestamp if the task is still running. No chat content, credentials, or remote calls are recorded. The current labels/context menus are in Russian.

## Remove

Remove the desklet through Cinnamon Settings and unpin the floating window if needed. Then remove only the installed release-specific directories/files:

- `~/.local/share/cinnamon/desklets/mrdot-chat@community`
- `~/.local/bin/mrdot-widget-open`, `mrdot-widget-float`, `mrdot-widget-status`
- optional cached `~/.cache/mrdot-widget-release-status.json`

The widget is an independent project, not an official OpenAI product. Original code and generic demo assets are MIT-licensed. User-imported artwork is not included in the license grant.
