#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[path = "../../indexer/src/main.rs"]
mod indexer;

use discord_rich_presence::{activity::{Activity, ActivityType}, DiscordIpc, DiscordIpcClient};
use serde_json::Value;
use sha1::{Digest, Sha1};
use std::sync::{atomic::{AtomicU64, Ordering}, mpsc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{menu::{Menu, MenuItem}, tray::TrayIconBuilder, AppHandle, LogicalSize, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_updater::UpdaterExt;

// Every window must use the same arguments, or WebView2 refuses to open a second one.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

// The Google sign-in lives in the app's web profile, as in a browser.
fn session(window: &WebviewWindow) -> Option<(String, String)> {
    let cookies = window.cookies_for_url("https://music.youtube.com".parse().ok()?).ok()?;
    let id = cookies.iter().find(|c| c.name() == "SAPISID" || c.name() == "__Secure-3PAPISID")?;
    let time = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
    let hash: String = Sha1::digest(format!("{time} {} https://music.youtube.com", id.value()))
        .iter().map(|b| format!("{b:02x}")).collect();
    let cookie = cookies.iter().map(|c| format!("{}={}", c.name(), c.value())).collect::<Vec<_>>().join("; ");
    Some((cookie, format!("SAPISIDHASH {time}_{hash}")))
}

// Returns the session, opening Google's sign-in window first when needed.
fn signed_in(app: &AppHandle) -> Option<(String, String)> {
    if let Some(found) = session(&app.get_webview_window("main")?) { return Some(found); }
    if app.get_webview_window("login").is_some() { return None; }
    let start = "https://accounts.google.com/ServiceLogin?continue=https://music.youtube.com".parse().ok()?;
    let window = WebviewWindowBuilder::new(app, "login", WebviewUrl::External(start))
        .title("Sign in to YouTube")
        .inner_size(520.0, 720.0)
        .additional_browser_args(BROWSER_ARGS)
        .build().ok()?;
    for _ in 0..600 {
        std::thread::sleep(Duration::from_secs(1));
        app.get_webview_window("login")?;
        if let Some(found) = session(&window) {
            let _ = window.close();
            return Some(found);
        }
    }
    None
}

// On its own thread, because reading cookies inside an event handler freezes Windows.
fn account(app: AppHandle, then: Option<&'static str>, like: Option<(String, bool)>) {
    std::thread::spawn(move || {
        let Some(found) = signed_in(&app) else { return };
        if let (Some((id, on)), Ok(http)) = (like, reqwest::blocking::Client::builder().user_agent("Mozilla/5.0").build()) {
            if !indexer::import::rate(&http, &found, &id, on) {
                let _ = app.notification().builder().title("Tsukine").body("YouTube did not accept the like.").show();
            }
        }
        *indexer::import::ACCOUNT.lock().unwrap() = Some(found);
        if let (Some(js), Some(main)) = (then, app.get_webview_window("main")) { let _ = main.eval(js); }
    });
}

// Without `install` this only tells the page about a new version; with it, updates and restarts.
fn update(app: AppHandle, install: bool) {
    std::thread::spawn(move || {
        if !install { std::thread::sleep(Duration::from_secs(8)); }
        tauri::async_runtime::block_on(async {
            let Ok(updater) = app.updater() else { return };
            let Ok(Some(found)) = updater.check().await else { return };
            let Some(page) = app.get_webview_window("main") else { return };
            if !install { let _ = page.eval(&format!("tsukineUpdate({:?})", found.version)); return; }
            match found.download_and_install(|_, _| {}, || {}).await {
                Ok(()) => app.restart(),
                Err(_) => { let _ = page.eval("tsukineUpdate('failed')"); }
            }
        });
    });
}

// Discord runs on its own thread, so a slow or closed Discord never stalls the window.
fn discord() -> mpsc::Sender<Option<(String, String)>> {
    let (send, receive) = mpsc::channel::<Option<(String, String)>>();
    std::thread::spawn(move || {
        let mut client: Option<DiscordIpcClient> = None;
        for song in receive {
            let Some((title, artist)) = song else {
                if let Some(mut c) = client.take() { let _ = c.clear_activity(); let _ = c.close(); }
                continue;
            };
            if client.is_none() {
                let mut c = DiscordIpcClient::new("1585420044857376810");
                if c.connect().is_err() { continue; }
                client = Some(c);
            }
            let activity = Activity::new().activity_type(ActivityType::Listening).details(title.as_str()).state(artist.as_str());
            if client.as_mut().is_some_and(|c| c.set_activity(activity).is_err()) { client = None; }
        }
    });
    send
}

// Tray items and shortcuts are named after what they run in the page.
fn act(app: &AppHandle, action: &str) {
    let Some(w) = app.get_webview_window("main") else { return };
    match action {
        "quit" => app.exit(0),
        "mini" => {
            let on = !w.is_always_on_top().unwrap_or(false);
            let (min, size) = if on { ((480.0, 190.0), (480.0, 190.0)) } else { ((720.0, 500.0), (1280.0, 800.0)) };
            let _ = w.unmaximize();
            let _ = w.set_min_size(Some(LogicalSize::new(min.0, min.1)));
            let _ = w.set_size(LogicalSize::new(size.0, size.1));
            let _ = w.set_always_on_top(on);
            let _ = w.eval(&format!("document.body.classList.toggle('mini', {on})"));
            let _ = w.set_focus();
        }
        js => { let _ = w.eval(js); }
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let data = app.path().app_data_dir()?; // index.json is kept here
            std::fs::create_dir_all(&data)?;
            std::env::set_current_dir(&data)?;
            // Fails if Tsukine is already running.
            let server = tiny_http::Server::http("127.0.0.1:4175").map_err(|e| e.to_string())?;
            std::thread::spawn(move || indexer::serve(server));

            let talk = discord();
            let last = Mutex::new(String::new());
            let asked = AtomicU64::new(0);
            let updating = AtomicU64::new(0);
            let (listed, rated) = (AtomicU64::new(0), AtomicU64::new(0));
            update(app.handle().clone(), false);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External("http://localhost:4175".parse()?))
                .title("Tsukine")
                .inner_size(1280.0, 800.0)
                .min_inner_size(720.0, 500.0)
                .additional_browser_args(BROWSER_ARGS)
                // The page reports what is playing as JSON in its title.
                .on_document_title_changed(move |window, title| {
                    let Ok(s) = serde_json::from_str::<Value>(&title) else { return };
                    let song = (s["t"].as_str().unwrap_or("").to_string(), s["a"].as_str().unwrap_or("").to_string());
                    let playing = s["playing"] == true && !song.0.is_empty();
                    let _ = window.set_title(&if playing { format!("{} · {}", song.0, song.1) } else { "Tsukine".to_string() });
                    let _ = talk.send((playing && s["discord"] == true).then(|| song.clone()));
                    let liked = s["liked"].as_u64().unwrap_or(0);
                    if liked != 0 && liked != asked.swap(liked, Ordering::Relaxed) { account(window.app_handle().clone(), Some("tsukineLiked()"), None); }
                    let library = s["library"].as_u64().unwrap_or(0);
                    if library != 0 && library != listed.swap(library, Ordering::Relaxed) { account(window.app_handle().clone(), Some("tsukinePlaylists()"), None); }
                    if let (Some(n), Some(id), Some(on)) = (s["rate"][0].as_u64(), s["rate"][1].as_str(), s["rate"][2].as_bool()) {
                        if n != rated.swap(n, Ordering::Relaxed) { account(window.app_handle().clone(), None, Some((id.to_string(), on))); }
                    }
                    let wanted = s["update"].as_u64().unwrap_or(0);
                    if wanted != 0 && wanted != updating.swap(wanted, Ordering::Relaxed) { update(window.app_handle().clone(), true); }
                    let mut last = last.lock().unwrap();
                    if playing && *last != song.0 {
                        *last = song.0.clone();
                        if s["notify"] == true && !window.is_focused().unwrap_or(true) {
                            let _ = window.app_handle().notification().builder().title(&song.0).body(&song.1).show();
                        }
                    }
                })
                .build()?;

            let menu = Menu::new(app)?;
            for (id, name) in [("toggle()", "Play / pause"), ("skip(1)", "Next"), ("skip(-1)", "Previous"), ("mini", "Mini player"), ("quit", "Quit")] {
                menu.append(&MenuItem::with_id(app, id, name, true, None::<&str>)?)?;
            }
            let mut tray = TrayIconBuilder::new().menu(&menu).tooltip("Tsukine").on_menu_event(|app, e| act(app, e.id().as_ref()));
            if let Some(icon) = app.default_window_icon() { tray = tray.icon(icon.clone()); }
            tray.build(app)?;

            for (keys, action) in [("ctrl+alt+space", "toggle()"), ("ctrl+alt+right", "skip(1)"), ("ctrl+alt+left", "skip(-1)"), ("ctrl+alt+m", "mini")] {
                // A shortcut another program already holds is skipped.
                let _ = app.global_shortcut().on_shortcut(keys, move |app, _, event| {
                    if event.state() == ShortcutState::Pressed { act(app, action) }
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Tsukine could not start");
}
