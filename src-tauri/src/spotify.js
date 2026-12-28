// Reports what Spotify plays, and lets Tsukine pause it.
(() => {
  if (window.top !== window || location.hostname !== "open.spotify.com") return;
  const find = id => document.querySelector(`[data-testid="${id}"]`);
  const seconds = id => (find(id)?.textContent || "").split(":").reduce((t, p) => t * 60 + Number(p), 0) || 0;
  let lastKey = "", lastMark = 0, lastPosition = 0, playing = false;
  window.tskPause = () => { if (playing) find("control-button-playpause")?.click(); };
  setInterval(() => {
    const media = navigator.mediaSession.metadata;
    if (!media) return;
    const state = navigator.mediaSession.playbackState, position = seconds("playback-position");
    // If the page doesn't publish a state, a moving position means it's playing.
    playing = state === "playing" || (state === "none" && position !== lastPosition);
    lastPosition = position;
    const data = {
      playing, title: media.title, artist: media.artist, album: media.album || "", art: media.artwork.at(-1)?.src || "",
      url: find("now-playing-widget")?.querySelector('a[href*="/track/"], a[href*="/album/"]')?.href || "",
      duration: seconds("playback-duration"),
      volume: Math.round(100 * (document.querySelector('[data-testid="volume-bar"] input')?.value ?? 1)),
    };
    const key = JSON.stringify(data), mark = playing ? Date.now() / 1000 - position : position;
    if (key === lastKey && Math.abs(mark - lastMark) < 4) return;
    lastKey = key;
    lastMark = mark;
    document.title = "tsk:" + JSON.stringify({ ...data, position });
  }, 2000);
})();
