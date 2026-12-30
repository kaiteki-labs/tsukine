import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { legacyDesign, logo, setLegacyDesign } from "./brand";
import { Comfort, Diary, ErrorReport, Privacy, SongRules } from "./extras";
import { Debug } from "./Debug";
import { ExternalPlugins } from "./external";
import { applyTheme, COLORS, Palette, readPalette, useNowPlaying } from "./shared";

const presets: Record<string, string[]> = {
  Clean: [],
  Cosy: ["petals", "glow", "colors", "theme"],
  Power: ["resume", "stillthere", "disliked", "speed", "remember", "volume"],
};
const info: Record<string, [string, string]> = {
  remember: ["Playback", "Keeps each song’s volume, and its speed with Playback speed on"],
  visualizer: ["Visuals", "Bars that move with the music; press V for moon view"], petals: ["Visuals", "Petals drift over the page"], glow: ["Visuals", "Soft light from the current cover"],
  resume: ["Playback", "Reopens your last song and playlist where you left off"],
  stillthere: ["Playback", "Closes the prompt so music carries on"], disliked: ["Playback", "Moves past songs you thumbed down"],
  speed: ["Playback", "Slower or faster with [ and ]"], noautoplay: ["Playback", "Stays paused until you press play"],
  sponsor: ["Playback", "Sends the video ID to SponsorBlock"], silence: ["Playback", "Jumps over quiet gaps"],
  volume: ["Audio", "Finer control at low volume"], compressor: ["Audio", "Evens out loud and quiet songs"],
  bass: ["Audio", "More low end"], vocal: ["Audio", "Brings voices forward"], treble: ["Audio", "Brighter highs"], fade: ["Audio", "Fades each song in and out"],
  theme: ["Appearance", "Plum and pink YouTube Music"], colors: ["Appearance", "Background follows the cover art"], lowfx: ["Appearance", "Turns off animations and blur"],
  pip: ["Extras", "Floating video window"], notify: ["Extras", "Shows each new song when you’re away"],
};

function Plugins() {
  const [list, setList] = useState<[string, string][]>([]);
  const [on, setOn] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(String(e));
  useEffect(() => {
    invoke<[string, string][]>("plugin_list").then(setList, fail);
    const read = () => invoke<string[]>("get_plugins").then(setOn, fail);
    read();
    const off = listen("plugins-changed", read);
    return () => { off.then(stop => stop()); };
  }, []);
  const toggle = (id: string) => invoke("toggle", { id }).catch(fail);
  const use = async (wanted: string[]) => {
    for (const [id] of list) if (on.includes(id) !== wanted.includes(id)) await toggle(id);
  };
  const [safe, setSafe] = useState<string[]>([]);
  useEffect(() => { invoke<string[]>("safe_mode").then(setSafe, fail); }, []);
  const leave = async (restore: boolean) => {
    if (restore) await use(safe);
    await invoke("end_safe_mode");
    setSafe([]);
  };
  const found = list.filter(([id, name]) => `${name} ${info[id]?.[1]}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <h1>Plugins</h1>
    {safe.length > 0 && <p role="alert">Tsukine closed unexpectedly while starting, so your plugins were turned off.{" "}
      <button disabled={!list.length} onClick={() => leave(true)}>Turn them back on</button> <button onClick={() => leave(false)}>Keep them off</button></p>}
    <div className="presets">{Object.entries(presets).map(([name, ids]) =>
      <button key={name} title={name === "Clean" ? "Turns every plugin off (the default)" : "Replaces your current plugins"} onClick={() => use(ids)}>{name}</button>)}
    </div>
    <input type="search" placeholder="Search plugins" aria-label="Search plugins" value={query} onChange={e => setQuery(e.target.value)} />
    {error && <p role="alert">{error}</p>}
    {!found.length && query && <p>No plugin matches “{query}”.</p>}
    {["Playback", "Audio", "Visuals", "Appearance", "Extras"].map(group => {
      const items = found.filter(([id]) => (info[id]?.[0] ?? "Extras") === group);
      return items.length > 0 && <section key={group}>
        <h2>{group}</h2>
        <div className="rows">{items.map(([id, name]) =>
          <label className="row" key={id}>
            <span>{name}<small>{info[id]?.[1]}</small></span>
            <input type="checkbox" checked={on.includes(id)} onChange={() => toggle(id)} />
          </label>)}
        </div>
      </section>;
    })}
    <ExternalPlugins />
  </>;
}

function Discord() {
  const [s, setS] = useState({ enabled: false, client_id: "", button: true, show_paused: false });
  const [status, setStatus] = useState("Off");
  const track = useNowPlaying(2000);
  useEffect(() => {
    invoke<typeof s>("get_discord").then(setS);
    const timer = setInterval(() => invoke<string>("discord_status").then(setStatus), 1000);
    return () => clearInterval(timer);
  }, []);
  const change = (patch: Partial<typeof s>) => {
    const next = { ...s, ...patch };
    setS(next);
    invoke("set_discord", { settings: next }).catch(e => setStatus(String(e)));
  };
  const box = (key: "enabled" | "button" | "show_paused", name: string) =>
    <label className="row"><span>{name}</span><input type="checkbox" checked={s[key]} onChange={e => change({ [key]: e.target.checked })} /></label>;
  return <section className="card">
    <header><h2>Discord status</h2><span className={status.startsWith("Connected") ? "pill ok" : "pill"}>{status}</span></header>
    <div className="split">
      <div>
        {box("enabled", "Show what I’m listening to")}
        {box("button", "Add a listen button")}
        {box("show_paused", "Keep the status while paused")}
        <details>
          <summary>Use your own application ID</summary>
          <input aria-label="Discord application ID" placeholder="Built in" value={s.client_id} onChange={e => change({ client_id: e.target.value.trim() })} />
        </details>
      </div>
      <figure className={s.enabled ? "preview" : "preview off"}>
        <figcaption>Preview: listening to Tsukine</figcaption>
        <div>
          {track?.art ? <img src={track.art} alt="" /> : <img src={logo} alt="" />}
          <span><b>{track?.title ?? "Song title"}</b><small>{track?.artist ?? "Artist"}</small></span>
        </div>
        {s.button && <em>Listen on YouTube Music</em>}
      </figure>
    </div>
  </section>;
}

function CustomCss() {
  const [css, setCss] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => { invoke<string>("get_css").then(setCss, e => setStatus(String(e))); }, []);
  const save = () => invoke("set_css", { css }).then(() => setStatus("Saved. Restart to apply."), e => setStatus(String(e)));
  return <>
    <h2>Custom CSS</h2>
    <p>Only paste CSS or theme codes from people you trust: CSS can change the page you sign in to and load things from other sites.</p>
    <textarea rows={8} spellCheck={false} aria-label="Custom CSS" value={css} onChange={e => setCss(e.target.value)} />
    <p><button onClick={save}>Save</button> <span role="status">{status}</span></p>
  </>;
}

function Scrobbling() {
  const [token, setToken] = useState(() => localStorage.getItem("listenbrainz") ?? "");
  return <section className="card">
    <header><h2>ListenBrainz scrobbling</h2><span className={token ? "pill ok" : "pill"}>{token ? "Token saved" : "Off"}</span></header>
    <label className="field">User token, from your ListenBrainz settings page
      <input type="password" value={token} onChange={e => { setToken(e.target.value.trim()); localStorage.setItem("listenbrainz", e.target.value.trim()); }} />
    </label>
  </section>;
}

const themes = ["sakura", "midnight", "oled", "graphite", "light", "contrast", "mono", "silver", "violet"];
const colorNames: Palette = { bg: "Background", surface: "Panels", raised: "Buttons and cards", line: "Borders", text: "Text", muted: "Secondary text", accent: "Accent" };
const shownColors = () => {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(COLORS.map(c => [c, style.getPropertyValue(`--${c}`).trim()])) as Palette;
};

function ThemeEditor({ theme, onCustom }: { theme?: string; onCustom: () => void }) {
  const [palette, setPalette] = useState(shownColors);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => setPalette(shownColors()), [theme]);
  const save = (next: Palette) => {
    localStorage.setItem("customTheme", JSON.stringify(next));
    applyTheme("custom");
    setPalette(next);
    onCustom();
  };
  const surprise = () => {
    const hue = Math.random() * 360;
    const color = (s: number, l: number, turn = 0) => {
      const h = (hue + turn) % 360, a = s * Math.min(l, 100 - l) / 10000;
      const part = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
      return `#${part(0)}${part(8)}${part(4)}`;
    };
    save({ bg: color(30, 8), surface: color(28, 12), raised: color(26, 17), line: color(22, 26), text: color(30, 93), muted: color(15, 66), accent: color(80, 70, 40) });
  };
  const share = () => {
    const text = JSON.stringify(palette);
    setCode(text);
    navigator.clipboard.writeText(text).then(() => setStatus("Copied."), () => setStatus("Copy the code above."));
  };
  const load = () => {
    const next = readPalette(code);
    if (next) save(next);
    setStatus(next ? "Theme imported." : "That isn’t a Tsukine theme code.");
  };
  return <>
    <h2>Theme editor</h2>
    <p>Change a colour to make your own theme from the selected one. It replaces your previous custom theme.</p>
    <div className="rows">{COLORS.map(c =>
      <label className="row" key={c}><span>{colorNames[c]}</span><input type="color" value={palette[c]} onChange={e => save({ ...palette, [c]: e.target.value })} /></label>)}
    </div>
    <textarea rows={3} spellCheck={false} aria-label="Theme code" placeholder="Paste a theme code here, then press Import" value={code} onChange={e => setCode(e.target.value)} />
    <p><button onClick={share}>Export</button> <button onClick={load}>Import</button> <button onClick={surprise}>Random theme</button> <span role="status">{status}</span></p>
  </>;
}

function Cursor() {
  const [on, setOn] = useState(true);
  useEffect(() => { invoke<boolean>("get_cursor").then(setOn, () => {}); }, []);
  const toggle = (next: boolean) => invoke("set_cursor", { on: next }).then(() => { setOn(next); (window as any).tskCursor(next); });
  return <>
    <h2>Cursor</h2>
    <label className="row"><span>Tsukine cursor<small>Only inside Tsukine. Your system cursor is never changed.</small></span>
      <input type="checkbox" checked={on} onChange={e => toggle(e.target.checked)} /></label>
  </>;
}

function Appearance() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const own = readPalette(localStorage.getItem("customTheme"));
  const ownStyle = own && Object.fromEntries(COLORS.map(c => [`--${c}`, own[c]])) as React.CSSProperties;
  return <>
    <h1>Appearance</h1>
    <div className="themes">{[...themes, ...(own ? ["custom"] : [])].map(t =>
      <button key={t} aria-pressed={theme === t} className={theme === t ? "active" : ""} onClick={() => { applyTheme(t); setTheme(t); }}>
        <i data-theme={t} style={t === "custom" ? ownStyle ?? undefined : undefined} />{t === "oled" ? "OLED black" : t[0].toUpperCase() + t.slice(1)}
      </button>)}
    </div>
    <ThemeEditor theme={theme} onCustom={() => setTheme("custom")} />
    <Cursor />
    <h2>Design</h2>
    <label className="row"><span>Legacy design<small>The earlier layout, logo and theme</small></span>
      <input type="checkbox" checked={legacyDesign} onChange={e => setLegacyDesign(e.target.checked)} /></label>
    {!legacyDesign && <label className="row"><span>Legacy logo<small>Keep the new layout with the earlier logo</small></span>
      <input type="checkbox" checked={localStorage.getItem("legacyLogo") === "1"} onChange={e => { localStorage.setItem("legacyLogo", e.target.checked ? "1" : "0"); location.reload(); }} /></label>}
    <Comfort />
    <CustomCss />
  </>;
}

type Played = { at: number; title: string; artist: string; url: string };
function History() {
  const [items, setItems] = useState<Played[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { invoke<Played[]>("history").then(setItems, e => setError(String(e))); }, []);
  const counts = items.reduce((n, i) => n.set(i.artist, (n.get(i.artist) ?? 0) + 1), new Map<string, number>());
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const songs = [...items.reduce((n, i) => n.set(`${i.title} – ${i.artist}`, (n.get(`${i.title} – ${i.artist}`) ?? 0) + 1), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1]).slice(0, 5);
  const copy = () => navigator.clipboard.writeText(JSON.stringify(items, null, 2)).then(() => setError("History copied."), e => setError(String(e)));
  return <>
    <h1>History</h1>
    <p>Kept only on this PC. <button disabled={!items.length} onClick={() => invoke("clear_history").then(() => setItems([]), e => setError(String(e)))}>Clear history</button> <button disabled={!items.length} onClick={copy}>Copy as JSON</button></p>
    {error && <p role="alert">{error}</p>}
    {!items.length && <p>Songs you play will show up here.</p>}
    {top.length > 0 && <><h2>Top artists</h2>
      {top.map(([artist, n]) => <div className="bar" key={artist}><i style={{ width: `${(n / top[0][1]) * 100}%` }} /><span>{artist}</span><b>{n}</b></div>)}
      <h2>Top songs</h2>
      {songs.map(([name, n]) => <div className="bar" key={name}><i style={{ width: `${(n / songs[0][1]) * 100}%` }} /><span>{name}</span><b>{n}</b></div>)}
      <Diary times={items.map(i => i.at)} />
      <h2>Recently played</h2></>}
    {items.slice(0, 100).map(i => <button className="played" key={i.at + i.title} disabled={!i.url} title="Play again"
      onClick={() => invoke("play_again", { url: i.url }).catch(e => setError(String(e)))}>
      <span>{i.title}<small>{i.artist}</small></span><time>{new Date(i.at * 1000).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</time>
    </button>)}
  </>;
}

const actions = [["play", "Play / pause"], ["next", "Next song"], ["prev", "Previous song"]] as const;
function Shortcuts() {
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  useEffect(() => { invoke<Record<string, string>>("get_shortcuts").then(setKeys, e => setError(String(e))); }, []);
  const save = (next: Record<string, string>) =>
    invoke("set_shortcuts", { shortcuts: next }).then(() => { setKeys(next); setError(""); }, e => setError(String(e)));
  const record = (name: string, e: React.KeyboardEvent) => {
    if (e.key === "Tab") return;
    e.preventDefault();
    e.stopPropagation();
    if (["Control", "Shift", "Alt", "AltGraph", "Meta", "Escape"].includes(e.key)) return;
    // keyCode follows the keyboard layout (AZERTY included) for letters and digits.
    const key = e.keyCode >= 48 && e.keyCode <= 90 ? String.fromCharCode(e.keyCode) : e.code;
    const held = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean);
    if (!held.length && !/^(F\d+$|Media)/.test(key)) return setError("Hold Ctrl, Alt, Shift or the Windows, Command or Super key too.");
    save({ ...keys, [name]: [...held, key].join("+") });
  };
  return <>
    <h1>Shortcuts</h1>
    <p>They work even when Tsukine is in the background. Click a box, then press the keys you want.</p>
    {actions.map(([name, label]) => <div className="row shortcut" key={name}>
      <span>{label}</span>
      <input readOnly aria-label={`${label} shortcut`} value={keys[name] || "None"} onKeyDown={e => record(name, e)} />
      <button onClick={() => save({ ...keys, [name]: "" })}>Clear</button>
    </div>)}
    {error && <p role="alert">{error}</p>}
  </>;
}

const BANDS = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
const PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "Bass boost": [6, 5, 4, 2, 0, 0, 0, 0, 0, 0], Vocal: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1],
  "Treble boost": [0, 0, 0, 0, 0, 1, 2, 4, 5, 6], Rock: [4, 3, 2, 0, -1, 0, 2, 3, 4, 4], Electronic: [5, 4, 1, 0, -2, 1, 0, 2, 4, 5],
  Acoustic: [3, 3, 2, 1, 1, 1, 2, 2, 2, 1],
};
function Equalizer() {
  const [eq, setEq] = useState<{ enabled: boolean; gains: number[] }>({ enabled: false, gains: PRESETS.Flat });
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(String(e));
  useEffect(() => { invoke<typeof eq>("get_equalizer").then(setEq, fail); }, []);
  const save = (next: typeof eq) => { setEq(next); invoke("set_equalizer", { equalizer: next }).catch(fail); };
  const preset = Object.keys(PRESETS).find(name => PRESETS[name].join() === eq.gains.join());
  return <>
    <h1>Equalizer</h1>
    <p>Works on YouTube Music on Windows. Audio effects are off on Linux and macOS, and Spotify’s protected audio can’t be processed.</p>
    <label className="row"><span>Use the equalizer</span><input type="checkbox" checked={eq.enabled} onChange={e => save({ ...eq, enabled: e.target.checked })} /></label>
    <div className="presets">{Object.keys(PRESETS).map(name =>
      <button key={name} className={preset === name ? "active" : ""} aria-pressed={preset === name} onClick={() => save({ enabled: true, gains: PRESETS[name] })}>{name}</button>)}
    </div>
    <div className="eq-bands">{BANDS.map((band, i) => <label key={band}>
      <output>{eq.gains[i] > 0 ? "+" : ""}{eq.gains[i]}</output>
      <div className="track"><input type="range" min="-12" max="12" step="1" aria-label={`${band} hertz`} value={eq.gains[i]}
        onChange={e => save({ enabled: true, gains: eq.gains.map((g, j) => j === i ? Number(e.target.value) : g) })} /></div>
      <span>{band}</span>
    </label>)}</div>
    {error && <p role="alert">{error}</p>}
  </>;
}

const About = () => {
  const [version, setVersion] = useState("");
  useEffect(() => { getVersion().then(setVersion); }, []);
  return <div className="about">
  <img src={logo} alt="" />
  <h1>Tsukine <span lang="ja">月音</span></h1>
  <p>Version {version}. An unofficial YouTube Music client, not affiliated with Google or YouTube.</p>
  <p>Change the keyboard shortcuts under Shortcuts.</p>
  <ErrorReport />
  </div>;
};

const pages = { Plugins, Appearance, Equalizer, Playback: SongRules, Connections: () => <><h1>Connections</h1><Discord /><Scrobbling /></>, Shortcuts, History, Privacy, Debug, About };

export default function Settings() {
  const [page, setPage] = useState<keyof typeof pages>("Plugins");
  const Page = pages[page];
  return <div className="settings">
    <nav className="rail">{(Object.keys(pages) as (keyof typeof pages)[]).map(name =>
      <button key={name} className={name === page ? "active" : ""} onClick={() => setPage(name)}>{name}</button>)}
    </nav>
    <div className="pane"><div key={page}><Page /></div></div>
  </div>;
}
