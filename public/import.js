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

  let picks = [];
  const choose = async source => {
    say('Reading your playlists…');
    try { picks = await get(`/api/library?q=${encodeURIComponent(source)}`); status = picks.length ? '' : 'No playlists found.'; }
    catch (err) { status = `Could not read your playlists: ${err.message}.`; }
    render();
  };
  window.tsukinePlaylists = () => { openList = -1; choose('youtube'); };
  async function runAll(links) {
    let failed = 0;
    for (const link of links) await run(link).catch(() => failed++);
    say(`Imported ${links.length - failed} of ${links.length} playlists.`);
  }
  const keepSong = s => {
    if (!s.id) return;
    saved.set(s.id, { video_id: s.id, title: s.t, artist: s.a, duration: fmt(s.dur), thumbnails: [{ url: s.img }] });
    localStorage.setItem('tsukine-saved', JSON.stringify([...saved.values()]));
  };
  // Swap one song for another, keeping its place in the list.
  $('#view').addEventListener('click', e => {
    const open = e.target.closest('[data-swap]'), pick = e.target.closest('[data-with]');
    if (!open && !e.target.closest('.swap')) return;
    e.stopPropagation();
    if (open) {
      document.querySelector('.swap')?.remove();
      const box = el('div', { className: 'swap line', innerHTML: '<input placeholder="Search a replacement, then press Enter"><div class="line"></div>' });
      box.dataset.old = tracks[open.dataset.swap].t;
      open.closest('.prow').after(box);
      const input = box.firstChild;
      input.focus();
      input.onkeydown = async k => {
        if (k.key !== 'Enter' || !input.value.trim()) return;
        const found = await get(`/api/search?q=${encodeURIComponent(input.value.trim())}`).catch(() => []);
        box.lastChild.innerHTML = addSongs(found.slice(0, 6)).map(i => `<button class="bt" data-with="${i}">${esc(tracks[i].t)} · ${esc(tracks[i].a)}</button>`).join('') || 'Nothing found.';
      };
    } else if (pick) {
      const old = pick.closest('.swap').dataset.old, next = tracks[pick.dataset.with];
      const swap = list => [...new Set(list.map(t => t === old ? next.t : t))];
      if (openList === -2) S.liked = swap(S.liked); else S.lists[openList].t = swap(S.lists[openList].t);
      keepSong(next); save(); render();
    }
  }, true);

  function show() {
    const box = el('div', { className: 'wide tkset' }, $('#view'));
    box.innerHTML = `<h2>Import a playlist</h2><textarea rows="3" placeholder="YouTube, Spotify or Deezer playlist link, Deezer profile link, several links, or one “Artist - Title” per line"></textarea><button class="bt" data-import>Import</button>${location.port === '4175' ? '<button class="bt" data-liked>Import my YouTube liked songs</button>' : ''}${location.port === '4175' ? '<button class="bt" data-mine>Choose from my YouTube playlists</button>' : ''}<p id="imp" role="status">${esc(status)}</p>${picks.map((p, n) => `<label><input type="checkbox" data-n="${n}" checked> ${esc(p.name)}</label>`).join('')}${picks.length ? '<button class="bt" data-all>Import selected</button>' : ''}`;
    box.querySelector('[data-mine]')?.addEventListener('click', e => { e.stopPropagation(); window.libraryRequest = Date.now(); say('Opening YouTube…'); });
    box.querySelector('[data-all]')?.addEventListener('click', e => {
      e.stopPropagation();
      const links = [...box.querySelectorAll('[data-n]:checked')].map(c => picks[c.dataset.n].link);
      picks = [];
      runAll(links);
    });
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
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      try {
        if (/deezer\.com\/.*profile\/|link\.deezer\.com/.test(text) && lines.length === 1 && /profile/.test(text)) await choose(text);
        else if (lines.length > 1 && lines.every(l => l.startsWith('http'))) await runAll(lines);
        else await run(text);
      } catch (err) { say(`Import failed: ${err.message}.`); }
      busy = false;
    };
  }
  const before = render;
  render = () => { before(); if (view === 'playlist' && openList === -1) show(); };
})();
