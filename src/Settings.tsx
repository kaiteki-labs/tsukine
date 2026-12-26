import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import logo from "./assets/logo.png";
import { applyTheme, useNowPlaying } from "./shared";

const info: Record<string, [string, string]> = {
  adblock: ["Ad blocking", "uBlock Origin Lite. Against YouTube’s terms. Restart to apply"],
  "adblock-spotify": ["Ad blocking", "Spotify suspends accounts for this. Restart to apply"],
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
  const [restart, setRestart] = useState(false);
  const first = useRef<string>();
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(String(e));
  useEffect(() => {
    invoke<[string, string][]>("plugin_list").then(setList, fail);
    const read = () => invoke<string[]>("get_plugins").then(list => {
      // Ad blocking is loaded at startup, so a change to it needs a restart.
      const blocking = list.filter(x => x.startsWith("adblock")).sort().join();
      first.current ??= blocking;
      setRestart(blocking !== first.current);
      setOn(list);
    }, fail);
    read();
    const off = listen("plugins-changed", read);
    return () => { off.then(stop => stop()); };
  }, []);
  const toggle = (id: string) => invoke("toggle", { id }).catch(fail);
  const found = list.filter(([id, name]) => `${name} ${info[id]?.[1]}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <h1>Plugins</h1>
    <input type="search" placeholder="Search plugins" aria-label="Search plugins" value={query} onChange={e => setQuery(e.target.value)} />
    {error && <p role="alert">{error}</p>}
    {!found.length && query && <p>No plugin matches “{query}”.</p>}
    {["Ad blocking", "Playback", "Audio", "Visuals", "Appearance", "Extras"].map(group => {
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
    {restart && <div className="apply">Restart to apply ad blocking.<button className="primary" onClick={() => invoke("restart")}>Restart now</button></div>}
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

const themes = ["sakura", "midnight", "oled", "graphite", "light"];
function Appearance() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  return <>
    <h1>Appearance</h1>
    <div className="themes">{themes.map(t =>
      <button key={t} aria-pressed={theme === t} className={theme === t ? "active" : ""} onClick={() => { applyTheme(t); setTheme(t); }}>
        <i data-theme={t} />{t === "oled" ? "OLED black" : t[0].toUpperCase() + t.slice(1)}
      </button>)}
    </div>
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
  return <>
    <h1>History</h1>
    <p>Kept only on this PC. <button disabled={!items.length} onClick={() => invoke("clear_history").then(() => setItems([]), e => setError(String(e)))}>Clear history</button></p>
    {error && <p role="alert">{error}</p>}
    {!items.length && <p>Songs you play will show up here.</p>}
    {top.length > 0 && <><h2>Top artists</h2>
      {top.map(([artist, n]) => <div className="bar" key={artist}><i style={{ width: `${(n / top[0][1]) * 100}%` }} /><span>{artist}</span><b>{n}</b></div>)}
      <h2>Recently played</h2></>}
    {items.slice(0, 100).map(i => <button className="played" key={i.at + i.title} disabled={!i.url} title="Play again"
      onClick={() => invoke("play_again", { url: i.url }).catch(e => setError(String(e)))}>
      <span>{i.title}<small>{i.artist}</small></span><time>{new Date(i.at * 1000).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</time>
    </button>)}
  </>;
}

const About = () => {
  const [version, setVersion] = useState("");
  useEffect(() => { getVersion().then(setVersion); }, []);
  return <div className="about">
  <img src={logo} alt="" />
  <h1>Tsukine <span lang="ja">月音</span></h1>
  <p>Version {version}. An unofficial YouTube Music client, not affiliated with Google or YouTube.</p>
  <p>Ctrl+Alt+Shift with Space plays or pauses; with the arrow keys it changes song.</p>
  </div>;
};

const pages = { Plugins, Appearance, Connections: () => <><h1>Connections</h1><Discord /><Scrobbling /></>, History, About };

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
