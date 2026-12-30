import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export function Debug() {
  const [state, setState] = useState<{ on: boolean; supported: boolean; log: string }>();
  const load = () => invoke<{ on: boolean; supported: boolean; log: string }>("get_debug").then(setState);
  useEffect(() => { load(); }, []);
  if (!state) return null;
  return <>
    <h1>Debug (alpha)</h1>
    <p>A Lua script can block the players’ web requests. Run only scripts you’ve read. Blocking can break playback or sign-in, and blocking ads is against YouTube’s terms.</p>
    {!state.supported ? <p>Windows only for now.</p> : <>
      <label className="row"><span>Request script<small>Restart after switching this or editing debug.lua</small></span>
        <input type="checkbox" checked={state.on} onChange={e => invoke("set_debug", { on: e.target.checked }).then(load)} /></label>
      <p><button onClick={() => invoke("open_debug_folder")}>Open script folder</button> <button onClick={load}>Refresh log</button> <button onClick={() => invoke("restart")}>Restart Tsukine</button></p>
      <pre style={{ maxHeight: 240, overflow: "auto", userSelect: "text" }}>{state.log || "The log is empty."}</pre>
    </>}
  </>;
}
