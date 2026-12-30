import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { shareSong } from "./share";
import { Backdrop, Btn, useNowPlaying } from "./shared";

type Line = { at: number; text: string };

export default function Lyrics() {
  const track = useNowPlaying(500);
  const control = (action: string) => invoke("control", { action });
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState("Play a song to see its lyrics.");
  const current = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!track) return;
    const abort = new AbortController();
    setLines([]);
    setStatus("Searching for lyrics…");
    const query = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
    fetch(`https://lrclib.net/api/search?${query}`, { signal: abort.signal })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then((found: { syncedLyrics?: string; plainLyrics?: string }[]) => {
        const synced = found.find(f => f.syncedLyrics)?.syncedLyrics;
        const plain = found.find(f => f.plainLyrics)?.plainLyrics;
        setLines(synced
          ? synced.split("\n").flatMap(l => {
              const m = l.match(/^\[(\d+):([\d.]+)\](.*)/);
              return m ? [{ at: +m[1] * 60 + +m[2], text: m[3].trim() || "♪" }] : [];
            })
          : (plain?.split("\n") ?? []).map(text => ({ at: Infinity, text })));
        setStatus(synced || plain ? "" : "No lyrics found for this song.");
      })
      .catch(() => { if (!abort.signal.aborted) setStatus("Couldn’t reach the lyrics service."); });
    return () => abort.abort();
  }, [track?.title, track?.artist]);

  const [roman, setRoman] = useState(() => localStorage.getItem("romaji") === "1");
  const [size, setSize] = useState(() => Number(localStorage.getItem("lyricsSize")) || 1);
  const [centred, setCentred] = useState(() => localStorage.getItem("lyricsCentred") === "1");
  const [shared, setShared] = useState("");
  const [converted, setConverted] = useState<string[]>([]);
  const japanese = lines.some(l => /[\u3040-\u30ff]/.test(l.text)); // kana: Japanese, not just Chinese characters
  useEffect(() => {
    let stale = false;
    setConverted([]);
    if (roman && japanese) invoke<string[]>("romanize", { lines: lines.map(l => l.text) }).then(out => { if (!stale) setConverted(out); });
    return () => { stale = true; };
  }, [lines, roman]);
  const toggleRoman = () => { localStorage.setItem("romaji", roman ? "0" : "1"); setRoman(!roman); };
  // Per song: a positive offset shows the lines later.
  const key = `offset:${track?.title}|${track?.artist}`;
  const [, redraw] = useState(0);
  const offset = Number(localStorage.getItem(key)) || 0;
  const shift = (by: number) => { localStorage.setItem(key, String(offset + by)); redraw(n => n + 1); };
  const active = track ? lines.reduce((found, l, i) => l.at + offset <= track.position ? i : found, -1) : -1;
  useEffect(() => { const line = current.current, box = line?.parentElement;
    if (line && box) box.scrollTo({ top: line.offsetTop - (box.clientHeight - line.clientHeight) / 2, behavior: "smooth" }); }, [active]);

  if (!track) return <p className="empty">Play a song to see its lyrics.</p>;
  return <div className="lyrics">
    <Backdrop art={track.art} />
    <aside>
      {track.art && <img src={track.art} alt="" />}
      <h1>{track.title}</h1><p>{track.artist}</p>
      <progress aria-label="Song progress" max={track.duration || 1} value={Math.min(track.position, track.duration)} />
      <div className="controls">
        <Btn icon="prev" label="Previous" onClick={() => control("prev")} />
        <Btn icon={track.playing ? "pause" : "play"} label={track.playing ? "Pause" : "Play"} onClick={() => control("play")} />
        <Btn icon="next" label="Next" onClick={() => control("next")} />
      </div>
      {japanese && <button className={roman ? "roman active" : "roman"} aria-pressed={roman} onClick={toggleRoman}>Rōmaji</button>}
      {lines.some(l => Number.isFinite(l.at)) && <p>
        <button onClick={() => shift(-0.5)}>Earlier</button> {offset > 0 ? "+" : ""}{offset}s <button onClick={() => shift(0.5)}>Later</button>
      </p>}
      <p>
        <button aria-label="Smaller lyrics" onClick={() => { const n = Math.max(.7, size - .1); localStorage.setItem("lyricsSize", String(n)); setSize(n); }}>A−</button>{" "}
        <button aria-label="Larger lyrics" onClick={() => { const n = Math.min(1.6, size + .1); localStorage.setItem("lyricsSize", String(n)); setSize(n); }}>A+</button>{" "}
        <button aria-pressed={centred} onClick={() => { localStorage.setItem("lyricsCentred", centred ? "0" : "1"); setCentred(!centred); }}>Centre</button>
      </p>
      <p><button onClick={() => shareSong(track).then(() => setShared("Image copied."), e => setShared(String(e)))}>Copy share card</button> <span role="status">{shared}</span></p>
    </aside>
    <div className={centred ? "lines centred" : "lines"} style={{ "--lyrics": size } as React.CSSProperties}>
      {status && <p role="status">{status}</p>}
      {lines.map((l, i) => <p key={i} className={i === active ? "on" : ""} ref={i === active ? current : undefined}
        {...(Number.isFinite(l.at) && { role: "button", tabIndex: 0, title: "Play from here", onClick: () => control(`seek:${l.at + offset}`), onKeyDown: (e: { key: string }) => e.key === "Enter" && control(`seek:${l.at + offset}`) })}>{converted[i] ?? l.text}</p>)}
    </div>
  </div>;
}
