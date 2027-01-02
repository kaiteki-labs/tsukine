# Changelog

What changed in each version. The section for a version becomes the text of its GitHub release.

## 1.2.0
- Tidier Settings page.
- Replace a song in a playlist without losing its place.
- Pick several of your YouTube or Deezer playlists to import at once.
- Optionally like songs on YouTube when you heart them.

## 1.1.0
- Tsukine now updates itself in one click.
- Release notes appear after each update.
- New plugins: stop autoplay, remember volume per song, album colours.
- Builds for Windows, macOS and Linux.
- YouTube Music style playlist pages.

## 0.18.0

### Added
- The Tsukine 2.0 design with a new logo, sidebar, player bar and monochrome theme. The legacy design is in Settings → Appearance.
- A button to add `.lua` scripts to the debug API, and more than one can run.
- Lyrics text size and centring, and a share card for the current song.
- A music diary with a listening streak, and a copyable error report.

## 0.17.0

### Added
- Debug API (alpha, Windows): a sandboxed Lua script that can block the players’ web requests. Off by default.

## 0.16.0

### Added
- Stop after a number of songs, and a list of artists never to play.
- High contrast theme, larger text, reduced motion, and a day and night theme.
- A privacy page listing each service and what it receives.
- A clear screen when you are offline.

## 0.15.0

### Added
- Deezer, next to YouTube Music and Spotify.
- External plugins, sandboxed, with a documented API.
- The Tsukine cursor inside the app. Turn it off in Settings → Appearance.
- A random theme button.

### Removed
- The desktop pet.

## 0.14.0

### Added
- A “What’s new” window after an update.
- A desktop pet, with your own image as its skin if you like.
- Safe mode: plugins are turned off after a crash at startup.
- Plugin presets: Clean, Cosy and Power.
- A plugin that remembers each song’s volume and speed.
- Lyrics timing offset per song.
- Top songs, and a button to copy your history.

## 0.13.0

### Added
- Linux support: AppImage and `.deb` downloads, and an Arch Linux package you can build.
- macOS support: one `.dmg` for Apple silicon and Intel.
- Theme editor with live preview, and theme codes to export and import.

### Changed
- “Start with Windows” is now called “Start at login”.
- The README covers installing and building on each system.

### Known limits on Linux and macOS
- The equalizer and other audio effects are not available.
- Spotify may not play on Linux.
