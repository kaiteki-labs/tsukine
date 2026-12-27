<div align="center">

<img src="src/assets/logo.png" width="180" alt="Tsukine logo">

# Tsukine 月音

**YouTube Music and Spotify in one Windows desktop app.**

[Download](https://github.com/kaiteki-labs/tsukine/releases/latest) · [Features](#features) · [Privacy](#privacy) · [Build](#build-from-source)

</div>

Tsukine shows the real YouTube Music and Spotify web players inside its own window, with your own sign-in, and adds lyrics, a mini player, plugins and more. It is built with Tauri 2 and WebView2.

> Tsukine is unofficial. It is not affiliated with Google, YouTube or Spotify.

## Install

1. Open the [latest release](https://github.com/kaiteki-labs/tsukine/releases/latest).
2. Download the `-setup.exe` installer, or `tsukine.exe` to run it without installing.
3. Start Tsukine and sign in to YouTube Music or Spotify.

You need Windows with the [WebView2 runtime](https://developer.microsoft.com/microsoft-edge/webview2/), which most up-to-date PCs already have. The app is not code-signed, so Windows SmartScreen may warn you the first time.

## Features

**Player**
- Switch between YouTube Music and Spotify from the title bar. Only one plays at a time.
- Synced lyrics. On YouTube Music, click a line to jump to it.
- Mini player and always on top
- Closing the window keeps the music playing in the tray
- Sleep timer: 15, 30 or 60 minutes
- Listening history with your top artists, kept on your PC

**Look**
- Five themes: Sakura, Midnight, OLED black, Graphite and Light
- Audio visualiser, moon view, falling petals and cover art glow (YouTube Music)
- Custom CSS for YouTube Music (restart to apply)

**System**
- Remembers window size, position and zoom
- Song notifications, start with Windows, full screen
- Discord status (off by default, no setup needed)
- ListenBrainz scrobbling with your user token
- In-app updates, verified against the project's signing key

## Plugins

Plugins work on YouTube Music (ad blocking also covers Spotify). Turn them on in **Settings → Plugins** or the **Plugins** menu. They apply without a restart.

| Group | Plugins |
|---|---|
| Playback | Resume last song, no autoplay on launch, skip disliked songs, dismiss “Are you still there?”, playback speed, [SponsorBlock](https://sponsor.ajay.app/), skip silence |
| Audio | Exponential volume, compressor, bass, vocal and treble boost, fade between songs |
| Visuals | Audio visualiser, falling sakura petals, cover art glow |
| Appearance | Sakura theme, album colours, performance mode |
| Extras | Picture-in-picture (button in the top bar or `\`), song change notifications |

Optional ad blocking is covered [below](#ad-blocking).

## Keyboard shortcuts

| Keys | Action | Works |
|---|---|---|
| `Ctrl`+`Alt`+`Shift`+`Space` | Play / pause | Anywhere |
| `Ctrl`+`Alt`+`Shift`+`←` / `→` | Previous / next | Anywhere |
| `V` | Moon view (visualiser on) | In YouTube Music |
| `[` / `]` | Slower / faster (speed plugin on) | In YouTube Music |
| `\` | Picture-in-picture (plugin on) | In YouTube Music |

## Privacy

Your listening history and settings stay on your PC. Tsukine contacts these services besides YouTube Music and Spotify:

| Service | When | What is sent |
|---|---|---|
| GitHub | At launch and every few hours | A request for the latest version |
| [LRCLIB](https://lrclib.net/) | When you open Lyrics | Song title and artist |
| SponsorBlock | Plugin on | Video ID |
| ListenBrainz | Token saved | Title, artist, time and your token |
| Discord (the app on your PC) | Status on | Song details, cover link and song link |

## Portable mode

Create an empty file named `portable` next to `tsukine.exe`. Sign-ins, plugins, history and most settings are then saved in a `TsukineData` folder beside it.

Some data still stays in your Windows user profile, including the theme and the ListenBrainz token. A portable copy does not update itself: the **Update** button opens the download page.

## Ad blocking

Ad blocking is **off by default** and built into Tsukine, with a separate switch for each service. It applies without a restart.

### How it works

No extension or filter list is downloaded. The blocking is Tsukine's own code, in three layers:

1. **Network:** WebView2 intercepts requests to `doubleclick.net`, `googlesyndication.com`, `googleadservices.com` and YouTube’s ad and ad-tracking paths, and answers them with an empty response ([`adblock.rs`](src-tauri/src/adblock.rs)).
2. **Page:** a script stops the page's own ad and tracking requests and hides ad banners and promos. On YouTube Music it also removes ad entries from the player data before the player reads them ([`adblock.js`](src-tauri/src/adblock.js)).
3. **Fallback:** if an ad still plays, it is muted. On YouTube Music, Tsukine also jumps to its end and presses the skip button.

### Limits

- **Spotify ads are not skipped.** Spotify’s own ad service is deliberately left alone, because blocking it can leave the player paused for good. Audio ads are muted and play to the end.
- The lists of addresses and page elements are fixed in the code. If YouTube or Spotify change their sites, ads can get through until Tsukine is updated.

> [!WARNING]
> Blocking ads breaks the terms of service of YouTube and Spotify. Spotify can suspend or close your account, and YouTube can block playback or act against your account. The developer takes no responsibility for any ban, suspension or loss. You use it entirely at your own risk.

## Build from source

You need [Rust](https://rustup.rs/), Microsoft C++ Build Tools and [Node.js](https://nodejs.org/) LTS.

```sh
npm install
npm run tauri dev      # run in development
npm run tauri build    # output in src-tauri/target/release
```

### Project layout

| Path | Contents |
|---|---|
| `src/` | React and TypeScript interface: title bar, lyrics, mini player, settings |
| `src-tauri/src/` | Rust backend and the scripts injected into the players |
| `scripts/` | Updater setup and release tools |

## Licence

[MIT](LICENSE)
