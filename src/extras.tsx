import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { applyTheme } from "./shared";

const get = (key: string) => localStorage.getItem(key) ?? "";

/** Skips blocked artists and pauses after a set number of songs, on every service. */
export function useSongRules() {
  useEffect(() => {
    let last = "", skipped = "";
    const timer = setInterval(async () => {
      const track = await invoke<{ title: string; artist: string; playing: boolean } | null>("now_playing").catch(() => null);
      if (!track?.playing) return;
      const key = `${track.title}\n${track.artist}`, artist = track.artist.toLowerCase();
      const blocked = get("blocked").toLowerCase().split("\n").map(a => a.trim()).filter(Boolean);
      if ([artist, ...artist.split(/\s*[,&]\s*/)].some(a => blocked.includes(a))) {
        if (skipped !== key) { skipped = key; invoke("control", { action: "next" }).catch(() => {}); }
        return;
      }
      const left = Number(sessionStorage.getItem("stopAfter"));
      if (last && key !== last && left) {
        sessionStorage.setItem("stopAfter", String(left - 1));
        if (left === 1) invoke("control", { action: "play" }).catch(() => {});
      }
      last = key;
    }, 1000);
    return () => clearInterval(timer);
  }, []);
}

export function SongRules() {
  const [left, setLeft] = useState(sessionStorage.getItem("stopAfter") ?? "0");
  const [blocked, setBlocked] = useState(get("blocked"));
  return <>
    <h1>Playback</h1>
    <label className="row"><span>Stop after<small>Counts the song playing now</small></span>
      <select value={left} onChange={e => { setLeft(e.target.value); sessionStorage.setItem("stopAfter", e.target.value); }}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => <option key={n} value={n}>{n ? `${n} song${n > 1 ? "s" : ""}` : "Off"}</option>)}
      </select></label>
    <h2>Never play these artists</h2>
    <textarea rows={5} aria-label="Blocked artists" placeholder="One artist per line" value={blocked}
      onChange={e => { setBlocked(e.target.value); localStorage.setItem("blocked", e.target.value); }} />
  </>;
}

export function applyComfort() {
  const root = document.documentElement;
  root.classList.toggle("large", get("large") === "1");
  root.classList.toggle("still", get("still") === "1");
  if (get("daynight") !== "1") return;
  const hour = new Date().getHours(), want = hour >= 7 && hour < 19 ? "light" : "midnight";
  if (root.dataset.theme !== want) applyTheme(want);
}

export function useComfort() {
  useEffect(() => {
    applyComfort();
    const timer = setInterval(applyComfort, 60_000);
    return () => clearInterval(timer);
  }, []);
}

export function Comfort() {
  const [, redraw] = useState(0);
  const options = [
    ["daynight", "Day and night theme", "Light from 7:00 to 19:00, Midnight otherwise"],
    ["large", "Larger text", "On lyrics and settings"],
    ["still", "Reduce motion", "On Tsukine’s own screens"],
  ];
  return <>
    <h2>Comfort</h2>
    <div className="rows">{options.map(([key, label, hint]) => <label className="row" key={key}><span>{label}<small>{hint}</small></span>
      <input type="checkbox" checked={get(key) === "1"} onChange={e => { localStorage.setItem(key, e.target.checked ? "1" : ""); applyComfort(); redraw(n => n + 1); }} /></label>)}
    </div>
  </>;
}

// The same facts as the privacy table in the README.
const services = [
  ["YouTube Music, Spotify, Deezer", "When you open them", "What you do there, as in a browser"],
  ["GitHub", "At launch and every few hours", "A request for the latest version"],
  ["LRCLIB", "When you open Lyrics", "Song title and artist"],
  ["SponsorBlock", "Plugin on", "Video ID"],
  ["ListenBrainz", "Token saved", "Title, artist, time and your token"],
  ["Discord (app on this computer)", "Status on", "Song details, cover link and song link"],
];
export function Privacy() {
  return <>
    <h1>Privacy</h1>
    <div className="rows">{services.map(([name, when, what]) => <div className="row" key={name}><span>{name}<small>{when}: {what}</small></span></div>)}</div>
  </>;
}

/** Days in a row with music, and the last five weeks: the stronger the colour, the more songs. */
export function Diary({ times }: { times: number[] }) {
  const [on, setOn] = useState(get("streak") !== "0");
  const counts = new Map<string, number>();
  for (const at of times) { const day = new Date(at * 1000).toDateString(); counts.set(day, (counts.get(day) ?? 0) + 1); }
  const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toDateString(); };
  let streak = 0;
  // Today not having started yet doesn't break the streak.
  for (let n = counts.has(ago(0)) ? 0 : 1; counts.has(ago(n)); n++) streak++;
  const most = Math.max(1, ...counts.values());
  return <>
    <h2>Music diary</h2>
    <label className="row"><span>Listening streak<small>{on ? `${streak} day${streak === 1 ? "" : "s"}, from your last 500 songs` : "Off"}</small></span>
      <input type="checkbox" checked={on} onChange={e => { localStorage.setItem("streak", e.target.checked ? "1" : "0"); setOn(e.target.checked); }} /></label>
    <div className="diary">{Array.from({ length: 35 }, (_, i) => {
      const day = ago(34 - i), n = counts.get(day) ?? 0;
      return <i key={day} title={`${day}: ${n} songs`} style={n ? { background: "var(--accent)", opacity: .3 + .7 * n / most } : undefined} />;
    })}</div>
  </>;
}

export function ErrorReport() {
  const [status, setStatus] = useState("");
  const copy = async () => {
    const report = [`Tsukine ${await getVersion()}`, navigator.userAgent, `Plugins: ${(await invoke<string[]>("get_plugins")).join(", ") || "none"}`].join("\n");
    await navigator.clipboard.writeText(report);
    setStatus("Copied. No songs or account details are in it.");
  };
  return <p><button onClick={() => copy().catch(e => setStatus(String(e)))}>Copy error report</button> <span role="status">{status}</span></p>;
}
