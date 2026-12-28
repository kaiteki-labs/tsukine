// Rounded frame drawn over the site: the shadow paints the corners in Tsukine's background colour.
addEventListener("DOMContentLoaded", () => {
  if (window.top !== window) return;
  const frame = document.createElement("div");
  const paint = (bg, line) => frame.style.cssText = "position:fixed;inset:0;border-radius:14px;pointer-events:none;z-index:2147483647;" +
    `border:1px solid ${line};box-shadow:0 0 0 24px ${bg}`;
  window.tskFrame = (bg, line) => { localStorage.tskFrame = JSON.stringify([bg, line]); paint(bg, line); };
  paint(...JSON.parse(localStorage.tskFrame || '["#0e0714","#372144"]'));
  document.documentElement.appendChild(frame);
});

// Report the playing track through the title, so the site gets no access to Tsukine itself.
if (window.top === window && location.hostname === "music.youtube.com") {
  window.tskPause = () => document.querySelector("video")?.pause();
  let lastKey = "", lastMark = 0;
  const report = () => {
    const media = navigator.mediaSession.metadata, video = document.querySelector("video");
    if (!media || !video) return;
    if (document.querySelector("#movie_player.ad-showing")) return; // an ad is not a song
    const id = document.querySelector("#movie_player")?.getVideoData?.().video_id ||
    new URLSearchParams(document.querySelector("a.ytp-title-link")?.search).get("v");
    const data = {
      playing: !video.paused, title: media.title, artist: media.artist, album: media.album || "",
      art: media.artwork.at(-1)?.src || "", url: id ? `https://music.youtube.com/watch?v=${id}` : "",
      duration: Number.isFinite(video.duration) ? Math.floor(video.duration) : 0,
      volume: video.muted ? 0 : document.querySelector("#movie_player")?.getVolume?.() ?? Math.round(video.volume * 100),
    };
    const key = JSON.stringify(data);
    // While playing this is the song's start time, which only moves on a seek.
    const mark = data.playing ? Date.now() / 1000 - video.currentTime : video.currentTime;
    if (key === lastKey && Math.abs(mark - lastMark) < 3) return;
    lastKey = key;
    lastMark = mark;
    document.title = "tsk:" + JSON.stringify({ ...data, position: Math.floor(video.currentTime) });
  };
  ["play", "pause", "seeked", "loadeddata", "volumechange"].forEach(name => document.addEventListener(name, report, true));
  setInterval(report, 5000);
}
