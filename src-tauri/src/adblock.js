// Strips ads inside the page. `initial` says whether blocking is on at launch; window.tskAds changes it live.
const youtube = location.hostname === "music.youtube.com", spotify = location.hostname === "open.spotify.com";
if (window.top !== window || !(youtube || spotify)) return;
let on = false, hooked = false;
const muted = [], media = new Set();
if (spotify) {
  // Spotify's audio elements are never put on the page, so note them as they start.
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) { media.add(this); return play.apply(this, args); };
}
const AD_KEYS = ["adPlacements", "playerAds", "adSlots", "adBreakHeartbeatParams"];
const prune = data => {
  if (on && data && typeof data === "object")
    for (const part of [data, data.playerResponse]) if (part) for (const key of AD_KEYS) delete part[key];
  return data;
};
const AD_URL = /doubleclick\.net|googlesyndication\.com|googleadservices\.com|\/pagead\/|\/api\/stats\/ads|\/ptracking/;
const blocked = url => on && AD_URL.test(String(url));
const hook = () => {
  if (hooked) return;
  hooked = true;
  if (youtube) {
    const parse = JSON.parse, json = Response.prototype.json;
    JSON.parse = function (...args) { return prune(parse.apply(this, args)); };
    Response.prototype.json = function () { return json.call(this).then(prune); };
    let first = window.ytInitialPlayerResponse;
    Object.defineProperty(window, "ytInitialPlayerResponse", { configurable: true, get: () => first, set: value => { first = prune(value); } });
  }
  const request = window.fetch, open = XMLHttpRequest.prototype.open, beacon = navigator.sendBeacon?.bind(navigator);
  window.fetch = function (input, init) {
    return blocked(input?.url ?? input) ? Promise.resolve(new Response(null, { status: 204 })) : request.call(this, input, init);
  };
  XMLHttpRequest.prototype.open = function (method, url, ...rest) { return open.call(this, method, blocked(url) ? "data:," : url, ...rest); };
  if (beacon) navigator.sendBeacon = (url, data) => blocked(url) || beacon(url, data);
};
const hide = new CSSStyleSheet();
hide.replaceSync((youtube
  ? "ytmusic-mealbar-promo-renderer, ytmusic-statement-banner-renderer, .video-ads, .ytp-ad-module, ytd-ad-slot-renderer"
  : '[data-testid="ad-companion-card"], [data-testid="leaderboard-ad-container"], [data-testid="video-player-ad"]') + " { display: none !important }");
const listed = new CSSStyleSheet();
window.tskAds = value => {
  on = value;
  if (on) hook();
  const others = [...document.adoptedStyleSheets].filter(s => s !== hide && s !== listed);
  document.adoptedStyleSheets = on ? [...others, hide, listed] : others;
};
// Selectors from the filter lists, one rule each so a bad one can't spoil the rest.
window.tskCosmetic = selectors => {
  while (listed.cssRules.length) listed.deleteRule(0);
  for (const selector of selectors) {
    try { listed.insertRule(`${selector} { display: none !important }`); } catch {}
  }
};
// Anything that still gets through: mute it, and on YouTube jump to its end.
setInterval(() => {
  const playing = on && (youtube
    ? document.querySelector("#movie_player")?.classList.contains("ad-showing")
    : !!document.querySelector('[data-testid="context-item-info-ad-subtitle"], [data-testid="ad-link"]'));
  if (!playing) {
    while (muted.length) muted.pop().muted = false;
    return;
  }
  for (const element of youtube ? document.querySelectorAll("video") : media) {
    if (!element.muted) { element.muted = true; muted.push(element); }
    // Seeking Spotify's audio can stall its player, so it is only muted.
    if (youtube && Number.isFinite(element.duration)) element.currentTime = element.duration;
  }
  document.querySelector(".ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button")?.click();
}, 300);
window.tskAds(initial);
