<div align="center">

<img src="src/assets/logo.png" width="180" alt="Tsukine logo">

# Tsukine 月音

**YouTube Music and Spotify in one desktop app for Windows, Linux and macOS.**

[![Latest release](https://img.shields.io/github/v/release/kaiteki-labs/tsukine)](https://github.com/kaiteki-labs/tsukine/releases/latest)
[![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue)](LICENSE)
![Platform: Windows, Linux, macOS](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-0078d4)

[Download](https://github.com/kaiteki-labs/tsukine/releases/latest) · [Features](#features) · [Plugins](#plugins) · [Privacy](#privacy-and-data) · [Build](#build-from-source) · [Discord](https://discord.gg/nghSYYTJYj)

</div>

---

## Contents

- [Overview](#overview)
- [Installation](#installation)
- [Platform support](#platform-support)
- [Getting started](#getting-started)
- [Features](#features)
- [Plugins](#plugins)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Privacy and data](#privacy-and-data)
- [Portable mode](#portable-mode)
- [Troubleshooting](#troubleshooting)
- [How it works](#how-it-works)
- [Build from source](#build-from-source)
- [Community](#community)
- [License](#license)

## Overview

Tsukine is a desktop client that shows the official YouTube Music and Spotify web players inside its own window. You sign in with your own account, and your library, playlists and recommendations stay as they are. Around the players, Tsukine adds synced lyrics, an equalizer, a mini player, themes, plugins, system-wide shortcuts and integrations with Discord and ListenBrainz.

It is built with [Tauri 2](https://tauri.app/), React and Rust, and uses the web view of your system: WebView2 on Windows, WebKitGTK on Linux and WKWebView on macOS.

> Tsukine is an unofficial project. It is not affiliated with, or endorsed by, Google, YouTube or Spotify.

## Installation

Downloads are on the [latest release](https://github.com/kaiteki-labs/tsukine/releases/latest) page.

### Windows

You need the [WebView2 runtime](https://developer.microsoft.com/microsoft-edge/webview2/), which most up-to-date PCs already have.

| File | Use it to |
|---|---|
| `…-setup.exe` | Install Tsukine (recommended) |
| `tsukine.exe` | Run it without installing |

Tsukine is not code-signed, so Windows SmartScreen may show a warning the first time.

### Debian

For Debian 12 or newer. Download the `.deb` file, then run this in the folder that holds it:

```sh
sudo apt install ./Tsukine_*.deb
```

### Arch Linux

Build and install the package from the source code:

```sh
sudo pacman -S --needed base-devel git
git clone https://github.com/kaiteki-labs/tsukine.git
cd tsukine/packaging/arch
makepkg -si
```

### Other Linux distributions

Download the `.AppImage` file, make it executable and run it:

```sh
chmod +x Tsukine_*.AppImage
./Tsukine_*.AppImage
```

### macOS

Open the `.dmg` file and drag Tsukine to Applications. The same file works on Apple silicon and Intel Macs.

Tsukine is not notarised by Apple, so macOS blocks it the first time. Try to open it, then go to **System Settings → Privacy & Security** and choose **Open Anyway**.

### Updating

Tsukine checks for a new version at launch and every few hours. When one is available, an **Update** button appears in the title bar.

| Installed with | What the button does |
|---|---|
| Windows installer, AppImage or macOS app | Downloads the update, verifies its signature, installs it and restarts Tsukine |
| `.deb`, Arch package or Windows portable copy | Opens the download page |

To update the Arch package, run this inside your clone:

```sh
git pull
cd packaging/arch
makepkg -sif
```

## Platform support

Linux and macOS support is new and less tested than Windows. These are the known differences:

| Feature | Linux | macOS |
|---|---|---|
| Equalizer, bass, vocal and treble boost, compressor, fades and skip silence | Not available | Not available |
| Audio visualiser | Bars do not move with the music | Bars do not move with the music |
| Spotify playback | May not work, as WebKitGTK has no Widevine | Not tested yet |
| Global shortcuts | May not work under Wayland | `Alt` is the `Option` key |
| Portable mode | Not available | Not available |

## Getting started

1. Choose **YT Music** or **Spotify** in the title bar.
2. Sign in on the page, as you would in a browser.
3. Play something.

The title bar gives you everything else:

| Control | What it does |
|---|---|
| Back, Forward, Reload | Navigate the current player (hidden when the window is narrow) |
| **Playback** menu | Play, skip, shuffle, repeat, like (YouTube Music) and sleep timer |
| **View** menu | Lyrics, mini player, moon view, full screen, always on top and zoom |
| **Go** menu | Switch service and jump to Home, Explore or Library |
| **Plugins** menu | Turn plugins on and off |
| **Options** menu | Settings, start at login, restart and quit |
| Music, Lyrics, Settings | Switch between Tsukine's three screens (`Esc` returns to Music) |

Closing the window does not quit Tsukine: the music keeps playing in the system tray (the menu bar on macOS). Use the tray icon to control playback, or choose **Quit**. On macOS, clicking the Dock icon brings the window back.

## Features

### Two services, one window
YouTube Music and Spotify each keep their own session. Starting playback on one pauses the other.

### Lyrics
The Lyrics screen shows the cover art, playback controls and lyrics from [LRCLIB](https://lrclib.net/). Synced lyrics follow the song; if only plain text exists, it is shown instead. On YouTube Music, click a synced line to jump to that point. For Japanese songs, a **Rōmaji** button shows the lyrics in Latin letters. They are converted on your computer, and kanji readings are a best guess.

### Equalizer
Ten bands with presets, in **Settings → Equalizer**. It works on YouTube Music on Windows. Spotify’s protected audio can’t be processed.

### Mini player
A small window that stays on top, with the cover, track name, progress, playback controls and a volume slider. Leaving it brings the window back to its previous size and position.

### Listening history
**Settings → History** lists what you played, your top five artists, and lets you play a song again. The history keeps about the last 500 songs, stays on your computer and can be cleared at any time.

### Themes and custom CSS
Choose Sakura, Midnight, OLED black, Graphite or Light in **Settings → Appearance**, or make your own in the theme editor and share it as a theme code. You can also add your own CSS for the YouTube Music page; restart Tsukine to apply it.

### Moon view and visuals
With the audio visualiser on, press `V` in YouTube Music for moon view: the cover art surrounded by bars that move with the music. Falling petals and cover art glow are separate plugins.

### Discord status
Turn it on in **Settings → Connections** to show the current song on your Discord profile. No setup is needed, and you can choose whether to show a listen button or keep the status while paused. The Discord desktop app must be running.

### ListenBrainz scrobbling
Paste your user token in **Settings → Connections**. A song longer than 30 seconds is submitted after half of it, or 4 minutes, has played.

### Sleep timer
Pause playback after 15, 30 or 60 minutes from the **Playback** menu.

## Plugins

Turn plugins on in **Settings → Plugins** or from the **Plugins** menu. Changes apply immediately. Unless noted, they work on YouTube Music. Some audio plugins work on Windows only: see [Platform support](#platform-support).

| Plugin | What it does |
|---|---|
| **Playback** | |
| Resume last song | Reopens your last song and playlist where you left off |
| Don't start playing on launch | Stays paused until you press play |
| Skip disliked songs | Moves past songs you gave a thumbs down |
| Dismiss “Are you still there?” | Closes the prompt so music continues |
| Playback speed | Slower or faster with `[` and `]` |
| SponsorBlock | Skips non-music parts using [SponsorBlock](https://sponsor.ajay.app/) data |
| Skip silence | Jumps over quiet gaps |
| **Audio** | |
| Exponential volume | Finer control at low volume |
| Audio compressor | Evens out loud and quiet songs |
| Bass, vocal and treble boost | Raises the low, middle or high range |
| Fade between songs | Fades each song in and out |
| **Visuals** | |
| Audio visualiser | Bars that move with the music, and moon view |
| Falling sakura petals | Petals drift over the page |
| Cover art glow | Soft light from the current cover |
| **Appearance** | |
| Sakura theme | Plum and pink colours for YouTube Music |
| Album colours | Background follows the cover art |
| Performance mode | Turns off animations and blur |
| **Extras** | |
| Picture-in-picture | Floating video window, from the top bar button or `\` |
| Notify on song change | System notification when Tsukine is in the background (both services) |

## Keyboard shortcuts

Change or clear the play, next and previous shortcuts in **Settings → Shortcuts**. Click a box and press the new keys. The defaults are listed below. On macOS, `Alt` is the `Option` key.

| Keys | Action | Where |
|---|---|---|
| `Ctrl`+`Alt`+`Shift`+`Space` | Play / pause | Anywhere |
| `Ctrl`+`Alt`+`Shift`+`→` | Next song | Anywhere |
| `Ctrl`+`Alt`+`Shift`+`←` | Previous song | Anywhere |
| `V` | Moon view (visualiser on) | YouTube Music |
| `[` / `]` | Slower / faster (speed plugin on) | YouTube Music |
| `\` | Picture-in-picture (plugin on) | YouTube Music |
| `Esc` | Back to the Music screen | Lyrics and Settings |

## Privacy and data

Tsukine keeps its settings and listening history on your computer. Besides YouTube Music and Spotify, it contacts these services:

| Service | When | What is sent |
|---|---|---|
| GitHub | At launch and every few hours | A request for the latest version |
| LRCLIB | When you open Lyrics | Song title and artist |
| SponsorBlock | Plugin on | Video ID |
| ListenBrainz | Token saved | Title, artist, time and your token |
| Discord (the app on your computer) | Status on | Song details, cover link and song link |

The YouTube Music and Spotify pages have no access to Tsukine's internal commands.

### Where data is stored

| System | Folder |
|---|---|
| Windows | `%LOCALAPPDATA%\app.tsukine.music` |
| Linux | `~/.local/share/app.tsukine.music` |
| macOS | `~/Library/Application Support/app.tsukine.music` |

Inside it:

| Folder | Contents |
|---|---|
| `config` | Plugins, equalizer, shortcuts, Discord settings, custom CSS, zoom level and history |
| `profiles` | Your YouTube Music and Spotify sign-ins (on macOS, the system keeps these elsewhere) |

## Portable mode

Portable mode is for Windows.

Create an empty file named `portable` next to `tsukine.exe`. Sign-ins and the `config` files are then saved in a `TsukineData` folder beside it.

Some data still stays in your Windows user profile, including the chosen theme and the ListenBrainz token. A portable copy does not update itself: the **Update** button opens the download page.

## Troubleshooting

| Problem | What to try |
|---|---|
| The window closed but music still plays | Tsukine is in the tray. Right-click its icon and choose **Quit**. |
| Global shortcuts do nothing | Another app may already use the same keys. Pick others in **Settings → Shortcuts**. |
| Discord status does not appear | Start the Discord desktop app and check the status in **Settings → Connections**. |
| No lyrics for a song | LRCLIB has no match for that title and artist. |
| Custom CSS has no effect | Save it, then restart Tsukine. |
| The window stays blank on Linux | Seen with some NVIDIA drivers. Start Tsukine with `WEBKIT_DISABLE_DMABUF_RENDERER=1 tsukine`. |
| Songs do not play on Linux | Check that the GStreamer good, bad and libav plugins are installed. |
| The AppImage does not start | Make it executable, and install FUSE 2 (`libfuse2` on Debian, `fuse2` on Arch). |
| macOS will not open Tsukine | Allow it under **System Settings → Privacy & Security**. |

Still stuck? [Open an issue](https://github.com/kaiteki-labs/tsukine/issues).

## How it works

Tsukine's title bar, lyrics, settings and mini player are a React interface. Each music service runs in its own separate web view below the title bar. A Rust backend manages the window, tray, menus, updates and integrations. Small scripts added to each player provide the plugins and report the current song.

| Path | Contents |
|---|---|
| `src/` | React and TypeScript interface |
| `src-tauri/src/` | Rust backend and the scripts added to the players |
| `packaging/` | Arch Linux package |
| `scripts/` | Updater setup and release tools |

## Build from source

You need [Rust](https://rustup.rs/) 1.92 or newer, [Node.js](https://nodejs.org/) LTS and the tools for your system.

**Windows:** install the Microsoft C++ Build Tools.

**Debian:** get Rust from rustup, as Debian’s own package is too old.

```sh
sudo apt install build-essential git patchelf libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-libav
```

**Arch Linux:**

```sh
sudo pacman -S --needed base-devel git rustup nodejs npm patchelf webkit2gtk-4.1 gtk3 libayatana-appindicator librsvg xdotool openssl gst-plugins-good gst-plugins-bad gst-libav
rustup default stable
```

**macOS:** install the command line tools with `xcode-select --install`.

Then, on any system:

```sh
git clone https://github.com/kaiteki-labs/tsukine.git
cd tsukine
npm install
npm run tauri dev      # run in development
npm run tauri build    # output in src-tauri/target/release
```

On Arch Linux, use `npm run tauri build -- --no-bundle` to build only the program.

Run the Rust tests with:

```sh
cargo test --manifest-path src-tauri/Cargo.toml
```

## Community

[Join the Kaiteki Labs Discord server](https://discord.gg/nghSYYTJYj).

[![Kaiteki Labs Discord server](https://discord.com/api/guilds/1586863206377459744/widget.png?style=banner2)](https://discord.gg/nghSYYTJYj)

## Plugin API

Write your own plugin with [docs/PLUGINS.md](docs/PLUGINS.md).

## Credits

[Pear Desktop](https://github.com/pear-devs/pear-desktop) was an inspiration for Tsukine.

## License

Copyright © 2026 ghostyx1337

Tsukine's source code is free software under the [GNU General Public License, version 3](LICENSE) (GPL-3.0-only). You may use, study, change and share it. If you distribute it, modified or not, you must do so under the same license and make the source code available. It comes with no warranty.

Versions up to and including 0.10.0 were released under the MIT License, and those copies remain available under it.

### Name and logo

**The GPL license above does not apply to the Tsukine name or artwork.** The names “Tsukine” and “月音”, the logos and the app icons are reserved, to the extent the law allows. As permitted by section 7(e) of the GPL, no trademark rights are granted.

Without written permission, you may not:

- use the name, logos or icons for a fork, a modified build or another product
- use them in a way that suggests your project is official or endorsed by Tsukine

You may:

- share unmodified copies of the official releases
- say that your project is “based on Tsukine”

If you distribute a modified version, give it a different name and replace the artwork, including the files in `src/assets/`, `src-tauri/icons/` and `tsukine-icon.png`.
