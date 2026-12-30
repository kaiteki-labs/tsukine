import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import changelog from "../CHANGELOG.md?raw";

// Read before the theme is saved: only an existing install has one.
const returning = localStorage.getItem("theme") !== null;
const notes = (version: string) => changelog.replace(/\r/g, "").split(/^## /m)
  .find(s => s.startsWith(`${version}\n`))?.slice(version.length).replace(/`/g, "").split("\n").filter(Boolean) ?? [];

/** The “what’s new” window after an update, or null. */
export function usePrompt() {
  const [news, setNews] = useState("");
  useEffect(() => {
    getVersion().then(version => {
      if (returning && localStorage.getItem("seenVersion") !== version && notes(version).length) setNews(version);
      else localStorage.setItem("seenVersion", version);
    });
  }, []);
  if (news) return <div className="prompt" role="dialog" aria-label="What’s new"><div>
    <h2>What’s new in Tsukine {news}</h2>
    {notes(news).map((line, i) => line.startsWith("### ") ? <h3 key={i}>{line.slice(4)}</h3> : <p key={i}>{line.replace(/^- /, "• ")}</p>)}
    <button className="primary" autoFocus onClick={() => { localStorage.setItem("seenVersion", news); setNews(""); }}>Got it</button>
  </div></div>;
  return null;
}
