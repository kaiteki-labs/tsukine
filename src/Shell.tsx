import { invoke } from "@tauri-apps/api/core";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import { logo } from "./brand";
import { Btn, useNowPlaying } from "./shared";

type Page = "music" | "lyrics" | "settings";
type Props = { page: Page; service: string; onPage: (page: Page) => void; onService: (id: string) => void; onGo: (action: string) => void };

export function Sidebar({ page, service, onPage, onService, onGo }: Props) {
  const item = (label: string, active: boolean, click: () => void) =>
    <button key={label} className={active ? "active" : ""} aria-current={active ? "page" : undefined} onClick={click}>{label}</button>;
  return <aside className="side">
    <div className="brand"><img src={logo} alt="" /><div><b>tsukine</b><small>music, in its own space</small></div></div>
    {item("Now playing", page === "music", () => onPage("music"))}
    {[["home", "Home"], ["explore", "Explore"], ["library", "Library"]].map(([id, label]) => item(label, false, () => onGo(id)))}
    {item("Lyrics", page === "lyrics", () => onPage("lyrics"))}
    <h2>Services</h2>
    {[["ytmusic", "YouTube Music"], ["spotify", "Spotify"], ["deezer", "Deezer"]].map(([id, label]) => item(label, service === id, () => onService(id)))}
    <div className="end">{item("Settings", page === "settings", () => onPage("settings"))}</div>
  </aside>;
}

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function PlayerBar() {
  const track = useNowPlaying(1000);
  const control = (action: string) => invoke("control", { action }).catch(() => {});
  return <footer className="playbar">
    <div className="song">{track?.art ? <img src={track.art} alt="" /> : <i />}
      <span><b>{track?.title ?? "Nothing playing"}</b><small>{track?.artist ?? "Pick a song to start"}</small></span></div>
    <div className="middle">
      <div>
        <Btn icon="prev" label="Previous" onClick={() => control("prev")} />
        <Btn className="play" icon={track?.playing ? "pause" : "play"} label={track?.playing ? "Pause" : "Play"} onClick={() => control("play")} />
        <Btn icon="next" label="Next" onClick={() => control("next")} />
      </div>
      <div className="time"><span>{time(track?.position ?? 0)}</span><progress aria-label="Song progress" max={track?.duration || 1} value={track?.position ?? 0} /><span>{time(track?.duration ?? 0)}</span></div>
    </div>
  </footer>;
}
