// Lyrics, history, SponsorBlock, ListenBrainz, sleep timer, speed and resume.
(() => {
  let X = { history: [], sponsor: false, token: '', rate: 1, last: '' };
  try { Object.assign(X, JSON.parse(localStorage.getItem('tsukine-extras'))); } catch {}
  const keep = () => { try { localStorage.setItem('tsukine-extras', JSON.stringify(X)); } catch {} };
  const box = el('aside', { id: 'xp', hidden: true });
  const opener = el('button', { className: 'bt', textContent: 'More' }, $('footer .side'));
  let tab = 'lyrics', song, lines = [], cuts = [], note = 'Play a song to see lyrics.', played = 0, sent = false, sleepAt = 0, at = -1, resume = X.last;

  const views = {
    lyrics: () => lines.length ? lines.map(l => `<p data-t="${l.t ?? ''}">${esc(l.text) || '♪'}</p>`).join('') : `<p>${note}</p>`,
    history: () => {
      const best = key => Object.entries(X.history.reduce((n, h) => (n[key(h)] = (n[key(h)] || 0) + 1, n), {})).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, n]) => `${esc(a)} (${n})`).join(', ');
      const days = new Set(X.history.map(h => new Date(h.at || 0).toDateString()));
      let streak = 0;
      for (const d = new Date(); days.has(d.toDateString()); d.setDate(d.getDate() - 1)) streak++;
      return `<p>Top artists: ${best(h => h.a) || 'none yet'}</p><p>Top songs: ${best(h => h.t) || 'none yet'}</p><p>Listening streak: ${streak} day(s)</p><button class="bt" data-copy="1">Copy history</button><button class="bt" data-clear="1">Clear history</button>` +
        X.history.slice(0, 100).map(h => `<button class="row" data-id="${esc(h.id || h.t)}">${esc(h.t)} · ${esc(h.a)}</button>`).join('');
    },
    extras: () => `<label><input type="checkbox" data-x="sponsor"${X.sponsor ? ' checked' : ''}> Skip non-music parts (SponsorBlock)</label>
      <label>Sleep timer <select data-x="sleep">${[0, 15, 30, 60].map(m => `<option value="${m}">${m ? m + ' min' : 'Off'}</option>`).join('')}</select></label>
      <label>Speed <select data-x="rate">${[0.75, 1, 1.25, 1.5].map(r => `<option${r === X.rate ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
      <label>ListenBrainz token <input type="password" data-x="token" value="${esc(X.token)}"></label>`,
  };
  const paintPanel = () => {
    at = -1;
    if (!box.hidden) box.innerHTML = `<div class="line">${Object.keys(views).map(t => `<button class="bt" data-tab="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>${views[tab]()}`;
  };

  async function change(s) {
    song = s; played = 0; sent = false; lines = []; cuts = []; note = 'Searching for lyrics…';
    X.history = [{ t: s.t, a: s.a, id: s.id, at: Date.now() }, ...X.history].slice(0, 500);
    X.last = s.id || ''; keep(); paintPanel();
    if (X.sponsor && s.id) fetch(`https://sponsor.ajay.app/api/skipSegments?videoID=${s.id}&category=music_offtopic`)
      .then(r => r.ok ? r.json() : []).then(list => { if (song === s) cuts = list.map(c => c.segment); }).catch(() => {});
    let list = [];
    try {
      const q = new URLSearchParams({ track_name: s.t.replace(/\s*[([].*$/, ''), artist_name: s.a.split(/,| & /)[0] });
      list = await (await fetch(`https://lrclib.net/api/search?${q}`)).json();
    } catch {}
    if (song !== s) return;
    const hit = list.find(l => l.syncedLyrics && Math.abs(l.duration - s.dur) < 5) || list.find(l => l.plainLyrics);
    lines = hit?.syncedLyrics && Math.abs(hit.duration - s.dur) < 5
      ? hit.syncedLyrics.split('\n').map(x => x.match(/^\[(\d+):([\d.]+)\]\s*(.*)/)).filter(Boolean).map(m => ({ t: +m[1] * 60 + +m[2], text: m[3] }))
      : (hit?.plainLyrics || '').split('\n').filter(Boolean).map(text => ({ text }));
    note = 'No lyrics found.'; paintPanel();
  }

  setInterval(() => {
    if (resume && cur < 0) {
      const i = tracks.findIndex(t => t.id === resume);
      if (i >= 0) { cur = i; resume = ''; showNow(); ui(); }
    }
    if (sleepAt && Date.now() >= sleepAt) { sleepAt = 0; if (playing) pause(); }
    if (!playing) return;
    resume = '';
    const s = tracks[cur];
    if (s !== song) change(s);
    const p = pos(), cut = cuts.find(([a, b]) => p >= a && p < b - 1);
    if (cut) { off = cut[1]; begin(); return; }
    if (s.id) yt.rate(X.rate);
    played += 0.5;
    if (!sent && X.token && s.dur > 30 && played >= Math.min(s.dur / 2, 240)) {
      sent = true;
      fetch('https://api.listenbrainz.org/1/submit-listens', {
        method: 'POST',
        headers: { Authorization: `Token ${X.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ listen_type: 'single', payload: [{ listened_at: Math.floor(Date.now() / 1000), track_metadata: { artist_name: s.a, track_name: s.t } }] }),
      }).catch(() => {});
    }
    if (box.hidden || tab !== 'lyrics') return;
    const i = lines.findLastIndex(l => l.t <= p);
    if (i === at) return;
    at = i;
    const rows = box.querySelectorAll('p');
    rows.forEach((r, n) => r.classList.toggle('on', n === i));
    rows[i]?.scrollIntoView({ block: 'center' });
  }, 500);

  addEventListener('keydown', e => {
    const step = e.key === ']' ? 0.25 : e.key === '[' ? -0.25 : 0;
    if (step && !e.target.matches('input, textarea')) { X.rate = Math.min(1.5, Math.max(0.75, X.rate + step)); keep(); paintPanel(); }
  });
  opener.onclick = () => { box.hidden = !box.hidden; paintPanel(); };
  box.onclick = e => {
    const d = e.target.dataset;
    if (d.tab) { tab = d.tab; paintPanel(); }
    else if (d.copy) navigator.clipboard.writeText(JSON.stringify(X.history)).catch(() => {});
    else if (d.clear) { X.history = []; keep(); paintPanel(); }
    else if (d.id) { const i = tracks.findIndex(t => (t.id || t.t) === d.id); if (i >= 0) play(i); }
    else if (d.t) { off = +d.t; if (playing) begin(); }
  };
  box.onchange = e => {
    const k = e.target.dataset.x, v = e.target.value;
    if (k === 'sleep') sleepAt = +v ? Date.now() + v * 60000 : 0;
    else if (k) X[k] = k === 'sponsor' ? e.target.checked : k === 'rate' ? +v : v.trim();
    keep();
  };
})();
