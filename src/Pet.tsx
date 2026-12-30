import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import logo from "./assets/logo.png";
import { useNowPlaying } from "./shared";

export default function Pet() {
  const track = useNowPlaying(1000);
  const down = useRef<[number, number] | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    addEventListener("storage", () => redraw(n => n + 1)); // a new skin
  }, []);
  return <img className={track?.playing ? "petimg playing" : "petimg"} alt="Tsukine pet" draggable={false}
    src={localStorage.getItem("petSkin") ?? logo}
    onMouseDown={e => { if (!e.button) down.current = [e.screenX, e.screenY]; }}
    onMouseMove={e => {
      const from = down.current;
      if (from && Math.hypot(e.screenX - from[0], e.screenY - from[1]) > 4) { down.current = null; getCurrentWindow().startDragging(); }
    }}
    onMouseUp={() => { if (down.current) invoke("control", { action: "play" }); down.current = null; }}
    onContextMenu={e => { e.preventDefault(); invoke("show_main"); }} />;
}
