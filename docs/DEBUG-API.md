# Debug API (alpha)

Switch it on in **Settings → Debug**, edit `debug.lua` in the folder it opens, then restart Tsukine. It may change or be removed. Windows only.

| In the script | What it does |
| --- | --- |
| `function on_request(url, kind, host)` | Called for each request from a player. Return `false` to block it. |
| `log(text)` | Writes a line to `debug.log`. |

The script is Luau, sandboxed: no files, processes or network, 16 MB of memory and 50 ms per request. It can only block; it can't change or redirect requests. Requests made by a site's service worker aren't seen, so some get through. There is no page element hiding, and no filter lists ship with Tsukine.
