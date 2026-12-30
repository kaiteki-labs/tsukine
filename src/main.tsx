import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { icon, legacyDesign, logo } from "./brand";
import { PlayerBar, Sidebar } from "./Shell";
import Lyrics from "./Lyrics";
import Mini from "./Mini";
import "../src-tauri/src/cursor.js";
import Settings from "./Settings";
import { useExternalPlugins } from "./external";
import { useComfort, useSongRules } from "./extras";
import { usePrompt } from "./Prompts";
import { applyTheme, Btn, useNowPlaying, useUpdate } from "./shared";
import "./style.css";

// The child webviews draw above this page, so none is opened until the splash is done.
function Splash({ onDone }: { onDone: () => void }) {
  return (
    <div className="splash" onClick={onDone}>
      <div>
        <img className="gray" src={logo} alt="" />
        <img className="color" src={logo} alt="Loading Tsukine" onAnimationEnd={onDone} />
      </div>
    </div>
  );
}

// Sends a listen to ListenBrainz once half the song (or 4 minutes) has played.
function useScrobbler() {
  useEffect(() => {
    let key = "", started = 0, sent = false;
    const timer = setInterval(async () => {
      const token = localStorage.getItem("listenbrainz");
      if (!token) return;
      const t = await invoke<{ title: string; artist: string; playing: boolean; position: number; duration: number } | null>("now_playing");
      if (!t?.playing) return;
      if (t.title + t.artist !== key) { key = t.title + t.artist; started = Math.floor(Date.now() / 1000); sent = false; }
      if (sent || t.duration <= 30 || t.position < Math.min(240, t.duration / 2)) return;
      sent = true;
      fetch("https://api.listenbrainz.org/1/submit-listens", {
        method: "POST",
        headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ listen_type: "single", payload: [{ listened_at: started, track_metadata: { artist_name: t.artist, track_name: t.title } }] }),
      }).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, []);
}

function App() {
  useScrobbler();
  const now = useNowPlaying(2000);
  const update = useUpdate();
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    const off = listen<number>("update-progress", e => setProgress(e.payload));
    return () => { off.then(stop => stop()); };
  }, []);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<"music" | "lyrics" | "settings">("music");
  const [service, setService] = useState(() => localStorage.getItem("service") ?? "ytmusic");
  const pick = (id: string) => { localStorage.setItem("service", id); setService(id); setPage("music"); };
  const [pinned, setPinned] = useState(false);
  const [mini, setMini] = useState(false);
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(String(e));
  const win = getCurrentWindow();
  const prompt = usePrompt();
  useExternalPlugins();
  useSongRules();
  useComfort();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    addEventListener("online", update);
    addEventListener("offline", update);
    return () => { removeEventListener("online", update); removeEventListener("offline", update); };
  }, []);
  useEffect(() => { invoke("set_layout", legacyDesign ? { left: 0, bottom: 0 } : { left: 200, bottom: 76 }).catch(fail); }, []);
  const asking = prompt !== null; // the players draw above this page, so they hide meanwhile

  useEffect(() => { invoke("show_player", { visible: !loading && page === "music" && !mini && !asking && online, provider: service }).then(() => setError(""), fail); }, [loading, page, mini, service, asking, online]);
  const toggleMini = (on: boolean) => invoke("set_mini", { mini: on }).then(() => { setMini(on); setPinned(false); }, fail);
  useEffect(() => {
    const off = listen<boolean>("awake", e => document.documentElement.toggleAttribute("data-idle", !e.payload));
    return () => { off.then(stop => stop()); };
  }, []);
  useEffect(() => {
    const back = (e: KeyboardEvent) => e.key === "Escape" && setPage("music");
    addEventListener("keydown", back);
    return () => removeEventListener("keydown", back);
  }, []);
  useEffect(() => {
    const off = listen<string>("menu", e => {
      const id = e.payload;
      if (id === "music" || id === "lyrics" || id === "settings") setPage(id);
      if (id === "plugins") setPage("settings");
      if (id === "ytmusic" || id === "spotify" || id === "deezer") pick(id);
      if (id === "mini") toggleMini(true);
      if (id === "pin") win.isAlwaysOnTop().then(on => win.setAlwaysOnTop(!on).then(() => setPinned(!on), fail));
    });
    return () => { off.then(stop => stop()); };
  }, []);
  useEffect(() => {
    invoke<string[]>("safe_mode").then(off => off.length && setPage("settings"), fail);
  }, []);
  if (loading) return <Splash onDone={() => setLoading(false)} />;
  if (mini) return <Mini onExit={() => toggleMini(false)} />;
  const nav = (action: string) => invoke("navigate", { action }).catch(fail);
  const tab = (id: typeof page, label: string) =>
    <Btn icon={id} label={label} className={page === id ? "active" : ""} onClick={() => setPage(id)} />;

  const content = (
      <main>
        {error && <p role="alert">{error}</p>}
        {prompt ?? (page === "lyrics" ? <Lyrics /> : page === "settings" ? <Settings /> : !online &&
          <div className="prompt"><div><h2>You’re offline</h2><p>Your player comes back with the connection. If it then shows an error, press Reload.</p></div></div>)}
      </main>
  );
  // Home, Explore and Library open inside the current player.
  const go = (action: string) => { setPage("music"); nav(action); };

  return (
    <div className="app">
      <nav className="titlebar">
        {legacyDesign && <img src={icon} alt="Tsukine" data-tauri-drag-region />}
        <Btn className="nav" icon="back" label="Back" disabled={page !== "music"} onClick={() => nav("back")} />
        <Btn className="nav" icon="forward" label="Forward" disabled={page !== "music"} onClick={() => nav("forward")} />
        <Btn className="nav" icon="reload" label="Reload" disabled={page !== "music"} onClick={() => nav("reload")} />
        {["Playback", "View", "Go", "Plugins", "Options"].map(name =>
          <button key={name} onClick={() => invoke("open_menu", { name: name.toLowerCase() }).catch(fail)}>{name}</button>)}
        <div className="now" data-tauri-drag-region>{legacyDesign && now && <span>{now.art && <img src={now.art} alt="" />}<em><b>{now.title}</b>&ensp;{now.artist}</em>{now.playing && <i className="eq" aria-label="Playing"><s /><s /><s /></i>}</span>}</div>
        {update && <button className="primary" disabled={progress !== null} title={`Install ${update} and restart`}
          onClick={() => { setProgress(0); setError(""); invoke("install_update").then(() => setProgress(null), e => { setProgress(null); fail(e); }); }}>
          {progress !== null ? `${progress}%` : error.startsWith("Update") ? "Retry update" : `Update ${update}`}</button>}
        {legacyDesign && <><div className="seg">{[["ytmusic", "YT Music"], ["spotify", "Spotify"], ["deezer", "Deezer"]].map(([id, label]) =>
          <button key={id} className={service === id ? "active" : ""} aria-pressed={service === id} onClick={() => pick(id)}>{label}</button>)}
        </div>
        <div className="seg">{tab("music", "Music")}{tab("lyrics", "Lyrics")}{tab("settings", "Settings")}</div></>}
        <Btn icon="mini" label="Mini player" onClick={() => toggleMini(true)} />
        <Btn icon="pin" label="Always on top" className={pinned ? "active" : ""} onClick={() => win.setAlwaysOnTop(!pinned).then(() => setPinned(!pinned), fail)} />
        <Btn icon="min" label="Minimize" onClick={() => win.minimize()} />
        <Btn icon="max" label="Maximize" onClick={() => win.toggleMaximize()} />
        <Btn icon="close" label="Close to tray" className="close" onClick={() => win.close()} />
      </nav>
      {legacyDesign ? content : <>
        <div className="body"><Sidebar page={page} service={service} onPage={setPage} onService={pick} onGo={go} />{content}</div>
        <PlayerBar />
      </>}
    </div>
  );
}
applyTheme();
invoke<boolean>("get_cursor").then(on => (window as any).tskCursor(on), () => {});
createRoot(document.getElementById("root")!).render(<App />);
