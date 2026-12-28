# Tsukine 月音
An unofficial YouTube Music desktop client for Windows (Tauri 2 + WebView2).
Not affiliated with Google or YouTube.

- The real YouTube Music in a rounded frame, with your own sign-in
- Plugins: sakura theme, playback speed, auto-dismiss prompts, skip disliked songs, exponential volume, compressor, bass boost, no autoplay on launch, picture-in-picture
- Sleep timer (tray menu) and custom CSS
- Synced lyrics from LRCLIB (opening Lyrics sends it the song title and artist)
- Custom title bar, always on top
- Mini player
- Native menus, zoom, full screen, song notifications, performance mode
- Plugin page inside YouTube Music, SponsorBlock, skip silence, fades, album colours
- ListenBrainz scrobbling, Ctrl+Alt+Shift+Space / arrows shortcuts, start with Windows
- Five themes, album-art lyrics view and mini player
- Remembers window size and zoom, can resume the last song
- Checks GitHub for new releases on launch
- Audio visualiser and moon view, falling petals, cover art glow
- YouTube Music and Spotify, one playing at a time
- Optional ad blocking with [adblock-rust](https://github.com/brave/adblock-rust) (MPL-2.0), EasyList, EasyPrivacy and uBlock filters, plus your own rules in `filters/my-filters.txt`. Blocking ads is against the services' terms; Spotify suspends accounts for it
- Mini player with volume, editable keyboard shortcuts
- One-click updates, and a local listening history
- Tray controls; closing the window keeps the music playing
- Optional Discord Rich Presence (paste your application ID in Settings)
- Portable mode: an empty file named `portable` next to the exe

## Build
Needs Rust, Microsoft C++ Build Tools and Node.js LTS.

    npm install
    npm run tauri dev
    npm run tauri build    # exe in src-tauri/target/release

## Updates and releases
Installed copies show an **Update** button and update themselves. One-time setup: `npm run setup-updater`, add the printed secrets on GitHub, then release with `npm run release 0.8.0`.
Downloads: https://github.com/kaiteki-labs/tsukine/releases

## Licence
MIT

Plugins switch on and off without a restart. Animations pause while Tsukine is minimised or in the background.

## Disclaimer
Ad blocking is optional and off by default. It breaks the terms of service of YouTube and Spotify, and your account may be suspended or banned. The developer takes no responsibility for any ban, suspension or loss. You use it entirely at your own risk.
