// Settings carried over from earlier Tsukine versions.
(() => {
  const P = { theme: '', colors: null, daynight: false, large: false, cursor: true, petals: false, glow: false, css: '', stop: 0, blocked: '', expvol: false, fade: false, notify: false, discord: false, noauto: false, remember: false, tint: false, ytlike: false };
  try { Object.assign(P, JSON.parse(localStorage.getItem('tsukine-settings'))); } catch {}
  const KEYS = ['bg', 'surface', 'raised', 'text', 'accent'];
  const THEMES = {
    sakura: '#0e0714 #170c20 #24132f #fbe7e4 #ee8fc0', midnight: '#0b0f1a #121829 #1c2439 #e6eaf5 #8fb4ee', oled: '#000000 #0a0a0a #171717 #f2f2f2 #ee8fc0',
    graphite: '#17191a #1f2223 #2b2f30 #e8ebe9 #74b886', light: '#f7f4f8 #ffffff #eee7f0 #221a27 #a92a70', contrast: '#000000 #000000 #1c1c1c #ffffff #ffe14d',
    mono: '#090909 #0b0b0b #191919 #f4f4f4 #f4f4f4', silver: '#090909 #0e0f11 #1a1d21 #f4f4f4 #b9c3cf', violet: '#090909 #0d0c12 #1b1826 #f4f4f4 #b89aff',
  };
  const palette = n => n === 'custom' ? P.colors : THEMES[n] && Object.fromEntries(THEMES[n].split(' ').map((c, i) => [KEYS[i], c]));
  const shown = () => { const h = new Date().getHours(); return P.daynight ? (h >= 7 && h < 19 ? 'light' : 'midnight') : P.theme; };
  const current = () => palette(shown()) || palette('mono');
  const userCss = el('style', {}, document.head);
  for (let i = 0; i < 12; i++) el('i', { className: 'petal' }).style.cssText = `left:${i * 8.5}vw;animation-delay:-${(i * 2.3) % 9}s`;

  function apply() {
    const name = shown(), p = palette(name);
    body.classList.toggle('tk', !!p);
    if (p) KEYS.forEach(k => body.style.setProperty(`--t-${k}`, p[k]));
    ['large', 'petals', 'glow'].forEach(k => body.classList.toggle(k, P[k]));
    body.classList.toggle('light', name === 'light');
    userCss.textContent = P.css;
    window.noAutoplay = P.noauto;
    if (!P.tint) $('main').style.background = '';
    window.tskCursor?.(P.cursor);
    expVolume = P.expvol;
    yt.volume(+$('#vol').value);
  }
  const save = () => { try { localStorage.setItem('tsukine-settings', JSON.stringify(P)); } catch {} apply(); };

  let volumes = {};
  try { volumes = JSON.parse(localStorage.getItem('tsukine-volumes')) || {}; } catch {}
  $('#vol').addEventListener('input', () => {
    const s = tracks[cur];
    if (!P.remember || !s) return;
    volumes[s.id || s.t] = $('#vol').value;
    try { localStorage.setItem('tsukine-volumes', JSON.stringify(volumes)); } catch {}
  });
  function tint(src) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const pen = new OffscreenCanvas(1, 1).getContext('2d');
      pen.drawImage(image, 0, 0, 1, 1);
      const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
      $('main').style.background = `rgb(${r * 0.22 | 0},${g * 0.22 | 0},${b * 0.22 | 0})`;
    };
    image.src = src;
  }
  let last, left = P.stop, fade = 1;
  const check = (k, label) => `<label class="row"><input type="checkbox" data-p="${k}"${P[k] ? ' checked' : ''}> ${label}</label>`;
  function show() {
    const box = el('div', { className: 'wide tkset settings' }, $('#view')), p = current();
    box.innerHTML = `<h2>Themes</h2><div class="line">${['', ...Object.keys(THEMES), ...(P.colors ? ['custom'] : [])].map(t => `<button class="bt" data-pick="${t}" aria-pressed="${P.theme === t}">${t || 'default'}</button>`).join('')}</div>
      <div class="line">${KEYS.map(k => `<label>${k} <input type="color" data-color="${k}" value="${p[k]}"></label>`).join('')}</div>
      <textarea data-code rows="2" placeholder="Theme code"></textarea>
      <div class="line"><button class="bt" data-do="export">Export theme</button><button class="bt" data-do="import">Import theme</button><button class="bt" data-do="random">Random theme</button></div>
      ${check('daynight', 'Day and night theme')}${check('large', 'Larger text')}${check('cursor', 'Tsukine cursor')}${check('glow', 'Cover art glow')}${check('petals', 'Falling petals (uses more CPU)')}
      <h2>Playback</h2>${check('expvol', 'Exponential volume')}${check('fade', 'Fade songs in')}
      <label class="row">Stop after <select data-p="stop">${[0, 1, 3, 5, 10].map(n => `<option value="${n}"${n === P.stop ? ' selected' : ''}>${n ? n + ' songs' : 'Off'}</option>`).join('')}</select></label>
      <label>Never play these artists, one per line<textarea data-p="blocked" rows="4">${esc(P.blocked)}</textarea></label>
<h2>Plugins</h2>${check('noauto', 'Don’t autoplay the next song')}${check('remember', 'Remember volume for each song')}${check('tint', 'Album colours')}<h2>Desktop</h2>${check('notify', 'Notify on each new song')}${check('discord', 'Discord status')}${check('ytlike', 'When I ♡ a song, like it on YouTube too')}<p>Ctrl+Alt+Space plays or pauses, Ctrl+Alt+arrows skip, Ctrl+Alt+M opens or closes the mini player. The tray icon has the same controls.</p>
      <h2>Custom CSS</h2><p>Only paste CSS from people you trust.</p><textarea data-p="css" rows="5">${esc(P.css)}</textarea>
      <h2>Privacy and about</h2><p>Tsukine 1.2.0. Your library and history stay on this PC. YouTube gets your searches and plays; LRCLIB, SponsorBlock and ListenBrainz get song details only when used.</p>`;
    let card;
    [...box.children].forEach(n => { if (n.tagName === 'H2' || !card) card = el('section', {}, box); card.append(n); });
    box.onclick = e => {
      e.stopPropagation();
      const d = e.target.dataset, code = box.querySelector('[data-code]');
      if ('pick' in d) P.theme = d.pick;
      else if (d.do === 'export') { code.value = JSON.stringify(current()); navigator.clipboard.writeText(code.value).catch(() => {}); return; }
      else if (d.do === 'import') {
        try {
          const c = JSON.parse(code.value);
          if (!KEYS.every(k => /^#[0-9a-f]{6}$/i.test(c[k]))) throw 0;
          P.colors = c; P.theme = 'custom';
        } catch { code.value = ''; code.placeholder = 'That isn’t a Tsukine theme code.'; return; }
      } else if (d.do === 'random') {
        const h = Math.random() * 360;
        const hex = (turn, s, l) => '#' + [0, 8, 4].map(n => { const k = (n + (h + turn) / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join('');
        P.colors = { bg: hex(0, .3, .08), surface: hex(0, .28, .12), raised: hex(0, .26, .17), text: hex(0, .3, .93), accent: hex(40, .8, .7) };
        P.theme = 'custom';
      } else return;
      P.daynight = false; save(); render();
    };
    box.onchange = e => {
      e.stopPropagation();
      const t = e.target, k = t.dataset.p;
      if (t.dataset.color) { P.colors = { ...current(), [t.dataset.color]: t.value }; P.theme = 'custom'; P.daynight = false; }
      else if (k) P[k] = t.type === 'checkbox' ? t.checked : k === 'stop' ? +t.value : t.value;
      else return;
      if (k === 'stop') { left = P.stop; last = playing ? tracks[cur] : undefined; }
      save();
    };
  }
  const before = render;
  render = () => { before(); if (view === 'settings') show(); };

  setInterval(() => {
    if (!playing) return;
    const s = tracks[cur], artist = s.a.toLowerCase();
    const blocked = P.blocked.toLowerCase().split('\n').map(a => a.trim()).filter(Boolean);
    if ([artist, ...artist.split(/\s*[,&]\s*/)].some(a => blocked.includes(a))) return skip(1);
    if (s !== last) {
      const counted = last && left;
      last = s; fade = P.fade ? 0 : 1;
      const known = volumes[s.id || s.t];
      if (P.remember && known !== undefined) { $('#vol').value = known; $('#vol').dispatchEvent(new Event('input')); }
      if (P.tint && s.img) tint(s.img);
      if (counted && --left === 0) { P.stop = 0; save(); pause(); return; }
    }
    if (fade < 1) { fade = Math.min(1, fade + 0.25); yt.volume($('#vol').value * fade); }
  }, 500);
  setInterval(() => { if (P.daynight) apply(); }, 60000);
  apply();

  // The desktop shell reads what is playing from the page title.
  let likedBefore = new Set(S.liked), seq = 0;
  const pending = [];
  if (location.port === '4175') setInterval(() => {
    const now = new Set(S.liked);
    const changed = [...[...now].filter(t => !likedBefore.has(t)).map(t => [t, true]), ...[...likedBefore].filter(t => !now.has(t)).map(t => [t, false])];
    likedBefore = now;
    // Bulk changes come from imports, which YouTube already knows about.
    if (P.ytlike && changed.length <= 3) changed.forEach(([t, on]) => { const id = tracks.find(s => s.t === t)?.id; if (id) pending.push([Date.now() + seq++, id, on]); });
    const rate = pending.shift();
    const s = tracks[cur], next = JSON.stringify({ t: s?.t, a: s?.a, playing, notify: P.notify, discord: P.discord, liked: window.likedRequest || 0, update: window.updateRequest || 0, library: window.libraryRequest || 0, rate });
    if (next !== document.title) document.title = next;
  }, 1000);
})();
