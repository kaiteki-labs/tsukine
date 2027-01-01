// YouTube Music: indexed songs join the normal library, played through YouTube's embedded player.
let expVolume = false;
const ytLevel = v => expVolume ? v * v / 100 : v;
const yt = (() => {
  let player, ready = false, want, have, at = 0, go = false;
  const box = el('div', { id: 'yt', hidden: true }), slot = el('div', {}, box);
  const apply = () => {
    if (!ready || !want) return;
    player.setVolume(ytLevel(+$('#vol').value));
    if (have !== want) { have = want; go ? player.loadVideoById(want, at) : player.cueVideoById(want, at); }
    else { player.seekTo(at, true); if (go) player.playVideo(); }
  };
  const changed = ({ data }) => {
    const s = tracks[cur];
    if (!s?.id || s.id !== have) return player.pauseVideo();
    if (data === 0 && go) { if (repeat) { off = 0; playing = false; begin(); } else if (window.noAutoplay) { playing = go = false; off = 0; ui(); } else skip(1); }
    if (data === 1) { go = true; s.dur = player.getDuration() || s.dur; if (!playing) { playing = true; ui(); } }
    if (data === 2 && playing) { off = player.getCurrentTime(); playing = go = false; ui(); }
  };
  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player(slot, {
      width: 200, height: 200, playerVars: { playsinline: 1, origin: location.origin },
      events: {
        onReady: () => { ready = true; apply(); },
        onStateChange: changed,
        onError: () => { playing = go = false; have = null; ui(); $('#artist').textContent = 'YouTube won’t play this one here. Try another version.'; },
      },
    });
  };
  el('script', { src: 'https://www.youtube.com/iframe_api' }, document.head);
  return {
    load(id, start) { want = id; at = start; go = true; box.hidden = false; apply(); },
    stop() { go = false; if (ready) player.pauseVideo(); box.hidden = !tracks[cur]?.id; },
    time: () => (ready && player.getCurrentTime?.()) || at,
    rate(r) { if (ready) player.setPlaybackRate(r); },
    volume(v) { if (ready) player.setVolume(ytLevel(v)); },
  };
})();

const addSongs = songs => songs.map(s => {
  const i = tracks.findIndex(x => x.id === s.video_id);
  if (i >= 0) return i;
  const taken = tracks.some(x => x.t === s.title);
  return tracks.push({
    t: uniq(taken ? `${s.title} (${s.artist})` : s.title), a: s.artist, id: s.video_id,
    img: s.thumbnails?.at(-1)?.url,
    c: [...s.video_id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 360,
    dur: String(s.duration).split(':').reduce((n, x) => n * 60 + +x, 0) || 0,
  }) - 1;
});

let timer, asked = 0, request;
const found = new Map();
function searchOnline() {
  clearTimeout(timer);
  request?.abort();
  const q = query.trim().toLowerCase(), mine = ++asked;
  const say = text => { const n = $('#qs'); if (n) n.textContent = text; };
  const show = list => { hits = list; say(list.length ? '' : 'No songs found online.'); if (view === 'search') results(); };
  say('');
  if (q.length < 2) return;
  if (found.has(q)) return show(found.get(q));
  say('Searching…');
  const attempt = async left => {
    const control = request = new AbortController();
    const limit = setTimeout(() => control.abort(), 20000);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: control.signal });
      const body = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(body)) throw new Error(body?.error || 'the search service is not running');
      const list = addSongs(body);
      found.set(q, list);
      if (mine === asked) show(list);
    } catch (e) {
      if (mine !== asked) return;
      if (left) timer = setTimeout(() => attempt(left - 1), 1500);
      else say(`Online search failed: ${e.name === 'AbortError' ? 'it took too long' : e.message}. Press Enter to try again.`);
    } finally { clearTimeout(limit); }
  };
  timer = setTimeout(() => attempt(2), 350);
}
addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'q') searchOnline(); });

// The indexer may still be starting, so retry a few times with a growing delay.
(async function loadIndex(wait = 2000) {
  try {
    const res = await fetch('/api/index');
    if (!res.ok) throw 0;
    addSongs((await res.json()).reverse());
    if (view === 'search') results(); else render();
  } catch {
    if (wait <= 16000) setTimeout(() => loadIndex(wait * 2), wait);
  }
})();
