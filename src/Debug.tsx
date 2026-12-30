import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

type State = { on: boolean; supported: boolean; log: string; scripts: string[] };

export function Debug() {
  const [state, setState] = useState<State>();
  const [status, setStatus] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const load = () => invoke<State>("get_debug").then(setState, e => setStatus(String(e)));
  useEffect(() => { load(); }, []);
  if (!state) return <p role="alert">{status}</p>;
  const run = (command: string, args: Record<string, unknown>, done: string) =>
    invoke(command, args).then(() => { setStatus(done); load(); }, e => setStatus(String(e)));
  const add = async (file?: File) => {
    if (file) await run("add_debug_script", { name: file.name, code: await file.text() }, `Added ${file.name}. Restart to apply.`);
  };
  return <>
    <h1>Debug (alpha)</h1>
    <p>Lua scripts can block the players’ web requests. Add only scripts you’ve read. Blocking can break playback or sign-in, and blocking ads is against YouTube’s terms.</p>
    {!state.supported ? <p>Windows only for now.</p> : <>
      <label className="row"><span>Run request scripts<small>Restart after any change</small></span>
        <input type="checkbox" checked={state.on} onChange={e => run("set_debug", { on: e.target.checked }, "Restart to apply.")} /></label>
      <h2>Scripts</h2>
      <div className="rows">{state.scripts.map(name => <div className="row" key={name}><span>{name}</span>
        <button onClick={() => run("remove_debug_script", { name }, `Removed ${name}. Restart to apply.`)}>Remove</button></div>)}</div>
      <p><button className="primary" onClick={() => picker.current?.click()}>Add .lua script</button> <button onClick={() => invoke("open_debug_folder")}>Open folder</button> <button onClick={load}>Refresh log</button> <button onClick={() => invoke("restart")}>Restart Tsukine</button></p>
      <input ref={picker} type="file" accept=".lua" hidden onChange={e => { add(e.target.files?.[0]); e.target.value = ""; }} />
      <p role="status">{status}</p>
      <pre style={{ maxHeight: 240, overflow: "auto", userSelect: "text" }}>{state.log || "The log is empty."}</pre>
    </>}
  </>;
}
