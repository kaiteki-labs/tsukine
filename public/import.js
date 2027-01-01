// Playlist import from a link or a pasted list of songs.
(() => {
  const saved = new Map();
  try { JSON.parse(localStorage.getItem('tsukine-saved') || '[]').forEach(s => saved.set(s.video_id, s)); } catch {}
  // Imported songs are kept here so they stay in their playlists after the search index moves on.
  addSongs([...saved.values()]);
  let status = '', busy = false;
  const say = text => { status = text; const n = $('#imp'); if (n) n.textContent = text; };

  async function get(url) {
    const res = await fetch(url);
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error || 'the search service is not running');
    return body;
  }

  async function run(text) {
    let name = 'Imported playlist', songs = [], titles = [], missed = 0;
    say('Reading…');
    if (/^https?:\/\/\S+$/.test(text)) {
      const found = await get(`/api/import?q=${encodeURIComponent(text)}`);
      ({ name = name, songs = [], titles = [] } = found);
    } else titles = text.split('\n').map(t => t.trim()).filter(Boolean);
    for (let i = 0; i < titles.length; i++) {
      say(`Matching song ${i + 1} of ${titles.length}…`);
      const match = await get(`/api/match?q=${encodeURIComponent(titles[i])}`).catch(() => null);
      if (match) songs.push(match); else missed++;
    }
    if (!songs.length) throw new Error('no songs were found');
    const ids = addSongs(songs);
    songs.forEach((s, n) => saved.set(s.video_id, { video_id: s.video_id, title: tracks[ids[n]].t, artist: s.artist, duration: s.duration, thumbnails: s.thumbnails?.slice(-1) }));
    localStorage.setItem('tsukine-saved', JSON.stringify([...saved.values()]));
    S.lists.push({ n: name, t: [...new Set(ids.map(i => tracks[i].t))] });
    save();
    status = `Imported ${ids.length} songs into “${name}”${missed ? `; ${missed} not found` : ''}.`;
    render();
  }

  // Called by the desktop app once the YouTube sign-in is done.
  window.tsukineLiked = async () => {
    try {
      say('Reading your liked songs…');
      const { songs } = await get('/api/liked');
      const ids = addSongs(songs), titles = [...new Set(ids.map(i => tracks[i].t))];
      songs.forEach((s, n) => saved.set(s.video_id, { video_id: s.video_id, title: tracks[ids[n]].t, artist: s.artist, duration: s.duration, thumbnails: s.thumbnails?.slice(-1) }));
      localStorage.setItem('tsukine-saved', JSON.stringify([...saved.values()]));
      S.liked = [...new Set([...S.liked, ...titles])];
      S.lists = [...S.lists.filter(l => l.n !== 'YouTube likes'), { n: 'YouTube likes', t: titles }];
      save();
      status = `Imported ${titles.length} liked songs.`;
      openList = -1;
      render();
    } catch (err) { say(`Import failed: ${err.message}.`); }
  };

  function show() {
    const box = el('div', { className: 'wide tkset' }, $('#view'));
    box.innerHTML = `<h2>Import a playlist</h2><textarea rows="3" placeholder="YouTube, Spotify or Deezer playlist link, or one “Artist - Title” per line"></textarea><button class="bt" data-import>Import</button>${location.port === '4175' ? '<button class="bt" data-liked>Import my YouTube liked songs</button>' : ''}<p id="imp" role="status">${esc(status)}</p>`;
    const area = box.querySelector('textarea');
    box.querySelector('[data-liked]')?.addEventListener('click', e => {
      e.stopPropagation();
      window.likedRequest = Date.now();
      say('Opening the YouTube sign-in window…');
    });
    box.querySelector('[data-import]').onclick = async e => {
      e.stopPropagation();
      const text = area.value.trim();
      if (!text || busy) return;
      busy = true;
      try { await run(text); } catch (err) { say(`Import failed: ${err.message}.`); }
      busy = false;
    };
  }
  const before = render;
  render = () => { before(); if (view === 'playlist' && openList === -1) show(); };
})();
