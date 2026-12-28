//! Ad blocking with Brave's engine (adblock-rust) and public filter lists, applied through WebView2.
#[cfg(any(windows, test))]
use adblock::request::Request;
use adblock::{lists::{FilterSet, ParseOptions}, Engine};
use std::{fs, path::{Path, PathBuf}, sync::{atomic::{AtomicBool, Ordering}, RwLock}, time::Duration};
use tauri::{AppHandle, Webview};

const LISTS: [(&str, &str); 3] = [
    ("easylist.txt", "https://easylist.to/easylist/easylist.txt"),
    ("easyprivacy.txt", "https://easylist.to/easylist/easyprivacy.txt"),
    ("ublock.txt", "https://ublockorigin.github.io/uAssets/filters/filters.txt"),
];
const MAX_AGE: Duration = Duration::from_secs(4 * 24 * 3600);

static ENGINE: RwLock<Option<Engine>> = RwLock::new(None);
static STARTED: AtomicBool = AtomicBool::new(false);
static YOUTUBE: AtomicBool = AtomicBool::new(false);
static SPOTIFY: AtomicBool = AtomicBool::new(false);

fn flag(service: &str) -> &'static AtomicBool {
    if service == "spotify" { &SPOTIFY } else { &YOUTUBE }
}

pub fn set(app: &AppHandle, service: &str, on: bool) {
    flag(service).store(on, Ordering::Relaxed);
    if !on || STARTED.swap(true, Ordering::SeqCst) { return }
    let Ok(dir) = crate::data_dir(app).map(|d| d.join("filters")) else { return };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // Start with the saved lists, then again if newer ones arrive.
        load(&app, dir.clone()).await;
        if refresh(&dir).await { load(&app, dir).await; }
    });
}

async fn load(app: &AppHandle, dir: PathBuf) {
    let Ok(Some(engine)) = tauri::async_runtime::spawn_blocking(move || build(&dir)).await else { return };
    if let Ok(mut slot) = ENGINE.write() { *slot = Some(engine); }
    crate::engine::apply_plugins(app);
}

/// The downloaded lists, plus your own rules from filters/my-filters.txt.
fn build(dir: &Path) -> Option<Engine> {
    let mut set = FilterSet::new(false);
    let mut any = false;
    for name in LISTS.iter().map(|l| l.0).chain(["my-filters.txt"]) {
        let Ok(text) = fs::read_to_string(dir.join(name)) else { continue };
        set.add_filter_list(text, ParseOptions::default());
        any = true;
    }
    any.then(|| Engine::new_with_filter_set(set))
}

/// Downloads lists that are missing or old. An old copy is kept unless a new one arrives.
async fn refresh(dir: &Path) -> bool {
    let Ok(http) = reqwest::Client::builder().user_agent("Tsukine").timeout(Duration::from_secs(60)).build() else { return false };
    let _ = fs::create_dir_all(dir);
    let mut changed = false;
    for (name, url) in LISTS {
        let file = dir.join(name);
        let age = fs::metadata(&file).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
        if age.is_some_and(|a| a < MAX_AGE) { continue }
        let Ok(response) = http.get(url).send().await.and_then(|r| r.error_for_status()) else { continue };
        let Ok(text) = response.text().await else { continue };
        if text.contains("\n||") && fs::write(&file, text).is_ok() { changed = true; }
    }
    changed
}

/// Page-specific elements the lists say to hide.
pub fn cosmetic(url: &str) -> Vec<String> {
    let Ok(engine) = ENGINE.read() else { return Vec::new() };
    engine.as_ref().map(|e| e.url_cosmetic_resources(url).hide_selectors.into_iter().collect()).unwrap_or_default()
}

#[cfg(any(windows, test))]
fn split(url: &str) -> (&str, &str) {
    let rest = url.split_once("://").map_or(url, |x| x.1);
    rest.split_once('/').unwrap_or((rest, ""))
}

#[cfg(any(windows, test))]
fn within(host: &str, domain: &str) -> bool {
    host == domain || host.ends_with(&format!(".{domain}"))
}

/// Used until the lists have been downloaded.
#[cfg(any(windows, test))]
fn is_ad(url: &str) -> bool {
    let (host, path) = split(url);
    ["doubleclick.net", "googlesyndication.com", "googleadservices.com"].iter().any(|d| within(host, d))
        || ((within(host, "youtube.com") || within(host, "google.com")) && ["pagead/", "api/stats/ads", "ptracking"].iter().any(|p| path.starts_with(p)))
}

/// `kind` is an Adblock request type such as "script" or "image".
#[cfg(any(windows, test))]
fn should_block(url: &str, page: &str, kind: &str) -> bool {
    // Refusing Spotify's own servers can leave its player paused for good.
    if ["spotify.com", "spotifycdn.com", "scdn.co"].iter().any(|d| within(split(url).0, d)) { return false }
    if let Some(engine) = ENGINE.read().ok().as_deref().and_then(Option::as_ref) {
        return Request::new(url, page, kind, "get").is_ok_and(|r| engine.check_network_request(&r).should_block());
    }
    is_ad(url)
}

#[cfg(windows)]
pub fn install(web: &Webview, service: &'static str) {
    use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, WebResourceRequestedEventHandler};
    use windows::core::{w, PWSTR};
    let _ = web.with_webview(move |platform| unsafe {
        let environment = platform.environment();
        let Ok(core) = platform.controller().CoreWebView2() else { return };
        let _ = core.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
        let handler = WebResourceRequestedEventHandler::create(Box::new(move |sender, args| {
            let (Some(sender), Some(args)) = (sender, args) else { return Ok(()) };
            if !flag(service).load(Ordering::Relaxed) { return Ok(()) }
            let mut context = COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL;
            args.ResourceContext(&mut context)?;
            let kind = match context {
                // Never refuse a whole page: that would break sign-in.
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT => return Ok(()),
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_SCRIPT => "script",
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_IMAGE => "image",
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_STYLESHEET => "stylesheet",
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_XML_HTTP_REQUEST | COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FETCH => "xmlhttprequest",
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_MEDIA => "media",
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FONT => "font",
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_PING => "ping",
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_WEBSOCKET => "websocket",
                _ => "other",
            };
            let (mut address, mut page) = (PWSTR::null(), PWSTR::null());
            args.Request()?.Uri(&mut address)?;
            sender.Source(&mut page)?;
            if should_block(&take_pwstr(address), &take_pwstr(page), kind) {
                args.SetResponse(&environment.CreateWebResourceResponse(None, 204, w!("No Content"), w!(""))?)?;
            }
            Ok(())
        }));
        let mut token = Default::default();
        let _ = core.add_WebResourceRequested(&handler, &mut token);
    });
}

#[cfg(not(windows))]
pub fn install(_: &Webview, _: &'static str) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_filter_lists() {
        assert!(should_block("https://googleads.g.doubleclick.net/pagead/id", "https://music.youtube.com/", "xmlhttprequest"));
        assert!(!should_block("https://music.youtube.com/youtubei/v1/player", "https://music.youtube.com/", "xmlhttprequest"));
        let dir = std::env::temp_dir().join("tsukine-filters-test");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("my-filters.txt"), "||ads.example.com^\n@@||ads.example.com/ok^\n||spclient.wg.spotify.com^\nmusic.youtube.com##.promo\n").unwrap();
        *ENGINE.write().unwrap() = build(&dir);
        let page = "https://music.youtube.com/";
        assert!(should_block("https://ads.example.com/banner.js", page, "script"));
        assert!(!should_block("https://ads.example.com/ok/x.js", page, "script"));
        assert!(!should_block("https://spclient.wg.spotify.com/ads/v1", "https://open.spotify.com/", "xmlhttprequest"));
        assert_eq!(cosmetic(page), [".promo"]);
    }
}
