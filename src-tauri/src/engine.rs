use crate::presence::Presence;
use std::path::Path;
use std::sync::{atomic::{AtomicBool, AtomicUsize, Ordering}, Mutex};
use tauri::{webview::{PageLoadEvent, WebviewBuilder}, AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Webview, WebviewUrl};

pub const PROVIDERS: [(&str, &str); 2] = [("ytmusic", "https://music.youtube.com"), ("spotify", "https://open.spotify.com")];
// Must match the header height in style.css.
const TOP: f64 = 44.0;
const GAP: f64 = 8.0;

// Whether the current page wants a player on screen, which service is shown, and which was last heard.
static WANTED: AtomicBool = AtomicBool::new(false);
static CURRENT: AtomicUsize = AtomicUsize::new(0);
static PLAYING: AtomicUsize = AtomicUsize::new(usize::MAX);

pub fn all(app: &AppHandle) -> Vec<Webview> {
    PROVIDERS.iter().filter_map(|p| app.get_webview(p.0)).collect()
}

pub fn current(app: &AppHandle) -> Option<Webview> {
    app.get_webview(PROVIDERS[CURRENT.load(Ordering::Relaxed)].0)
}

/// Where playback controls go: the service last heard, else the one on screen.
pub fn player(app: &AppHandle) -> Option<Webview> {
    PROVIDERS.get(PLAYING.load(Ordering::Relaxed)).and_then(|p| app.get_webview(p.0)).or_else(|| current(app))
}

/// Hidden, not closed, so music keeps playing. In the tray nothing is drawn.
pub fn set_in_tray(app: &AppHandle, in_tray: bool) {
    let shown = PROVIDERS[CURRENT.load(Ordering::Relaxed)].0;
    for web in all(app) {
        let visible = !in_tray && WANTED.load(Ordering::Relaxed) && web.label() == shown;
        let _ = if visible { web.show() } else { web.hide() };
    }
}

pub fn show(app: &AppHandle, visible: bool, data: &Path, name: &str) -> Result<(), String> {
    let index = PROVIDERS.iter().position(|p| p.0 == name).ok_or("Unknown service")?;
    // Set before any slow work, so the latest request wins while a player is still starting.
    WANTED.store(visible, Ordering::Relaxed);
    CURRENT.store(index, Ordering::Relaxed);
    static CREATING: Mutex<()> = Mutex::new(());
    let _guard = CREATING.lock().map_err(|e| e.to_string())?;
    if app.get_webview(name).is_none() {
        create(app, data, index)?;
    }
    layout(app);
    set_in_tray(app, false);
    Ok(())
}

fn create(app: &AppHandle, data: &Path, index: usize) -> Result<(), String> {
    let (name, url) = PROVIDERS[index];
    let window = app.get_window("main").ok_or("Main window not found")?;
    let url = url.parse().map_err(|_| "Invalid address")?;
    // Parsed and re-serialised so the files cannot inject code.
    let enabled = enabled_plugins(data);
    let mut builder = WebviewBuilder::new(name, WebviewUrl::External(url))
        .data_directory(data.join("profiles").join(name))
        .initialization_script(include_str!("frame.js"))
        .on_page_load(|web, page| {
            // The launch script holds the plugins from startup; bring a new page up to date.
            if page.event() == PageLoadEvent::Finished {
                apply_plugins(web.app_handle());
            }
        })
        .on_document_title_changed(move |w, title| title_changed(&w, index, title));
    if name == "ytmusic" {
        let on = serde_json::to_string(&enabled).map_err(|e| e.to_string())?;
        let css = std::fs::read_to_string(data.join("config/custom.css")).unwrap_or_default();
        let css = serde_json::to_string(&css).map_err(|e| e.to_string())?;
        builder = builder
            .initialization_script(format!("(() => {{ const on = {on};\nconst css = {css};\n{}\n}})();", include_str!("plugins.js")))
            .initialization_script(format!("(() => {{\n{}\n}})();", include_str!("panel.js")));
    } else {
        builder = builder.initialization_script(include_str!("spotify.js"));
    }
    let ads = enabled.iter().any(|p| p == adblock_id(name));
    crate::adblock::set(app, name, ads);
    builder = builder.initialization_script(format!("(() => {{ const initial = {ads};\n{}\n}})();", include_str!("adblock.js")));
    let web = window
        .add_child(builder, LogicalPosition::new(GAP, TOP), LogicalSize::new(1.0, 1.0))
        .map_err(|e| format!("Could not start WebView2: {e}"))?;
    crate::adblock::install(&web, name);
    if let Some(zoom) = saved_zoom(data) {
        let _ = web.set_zoom(f64::from(zoom) / 100.0);
    }
    Ok(())
}

fn title_changed(web: &Webview, index: usize, title: String) {
    let app = web.app_handle();
    if let Some(command) = title.strip_prefix("tskp|") {
        // Only the real site may ask for this.
        if command.starts_with("open|") && web.url().is_ok_and(|u| u.host_str() == Some("music.youtube.com")) {
            crate::menu::open_page(app, "plugins");
        }
        return;
    }
    let Some(playing) = crate::presence::is_playing(&title) else { return };
    let active = PLAYING.load(Ordering::Relaxed);
    if playing && active != index {
        // One service at a time.
        PLAYING.store(index, Ordering::Relaxed);
        for other in all(app).into_iter().filter(|w| w.label() != web.label()) {
            let _ = other.eval("window.tskPause?.()");
        }
    } else if !playing && active < PROVIDERS.len() && active != index {
        return; // a paused page must not replace what the other one plays
    }
    let Some(track) = web.state::<Presence>().title(title) else { return };
    if let Ok(data) = crate::data_dir(app) {
        crate::history::add(&data, &track.title, &track.artist, &track.url);
    }
    let now = format!("{} — {}", track.title, track.artist);
    if let Some(main) = app.get_window("main") { let _ = main.set_title(&now); }
    if let Some(tray) = app.tray_by_id("tray") {
        let _ = tray.set_tooltip(Some(now.chars().take(120).collect::<String>()));
    }
    let notify = crate::data_dir(app).is_ok_and(|d| enabled_plugins(&d).iter().any(|p| p == "notify"));
    if notify && !AWAKE.load(Ordering::Relaxed) {
        crate::notify::song(&track.title, &track.artist);
    }
}

pub fn enabled_plugins(data: &Path) -> Vec<String> {
    std::fs::read_to_string(data.join("config/plugins.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn saved_zoom(data: &Path) -> Option<i32> {
    let zoom: i32 = std::fs::read_to_string(data.join("config/zoom")).ok()?.parse().ok()?;
    Some(zoom.clamp(50, 200))
}

/// Sends the saved plugin list to the open page, so changes apply at once.
pub fn apply_plugins(app: &AppHandle) {
    let _ = app.emit_to("main", "plugins-changed", ());
    let Ok(data) = crate::data_dir(app) else { return };
    let enabled = enabled_plugins(&data);
    for web in all(app) {
        let ads = enabled.iter().any(|p| p == adblock_id(web.label()));
        crate::adblock::set(app, web.label(), ads);
        let _ = web.eval(&format!("window.tskAds?.({ads})"));
        if let (true, Ok(url)) = (ads, web.url()) {
            if let Ok(list) = serde_json::to_string(&crate::adblock::cosmetic(url.as_str())) {
                let _ = web.eval(&format!("window.tskCosmetic?.({list})"));
            }
        }
    }
    if let (Some(web), Ok(list)) = (app.get_webview("ytmusic"), serde_json::to_string(&enabled)) {
        let _ = web.eval(&format!("window.tskSet?.({list})"));
    }
}

fn adblock_id(service: &str) -> &'static str {
    if service == "spotify" { "adblock-spotify" } else { "adblock" }
}

static AWAKE: AtomicBool = AtomicBool::new(true);

/// Pauses Tsukine's animations while the window is minimised or in the background.
pub fn set_awake(app: &AppHandle, awake: bool) {
    AWAKE.store(awake, Ordering::Relaxed);
    for web in all(app) {
        let _ = web.eval(&format!("window.tskAwake?.({awake})"));
    }
    let _ = app.emit_to("main", "awake", awake);
}

pub fn layout(app: &AppHandle) {
    let Some(window) = app.get_window("main") else { return };
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else { return };
    let size = size.to_logical::<f64>(scale);
    for web in all(app) {
        let _ = web.set_position(LogicalPosition::new(GAP, TOP));
        let _ = web.set_size(LogicalSize::new((size.width - 2.0 * GAP).max(1.0), (size.height - TOP - GAP).max(1.0)));
    }
}
