import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

// External plugins run in workers: no page, no native commands, no network. API: docs/PLUGINS.md.
type Plugin = { name: string; code: string; on: boolean };
const load = (): Plugin[] => { try { return JSON.parse(localStorage.getItem("external") ?? "[]"); } catch { return []; } };
const logs = new Map<string, string>();
const report = (name: string, text: string) => { logs.set(name, text); dispatchEvent(new Event("external-log")); };

export const sandbox = `"use strict";
(() => {
  const banned = ["fetch", "XMLHttpRequest", "WebSocket", "WebSocketStream", "EventSource", "WebTransport", "indexedDB", "caches", "Worker", "SharedWorker", "BroadcastChannel", "importScripts", "RTCPeerConnection"];
  for (let o = self; o; o = Object.getPrototypeOf(o))
    for (const name of banned)
      if (Object.getOwnPropertyDescriptor(o, name)?.configurable) Object.defineProperty(o, name, { value: undefined, configurable: false, writable: false });
  const listeners = [], send = self.postMessage.bind(self);
  self.tsukine = Object.freeze({
    onTrack: fn => listeners.push(fn),
    control: action => send({ control: action }),
    log: text => send({ log: String(text).slice(0, 200) }),
  });
  self.addEventListener("message", e => listeners.forEach(fn => fn(e.data)));
})();
`;

export function useExternalPlugins() {
  useEffect(() => {
    let workers: Worker[] = [], timer = 0, last = 0;
    const stop = () => { workers.forEach(w => w.terminate()); clearInterval(timer); };
    const run = () => {
      stop();
      workers = load().filter(p => p.on).map(p => {
        const worker = new Worker(URL.createObjectURL(new Blob([sandbox, p.code], { type: "text/javascript" })));
        worker.onmessage = e => {
          const { control, log } = e.data ?? {};
          if (typeof log === "string") report(p.name, log.slice(0, 200));
          if (["play", "next", "prev"].includes(control) && Date.now() - last > 1000) {
            last = Date.now();
            invoke("control", { action: control }).catch(() => {});
          }
        };
        worker.onerror = e => report(p.name, e.message);
        return worker;
      });
      if (workers.length) timer = window.setInterval(() => invoke("now_playing").then(t => t && workers.forEach(w => w.postMessage(t))), 1000);
    };
    run();
    addEventListener("external", run);
    return () => { removeEventListener("external", run); stop(); };
  }, []);
}

export function ExternalPlugins() {
  const [list, setList] = useState(load);
  const [, redraw] = useState(0);
  useEffect(() => {
    const show = () => redraw(n => n + 1);
    addEventListener("external-log", show);
    return () => removeEventListener("external-log", show);
  }, []);
  const update = (next: Plugin[]) => { localStorage.setItem("external", JSON.stringify(next)); setList(next); dispatchEvent(new Event("external")); };
  const add = async (file?: File) => {
    if (!file || file.size > 100_000) return;
    const code = await file.text();
    const name = code.match(/^\/\/\s*name:\s*(.+)$/m)?.[1].trim() ?? file.name;
    update([...list.filter(p => p.name !== name), { name, code, on: false }]); // off until switched on
  };
  return <>
    <h2>External plugins</h2>
    <p>Sandboxed: they can read the current song and press play, next and previous. Add only ones you trust (.js, under 100 KB).</p>
    <div className="rows">{list.map(p => <div className="row" key={p.name}>
      <span>{p.name}<small>{logs.get(p.name)}</small></span>
      <button onClick={() => update(list.filter(x => x !== p))}>Remove</button>
      <input type="checkbox" aria-label={p.name} checked={p.on} onChange={() => update(list.map(x => x === p ? { ...x, on: !x.on } : x))} />
    </div>)}</div>
    <input type="file" accept=".js" aria-label="Add a plugin" onChange={e => { add(e.target.files?.[0]); e.target.value = ""; }} />
  </>;
}
