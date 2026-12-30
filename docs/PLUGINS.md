# Writing a Tsukine plugin

A plugin is one `.js` file under 100 KB. Add it in **Settings → Plugins → External plugins**, then switch it on. Name it with a first line such as `// name: My plugin`.

## API

| Call | What it does |
| --- | --- |
| `tsukine.onTrack(fn)` | Calls `fn(track)` about once a second once a song is known. `track` has `title`, `artist`, `album`, `art`, `url`, `playing`, `position`, `duration` (seconds) and `volume`. |
| `tsukine.control(action)` | `"play"` (play or pause), `"next"` or `"prev"`. At most one per second across all plugins. |
| `tsukine.log(text)` | Shows a short line under the plugin in Settings. |

## The sandbox

Each plugin runs in its own Web Worker. It has no access to the page, to native commands, to the network or to storage. Variables last until the plugin or app restarts.

See [`examples/plugins/skip-artist.js`](../examples/plugins/skip-artist.js).
