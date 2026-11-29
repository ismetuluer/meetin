<p align="center">
  <img src="docs/screenshots/meetin-mascot.png" alt="Meetin mascot" width="112" />
</p>

<h1 align="center">Meetin</h1>

<p align="center">
  A text expander for Windows 10/11. Type an abbreviation, press space, and the text appears in any program.<br />
  Runs locally and never writes your keystrokes anywhere. A floating sheep mascot keeps you company.
</p>

<p align="center">
  <a href="README.md">Türkçe</a> · <b>English</b>
</p>

---

## Preview

| Expand as you type | Mascot and radial menu |
| --- | --- |
| <img src="docs/screenshots/en/expand.gif" alt="addr and dt abbreviations expand to an address and a date in Notepad" width="440" /> | <img src="docs/screenshots/en/radial.gif" alt="Radial menu opened by right-clicking the mascot" width="300" /> |
| **Studio and folder tree** | **Settings and statistics** |
| <img src="docs/screenshots/en/studio.gif" alt="Browsing the folder tree and dragging a phrase into a folder" width="440" /> | <img src="docs/screenshots/en/settings.gif" alt="Day, week, month statistics and switching between light and dark theme" width="440" /> |

Recorded with sample data.

## What it does

**Expansion**
- Abbreviation + trigger (space, Enter, Tab or punctuation) → the text is typed in the program you are using.
- Case modes: *Keep original*, *Match case* (`brb` → be right back, `BRB` → BE RIGHT BACK) and *Exact*. Turkish `i/İ` and `ı/I` are handled correctly.
- Variables: `{tarih}` (date), `{tarih:uzun}` (long date, e.g. Sunday, 29 November 2026), `{tarih:+1g}`, `{saat}` (time), `{pano}` (clipboard), `{imleç}` (cursor), fill-in fields `{alan:Name}` and fields with options.
- Rich content (bold, lists, links, images) pastes with formatting into Word and Outlook.
- Backspace right after an expansion undoes it.
- `Shift+F3`: cycles the case of selected text in any program (lower → Title → UPPER).

**Mascot**
- Left click: search island. Find a phrase as you type, press Enter to paste it.
- Right click: radial menu. Quick add phrase, open Meetin, pause, mute, hide, mini game, quit.
- Select text with the mouse and an **+ Add** bubble appears next to it (only in programs that expose their text; the clipboard is never touched).
- Drag and throw it around; optionally hides in full-screen apps.

**Studio**
- Folder tree, drag and drop to move (`Ctrl` to copy), 16 preset folder colors plus your own.
- Folders can have an abbreviation that types all of their phrases at once.
- `Delete` deletes, `Ctrl+Z` undoes, `F2` renames a folder. A deleted folder comes back from the trash with its phrases.
- Version history, clipboard history, Day / Week / Month usage statistics.
- Import: CSV, JSON, `.mee`. Export: `.mee` (with formatting and images), CSV, AutoHotkey; you choose where to save.
- Light / dark theme, Mica and Acrylic backgrounds on Windows 11, four text sizes, English and Turkish interface.
- `F1` in-app help, `Ctrl+K` command palette.

## Default shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Alt+F` | Open the search island |
| `Ctrl+Alt+E` | Quick add from selected text |
| `Ctrl+Alt+S` | Open Meetin |
| `Ctrl+Alt+P` | Pause / resume expansion |
| `Ctrl+Alt+Space` | Show / hide the mascot |
| `Shift+F3` | Cycle the case of selected text |

Shortcuts can be changed in **Settings › Shortcuts**.

## Install

[Download the latest release](https://github.com/ismetuluer/meetin/releases/latest):

- **Installer:** `Meetin_<version>_x64-setup.exe`
- **Portable:** `Meetin_<version>_portable.zip`, no installation needed.

Both keep their data in `%APPDATA%\Meetin\`. Meetin checks GitHub for a new release at startup and once a day; an update is not installed unless its signature verifies ([details, Turkish](docs/GUNCELLEME_IMZALAMA.md)).

Meetin is distributed without a code-signing certificate, so Windows SmartScreen may warn on first launch: **More info › Run anyway**.

## Privacy and data

- Keystrokes are never written to disk, logs or the network. What you type is kept only in memory, in a buffer of at most 64 characters.
- The network is used only to check GitHub for updates.
- Meetin stays out of password boxes.
- The log file (`%APPDATA%\Meetin\logs`) contains only numbers and fixed codes.
- Backups: once a day and on exit (at most once an hour) into `%APPDATA%\Meetin\backups`; the last 30 are kept. Restore them from **Settings › Backup**.

## Documents (Turkish)

- [User guide](docs/YARDIM.md)
- [Specification](docs/MEETIN-SARTNAME.md) · [Roadmap](docs/YOL_HARITASI.md) · [Release notes](CHANGELOG.md)

## Development

Tauri 2 + React 19 + TypeScript, core in Rust. Run from source with [Start.bat](Start.bat), or `npm install` then `npm run tauri dev`.
