// Reports what Deezer plays and takes Tsukine's controls through the browser's media APIs, not the page layout.
(() => {
  if (window.top !== window || location.hostname !== "www.deezer.com") return;
  const session = navigator.mediaSession, actions = {};
  const register = session.setActionHandler.bind(session);
  session.setActionHandler = (name, handler) => { actions[name] = handler; register(name, handler); };
  let audio;
  const start = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) { audio = this; return start.apply(this, args); };
  const playing = () => session.playbackState === "playing" || (session.playbackState !== "paused" && !!audio && !audio.paused);
  const run = (action, more) => actions[action]?.({ action, ...more });
  window.tskPause = () => { if (playing()) run("pause"); };
  window.tskControl = command => {
    const [name, value] = command.split(":");
    if (name === "play") run(playing() ? "pause" : "play");
    if (name === "next") run("nexttrack");
    if (name === "prev") run("previoustrack");
    if (name === "seek") run("seekto", { seekTime: Number(value) });
    if (name === "volume" && audio) audio.volume = Math.min(1, Math.max(0, value / 100));
  };
  let lastKey = "", lastMark = 0;
  setInterval(() => {
    const media = session.metadata;
    if (!media) return;
    const position = Math.floor(audio?.currentTime || 0);
    const data = {
      playing: playing(), title: media.title, artist: media.artist, album: media.album || "", art: media.artwork.at(-1)?.src || "",
      url: `https://www.deezer.com/search/${encodeURIComponent(`${media.title} ${media.artist}`)}`,
      duration: Number.isFinite(audio?.duration) ? Math.round(audio.duration) : 0,
      volume: Math.round(100 * (audio?.volume ?? 1)),
    };
    const key = JSON.stringify(data), mark = data.playing ? Date.now() / 1000 - position : position;
    if (key === lastKey && Math.abs(mark - lastMark) < 4) return;
    lastKey = key;
    lastMark = mark;
    document.title = "tsk:" + JSON.stringify({ ...data, position });
  }, 2000);
})();
