import { useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Backdrop, Btn, useNowPlaying } from "./shared";

export default function Mini({ onExit }: { onExit: () => void }) {
  const track = useNowPlaying(1000);
  const control = (action: string) => invoke("control", { action });
  // While sliding, show the finger's value rather than the last report.
  const [level, setLevel] = useState<number | null>(null);
  const settle = useRef<number>();
  const volume = level ?? track?.volume ?? 100;
  const slide = (value: number) => {
    setLevel(value);
    control(`volume:${value}`);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => setLevel(null), 2500);
  };
  return <div className="mini" data-tauri-drag-region>
    <Backdrop art={track?.art} />
    {track?.art && <img src={track.art} alt="" />}
    <div className="info" data-tauri-drag-region>
      <strong data-tauri-drag-region>{track?.title ?? "Nothing playing"}</strong>
      <small data-tauri-drag-region>{track?.artist ?? "Expand to pick a song"}</small>
      <progress aria-label="Song progress" max={track?.duration || 1} value={Math.min(track?.position ?? 0, track?.duration ?? 0)} />
      <div className="controls">
        <Btn icon="prev" label="Previous" onClick={() => control("prev")} />
        <Btn icon={track?.playing ? "pause" : "play"} label={track?.playing ? "Pause" : "Play"} onClick={() => control("play")} />
        <Btn icon="next" label="Next" onClick={() => control("next")} />
        <Btn icon="expand" label="Back to full window" onClick={onExit} />
      </div>
      <label className="volume">
        <span>Volume</span>
        <input type="range" min="0" max="100" value={volume} disabled={!track} onChange={e => slide(Number(e.target.value))} />
        <span>{Math.round(volume)}%</span>
      </label>
    </div>
  </div>;
}
