// Runs inside YouTube Music. `on` holds the ids enabled at launch; window.tskSet changes them live.
if (window.top !== window || location.hostname !== "music.youtube.com") return;
const active = new Set(on), has = id => active.has(id);
const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000], stages = new WeakMap();
let gains = typeof eq === "undefined" ? null : eq; // ten values in dB, or null when off
let awake = true, rate = 1, skipped = "", context, pending = null, art;
const player = () => document.querySelector("#movie_player");
const videoId = () => player()?.getVideoData?.().video_id ||
  new URLSearchParams(document.querySelector("a.ytp-title-link")?.search).get("v");
const typing = e => e.target.matches?.("input, textarea, [contenteditable]");
const calm = () => has("lowfx") || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Style sheets, added and removed as plugins change.
const sheet = text => { const s = new CSSStyleSheet(); s.replaceSync(text); return s; };
const sheets = {
  custom: css ? sheet(css) : null,
  theme: sheet(`html, body, ytmusic-app, #guide-wrapper.ytmusic-app, #mini-guide-background { background: #0e0714 !important }
    #nav-bar-background, #player-bar-background, ytmusic-player-bar { background: #190d22 !important }
    #progress-bar { --paper-slider-active-color: #ee8fc0; --paper-slider-knob-color: #ee8fc0 }`),
  colors: sheet(""),
  lowfx: sheet("*, *::before, *::after { animation: none !important; transition: none !important; backdrop-filter: none !important }"),
  paused: sheet("*, *::before, *::after { animation-play-state: paused !important }"),
};
const refresh = () => {
  const mine = Object.values(sheets);
  const wanted = [sheets.custom, has("theme") && sheets.theme, has("colors") && sheets.colors, has("lowfx") && sheets.lowfx, !awake && sheets.paused];
  document.adoptedStyleSheets = [...[...document.adoptedStyleSheets].filter(s => !mine.includes(s)), ...wanted.filter(Boolean)];
};
const tint = src => {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    const pen = new OffscreenCanvas(1, 1).getContext("2d");
    pen.drawImage(image, 0, 0, 1, 1);
    const data = [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
    // Mostly the app's plum, with a little of the cover, so it never turns harsh.
    const mix = amount => data.map((v, i) => Math.round(v * amount + [14, 7, 20][i] * (1 - amount))).join(",");
    sheets.colors.replaceSync(`html, body, ytmusic-app, #nav-bar-background, #player-bar-background, ytmusic-player-bar { transition: background-color 1.5s ease !important }
      html, body, ytmusic-app { background-color: rgb(${mix(0.22)}) !important }
      #nav-bar-background, #player-bar-background, ytmusic-player-bar { background-color: rgb(${mix(0.28)}) !important }`);
  };
  image.src = src;
};

// The volume slider is cubed only while its plugin is on.
const volume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "volume");
Object.defineProperty(HTMLMediaElement.prototype, "volume", {
  get() { const v = volume.get.call(this); return has("volume") ? Math.cbrt(v) : v; },
  set(value) { volume.set.call(this, has("volume") ? value ** 3 : value); },
});

// Audio effects. Once a song is routed it stays routed; the chain is rebuilt on each change.
const sources = new WeakMap();
const filter = (type, frequency) => new BiquadFilterNode(context, { type, frequency, gain: 5 });
const connect = media => {
  // WebKit (Linux, macOS) can go silent when streamed audio is rerouted, so leave it alone there.
  if (!window.chrome) return;
  if (!sources.has(media) && !gains && !["compressor", "bass", "vocal", "treble", "silence", "fade", "visualizer"].some(has)) return;
  context ??= new AudioContext();
  // Only reroute once the context runs, otherwise the song would go silent.
  context.resume().then(() => {
    if (!sources.has(media)) {
      sources.set(media, context.createMediaElementSource(media));
      media.tskMeter = new AnalyserNode(context, { fftSize: 1024, smoothingTimeConstant: 0.85 });
      media.tskGain = new GainNode(context);
      media.tskGain.connect(context.destination);
    }
    let node = sources.get(media);
    node.disconnect();
    if (has("bass")) node = node.connect(filter("lowshelf", 150));
    if (has("vocal")) node = node.connect(filter("peaking", 2000));
    if (has("treble")) node = node.connect(filter("highshelf", 6000));
    if (has("compressor")) node = node.connect(new DynamicsCompressorNode(context));
    if (gains) {
      if (!stages.has(media)) stages.set(media, [new GainNode(context), ...BANDS.map(frequency => new BiquadFilterNode(context, { type: "peaking", frequency, Q: 1.41 }))]);
      const [before, ...bands] = stages.get(media);
      // Turn everything down by the biggest boost first, so nothing clips.
      before.gain.value = 10 ** (-Math.max(0, ...gains) / 20);
      bands.forEach((band, i) => { band.gain.value = gains[i]; });
      for (const stage of [before, ...bands]) { stage.disconnect(); node = node.connect(stage); }
    }
    node.connect(media.tskMeter);
    node.connect(media.tskGain);
  });
};

// Canvases draw at about 30 fps, freeze in the background and leave when switched off.
const layer = (css, tag = "canvas") => {
  const el = document.createElement(tag);
  el.style.cssText = "position:fixed;pointer-events:none;" + css;
  return el;
};
const animate = (canvas, enabled, paint) => {
  let last = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    if (!enabled()) return canvas.remove();
    if (!awake || now - last < 33 || !document.body) return;
    last = now;
    if (!canvas.isConnected) document.body.append(canvas);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, w, h);
    paint(g, w, h);
  };
  requestAnimationFrame(frame);
};

const strip = "left:0;bottom:72px;width:100%;height:96px;z-index:9999;opacity:.6";
const full = "inset:0;width:100%;height:100%;z-index:100001;background:#0e0714;cursor:pointer;pointer-events:auto";
const bars = layer(strip), data = new Uint8Array(512), cover = new Image();
bars.id = "tsk-visualizer";
let moon = false;
window.tskMoon = (open = !moon) => {
  moon = open && has("visualizer");
  bars.style.cssText = "position:fixed;pointer-events:none;" + (moon ? full : strip);
};
bars.onclick = () => window.tskMoon(false);
// Bars favour low and middle notes, where most of the music is.
const level = (i, n) => data[1 + Math.floor((i / n) ** 1.6 * 180)] / 255;
animate(bars, () => has("visualizer"), (g, w, h) => {
  document.querySelector("video")?.tskMeter?.getByteFrequencyData(data);
  const fade = g.createLinearGradient(0, h, 0, moon ? 0 : h * 0.1);
  fade.addColorStop(0, "#ee8fc0");
  fade.addColorStop(1, "#b9a0ff");
  g.fillStyle = fade;
  if (!moon) {
    g.beginPath();
    for (let i = 0, n = Math.floor(w / 10); i < n; i++) {
      const height = level(i, n) * h * 0.9;
      g.roundRect(i * 10 + 2, h - height, 6, height, 3);
    }
    return g.fill();
  }
  g.fillStyle = "#ee8fc0";
    const meta = navigator.mediaSession.metadata, art = meta?.artwork.at(-1)?.src;
    if (art && cover.src !== art) cover.src = art;
    const x = w / 2, y = h * 0.42, r = Math.min(w, h) * 0.2;
    g.save();
    g.translate(x, y);
    for (let i = 0; i < 120; i++) {
      // Mirrored, so the ring is symmetrical.
      const length = 4 + level(i < 60 ? i : 119 - i, 60) * r * 0.7;
      g.save();
      g.rotate((i / 120) * Math.PI * 2);
      g.fillRect(-2, r + 10, 4, length);
      g.restore();
    }
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fillStyle = "#fbe7e4";
    g.fill();
    g.clip();
    if (cover.complete && cover.naturalWidth) g.drawImage(cover, -r, -r, r * 2, r * 2);
    g.restore();
    g.textAlign = "center";
    g.fillStyle = "#fbe7e4";
    g.font = "600 24px 'Segoe UI', sans-serif";
    g.fillText(meta?.title ?? "", x, h - 90, w - 40);
    g.fillStyle = "#b194b4";
    g.font = "16px 'Segoe UI', sans-serif";
    g.fillText(meta?.artist ?? "", x, h - 62, w - 40);
});

const petals = Array.from({ length: 22 }, () => ({ x: Math.random(), y: Math.random(), size: 4 + Math.random() * 5, speed: 0.001 + Math.random() * 0.0015, turn: Math.random() * 6 }));
animate(layer("inset:0;width:100%;height:100%;z-index:9998;opacity:.5"), () => has("petals") && !calm(), (g, w, h) => {
  g.fillStyle = "#f3a6cc";
  for (const p of petals) {
    p.y = p.y > 1.03 ? -0.03 : p.y + p.speed;
    p.turn += 0.025;
    g.beginPath();
    g.ellipse((p.x + Math.sin(p.turn) * 0.015) * w, p.y * h, p.size, p.size * 0.55, p.turn, 0, Math.PI * 2);
    g.fill();
  }
});
const glow = layer("inset:-80px;z-index:9000;opacity:.12;filter:blur(90px);mix-blend-mode:screen;background:center/cover;transition:background-image 1.5s", "div");

// "Resume": on the first page of a launch, go back to the saved song and playlist, then seek.
try {
  if (!sessionStorage.tskStarted) {
    sessionStorage.tskStarted = "1";
    const saved = JSON.parse(localStorage.tskResume || "null");
    if (has("resume") && saved?.v && location.pathname === "/") {
      sessionStorage.tskSeek = localStorage.tskResume;
      location.replace(`/watch?v=${encodeURIComponent(saved.v)}${saved.list ? `&list=${encodeURIComponent(saved.list)}` : ""}`);
    }
  }
  pending = JSON.parse(sessionStorage.tskSeek || "null");
} catch {}
const giveUp = performance.now() + 30000;

document.addEventListener("play", e => {
  // Nobody has clicked or typed yet, so the site started this by itself.
  if (has("noautoplay") && !navigator.userActivation.hasBeenActive && performance.now() < 15000) e.target.pause();
  connect(e.target);
}, true);
const togglePip = () => {
  const video = document.querySelector("video");
  if (!video) return;
  if (document.pictureInPictureElement) return document.exitPictureInPicture();
  video.disablePictureInPicture = false;
  video.requestPictureInPicture?.().catch(() => {});
};
// After picture-in-picture, make the player lay the video out again or it can stay misplaced.
document.addEventListener("leavepictureinpicture", () => setTimeout(() => window.dispatchEvent(new Event("resize")), 100), true);
const pipButton = document.createElement("button");
pipButton.textContent = "Picture in picture";
pipButton.style.cssText = "font:500 14px Roboto,sans-serif;color:#fff;background:#ffffff1a;border:0;border-radius:18px;padding:8px 16px;cursor:pointer;margin-right:12px";
pipButton.onclick = togglePip;
addEventListener("keydown", e => {
  if (typing(e)) return;
  // On many keyboards "\\" needs AltGr, which reports Ctrl+Alt, so check it first.
  if (has("pip") && e.key === "\\") return void togglePip();
  if (e.ctrlKey || e.altKey) return;
  const video = document.querySelector("video"), key = e.key.toLowerCase();
  if (has("speed") && (key === "[" || key === "]")) rate = Math.min(2, Math.max(0.5, rate + (key === "]" ? 0.25 : -0.25)));
  if (key === "v" || (moon && key === "escape")) window.tskMoon();

});

// "Remember": a level or speed changed during a song comes back with that song.
let known = {}, song, start, usual = null;
try { known = JSON.parse(localStorage.tskSongs || "{}"); } catch {}
const remember = id => {
  const p = player();
  if (!p?.getVolume) return;
  if (id !== song) {
    song = id;
    const saved = known[id];
    if (saved) { usual ??= p.getVolume(); p.setVolume(saved.v); }
    else if (usual !== null) { p.setVolume(usual); usual = null; }
    rate = saved?.r ?? 1;
    start = { r: rate, v: saved?.v ?? p.getVolume() };
  } else if (p.getVolume() !== start.v || rate !== start.r) {
    known[id] = start = { r: rate, v: p.getVolume() };
    for (const old of Object.keys(known).slice(0, -500)) delete known[old];
    localStorage.tskSongs = JSON.stringify(known);
  }
};

let quiet = 0, ticks = 0, current, segments = [];
setInterval(() => {
  ticks++;
  if (!has("pip")) pipButton.remove();
  else if (!pipButton.isConnected) document.querySelector("ytmusic-nav-bar #right-content")?.prepend(pipButton);
  if (has("stillthere")) document.querySelector("ytmusic-you-there-renderer button")?.click();
  if (has("disliked")) {
    const song = navigator.mediaSession.metadata?.title ?? "";
    if (song !== skipped && document.querySelector('ytmusic-player-bar ytmusic-like-button-renderer[like-status="DISLIKE"]')) {
      skipped = song;
      document.querySelector("ytmusic-player-bar .next-button")?.click();
    }
  }
  const src = navigator.mediaSession.metadata?.artwork[0]?.src;
  if (src && src !== art && has("colors")) { art = src; tint(src); }
  if (has("glow") && document.body) {
    if (!glow.isConnected) document.body.append(glow);
    if (src) glow.style.backgroundImage = `url("${src}")`;
  } else glow.remove();

  const video = document.querySelector("video");
  if (!video) return;
  const id = videoId();
  if (pending) {
    if (id === pending.v && video.duration > pending.t) video.currentTime = pending.t;
    else if (performance.now() < giveUp) return;
    pending = null;
    delete sessionStorage.tskSeek;
  }
  if (has("resume") && id && !video.paused && ticks % 10 === 0) {
    const list = player()?.getPlaylistId?.() || new URLSearchParams(location.search).get("list") || "";
    localStorage.tskResume = JSON.stringify({ v: id, list, t: Math.floor(video.currentTime) });
  }
  if (has("remember") && id && !video.paused) remember(id);
  if (has("speed") && video.playbackRate !== rate) video.playbackRate = rate;
  if (has("sponsor") && id) {
    if (id !== current) {
      current = id;
      segments = [];
      const categories = encodeURIComponent('["music_offtopic","sponsor","intro","outro"]');
      fetch(`https://sponsor.ajay.app/api/skipSegments?videoID=${id}&categories=${categories}`)
        .then(r => r.ok ? r.json() : []).then(found => { if (current === id) segments = found; }).catch(() => {});
    }
    const hit = segments.find(s => video.currentTime >= s.segment[0] && video.currentTime < s.segment[1] - 1);
    if (hit) video.currentTime = hit.segment[1];
  }
  if (video.paused) return;
  if (has("silence") && video.tskMeter) {
    const samples = new Float32Array(1024);
    video.tskMeter.getFloatTimeDomainData(samples);
    // The signal may shrink with the volume slider, so the threshold does too.
    const loudness = has("volume") ? video.volume ** 3 : video.volume;
    quiet = !video.muted && loudness > 0 && samples.every(x => Math.abs(x) < 0.003 * loudness) ? quiet + 1 : 0;
    if (quiet > 6) video.currentTime += 0.5;
  }
  if (has("fade") && video.tskGain) {
    const edge = Math.min(video.currentTime, (video.duration || Infinity) - video.currentTime);
    video.tskGain.gain.value = Math.max(0, Math.min(1, edge / 4));
  }
}, 200);

window.tskEq = next => {
  gains = next;
  const video = document.querySelector("video");
  if (video && (sources.has(video) || !video.paused)) connect(video);
};
window.tskSet = next => {
  const video = document.querySelector("video"), heard = video?.volume;
  active.clear();
  next.forEach(id => active.add(id));
  art = undefined;
  if (video) {
    video.volume = heard;
    if (!video.paused) connect(video);
    if (!has("speed")) { rate = 1; video.playbackRate = 1; }
    if (!has("pip") && document.pictureInPictureElement) document.exitPictureInPicture();
    if (video.tskGain && !has("fade")) video.tskGain.gain.value = 1;
  }
  window.tskMoon(moon);
  refresh();
};
window.tskAwake = value => { awake = value; refresh(); };
refresh();
