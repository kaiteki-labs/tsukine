//! Network-level ad blocking through WebView2's WebResourceRequested.
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Webview;

static YOUTUBE: AtomicBool = AtomicBool::new(false);
static SPOTIFY: AtomicBool = AtomicBool::new(false);

fn flag(service: &str) -> &'static AtomicBool {
    if service == "spotify" { &SPOTIFY } else { &YOUTUBE }
}

pub fn set(service: &str, on: bool) {
    flag(service).store(on, Ordering::Relaxed);
}

/// Advertising and ad-tracking addresses only. Spotify's own ad service is left alone:
/// blocking it can leave the player paused for good.
#[cfg(any(windows, test))]
fn is_ad(url: &str) -> bool {
    let rest = url.split_once("://").map_or(url, |x| x.1);
    let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
    let within = |domain: &str| host == domain || host.ends_with(&format!(".{domain}"));
    ["doubleclick.net", "googlesyndication.com", "googleadservices.com"].iter().any(|d| within(d))
        || ((within("youtube.com") || within("google.com")) && ["pagead/", "api/stats/ads", "ptracking"].iter().any(|p| path.starts_with(p)))
}

#[cfg(windows)]
pub fn install(web: &Webview, service: &'static str) {
    use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, WebResourceRequestedEventHandler};
    use windows::core::{w, HSTRING, PWSTR};
    const FILTERS: [&str; 6] = [
        "*://*.doubleclick.net/*", "*://*.googlesyndication.com/*", "*://*.googleadservices.com/*",
        "*://*.youtube.com/pagead/*", "*://*.youtube.com/api/stats/ads*", "*://*.youtube.com/ptracking*",
    ];
    let _ = web.with_webview(move |platform| unsafe {
        let environment = platform.environment();
        let Ok(core) = platform.controller().CoreWebView2() else { return };
        for filter in FILTERS {
            let _ = core.AddWebResourceRequestedFilter(&HSTRING::from(filter), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
        }
        let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            if !flag(service).load(Ordering::Relaxed) {
                return Ok(());
            }
            // This event also fires for other filters on the page, so check the address itself.
            let mut address = PWSTR::null();
            args.Request()?.Uri(&mut address)?;
            if is_ad(&take_pwstr(address)) {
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
    #[test]
    fn blocks_ad_addresses_only() {
        use super::is_ad;
        assert!(is_ad("https://googleads.g.doubleclick.net/pagead/id"));
        assert!(is_ad("https://music.youtube.com/api/stats/ads?x=1"));
        assert!(!is_ad("https://music.youtube.com/youtubei/v1/player"));
        assert!(!is_ad("http://ipc.localhost/plugin"));
        assert!(!is_ad("https://example.com/?u=doubleclick.net"));
    }
}
