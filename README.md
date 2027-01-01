# Tsukine

A lightweight desktop music player for YouTube Music, built with Tauri and Rust.

## Download
Get the latest version from [Releases](https://github.com/kaiteki-labs/tsukine/releases/latest).

| System | File |
|---|---|
| Windows | `Tsukine_<version>_x64-setup.exe` |
| macOS (Apple silicon and Intel) | `Tsukine_<version>_universal.dmg` |
| Linux | `.AppImage` (updates itself) or `.deb` |

The installers are not code-signed, so Windows and macOS may warn you on first launch.

## Features
- Search songs and videos, with playlists and liked songs
- Playlist import from YouTube, Spotify and Deezer links, or a text list
- Synced lyrics, SponsorBlock, ListenBrainz, sleep timer and playback speed
- Themes, custom CSS and a top or side menu
- Mini player, tray menu, Discord status and song notifications
- One-click updates, with release notes after each one

## Shortcuts
| Keys | Action |
|---|---|
| Ctrl+Alt+Space | Play or pause |
| Ctrl+Alt+Left / Right | Previous or next song |
| Ctrl+Alt+M | Mini player |

## Privacy
Your library and history stay on your computer. YouTube receives searches and playback. LRCLIB, SponsorBlock, ListenBrainz, Spotify and Deezer are contacted only when you use those features, and GitHub when checking for updates.

## Build from source
Requires Node.js 22 and stable Rust. On Linux, also install `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev` and `patchelf`.

```sh
npx @tauri-apps/cli@2 build
```

## Release
Set the version in `src-tauri/tauri.conf.json`, add a matching section to `CHANGELOG.md`, then push a `v<version>` tag.

## License
[GPL-3.0](LICENSE). Tsukine is not affiliated with YouTube, Spotify or Deezer.
