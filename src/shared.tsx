import { ButtonHTMLAttributes, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

const icons = {
  back: "M15 5l-7 7 7 7", forward: "M9 5l7 7-7 7", reload: "M20 12a8 8 0 1 1-3-6.2M18 2v5h-5",
  music: "M9 18V5l11-2v12M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0M20 15a3 2 0 1 1-6 0 3 2 0 0 1 6 0",
  lyrics: "M4 6h16M4 12h11M4 18h14", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  mini: "M3 5h18v14H3zM12 12h7v5h-7z", pin: "M8 3h8l-1 7 3 4H6l3-4zM12 14v7", min: "M5 12h14", max: "M6 6h12v12H6z", close: "M6 6l12 12M18 6L6 18",
  play: "M8 5l11 7-11 7z", pause: "M9 5v14M15 5v14", prev: "M19 5l-9 7 9 7zM5 5v14", next: "M5 5l9 7-9 7zM19 5v14", expand: "M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5",
};
export function Btn({ icon, label, className = "", ...props }: { icon: keyof typeof icons; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button title={label} aria-label={label} className={`icon ${className}`} {...props}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[icon]} /></svg>
  </button>;
}

export type Track = { title: string; artist: string; art: string; playing: boolean; position: number; duration: number; volume: number };
export function useNowPlaying(every: number) {
  const [track, setTrack] = useState<Track | null>(null);
  useEffect(() => {
    const read = () => invoke<Track | null>("now_playing").then(setTrack);
    read();
    const timer = setInterval(read, every);
    return () => clearInterval(timer);
  }, []);
  return track;
}
export const Backdrop = ({ art }: { art?: string }) => art ? <div className="backdrop" style={{ backgroundImage: `url("${art}")` }} /> : null;

export const COLORS = ["bg", "surface", "raised", "line", "text", "muted", "accent"] as const;
export type Palette = Record<(typeof COLORS)[number], string>;
export function readPalette(json: string | null): Palette | null {
  try {
    const p = JSON.parse(json ?? "");
    return COLORS.every(c => /^#[0-9a-f]{6}$/i.test(p?.[c])) ? p : null;
  } catch { return null; }
}

export function applyTheme(name = localStorage.getItem("theme") ?? (localStorage.getItem("design") === "legacy" ? "sakura" : "mono")) {
  localStorage.setItem("theme", name);
  const root = document.documentElement;
  root.dataset.theme = name;
  const own = name === "custom" ? readPalette(localStorage.getItem("customTheme")) : null;
  COLORS.forEach(c => own ? root.style.setProperty(`--${c}`, own[c]) : root.style.removeProperty(`--${c}`));
  // Native controls follow how bright the background is.
  const light = own && [1, 3, 5].reduce((sum, i) => sum + parseInt(own.bg.slice(i, i + 2), 16), 0) > 384;
  root.style.colorScheme = own ? (light ? "light" : "dark") : "";
  const style = getComputedStyle(document.documentElement);
  // The rounded frame drawn over YouTube Music uses the same colours.
  invoke("set_frame", { bg: style.getPropertyValue("--bg").trim(), line: style.getPropertyValue("--line").trim() }).catch(() => {});
}

/** The newer version's number, or null. Checked at launch and every few hours. */
export function useUpdate() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    const check = () => invoke<string | null>("check_update").then(setVersion, () => {});
    check();
    const timer = setInterval(check, 6 * 3600 * 1000);
    return () => clearInterval(timer);
  }, []);
  return version;
}
