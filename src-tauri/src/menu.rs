//! Native menus (title bar and tray). Native ones draw above the embedded site.
use crate::{engine, mini};
use tauri_plugin_autostart::ManagerExt;
use std::fs;
use tauri::{menu::{CheckMenuItem, MenuEvent, MenuItem, PredefinedMenuItem, Submenu}, tray::TrayIconBuilder, AppHandle, Emitter, Manager, Wry};

pub const PLUGINS: [(&str, &str); 23] = [("adblock", "Block ads on YouTube Music"), ("adblock-spotify", "Block ads on Spotify"), 
    ("resume", "Resume last song on launch"), ("visualizer", "Audio visualiser"), ("petals", "Falling sakura petals"), ("glow", "Cover art glow"), ("theme", "Sakura theme"), ("speed", "Playback speed with [ and ]"), ("stillthere", "Dismiss “Are you still there?”"),
    ("disliked", "Skip disliked songs"), ("volume", "Exponential volume slider"), ("compressor", "Audio compressor"),
    ("bass", "Bass boost"), ("vocal", "Vocal boost"), ("treble", "Treble boost"), ("noautoplay", "Don’t start playing on launch"),
    ("pip", "Picture-in-picture with \\"), ("notify", "Notify on song change"), ("lowfx", "Performance mode (no animations)"),
    ("sponsor", "SponsorBlock: skip non-music parts"), ("silence", "Skip silence"), ("fade", "Fade between songs"), ("colors", "Album colours"),
];

const GROUPS: [(&str, &[&str]); 6] = [
    ("Ad blocking", &["adblock", "adblock-spotify"]),
    ("Playback", &["resume", "noautoplay", "disliked", "stillthere", "speed", "sponsor", "silence"]),
    ("Audio", &["volume", "compressor", "bass", "vocal", "treble", "fade"]),
    ("Visuals", &["visualizer", "petals", "glow"]),
    ("Appearance", &["theme", "colors", "lowfx"]),
    ("Extras", &["pip", "notify"]),
];

type Entry<'a> = (&'a str, &'a str, &'a str); // id, label, shortcut

fn add(app: &AppHandle, menu: &Submenu<Wry>, entries: &[Entry]) -> tauri::Result<()> {
    for (id, text, keys) in entries {
        if id.is_empty() {
            menu.append(&PredefinedMenuItem::separator(app)?)?;
        } else {
            // A shortcut the menu can't display must not stop the menu from opening.
            let item = MenuItem::with_id(app, *id, *text, true, (!keys.is_empty()).then_some(*keys))
                .or_else(|_| MenuItem::with_id(app, *id, *text, true, None::<&str>))?;
            menu.append(&item)?;
        }
    }
    Ok(())
}

fn check(app: &AppHandle, menu: &Submenu<Wry>, id: &str, text: &str, on: bool) -> tauri::Result<()> {
    menu.append(&CheckMenuItem::with_id(app, id, text, true, on, None::<&str>)?)
}

fn sub(app: &AppHandle, menu: &Submenu<Wry>, text: &str) -> tauri::Result<Submenu<Wry>> {
    let child = Submenu::new(app, text, true)?;
    menu.append(&child)?;
    Ok(child)
}

fn build(app: &AppHandle, name: &str) -> tauri::Result<Submenu<Wry>> {
    let root = Submenu::new(app, name, true)?;
    let on = crate::data_dir(app).map(|d| engine::enabled_plugins(&d)).unwrap_or_default();
    let has = |id: &str| on.iter().any(|x| x == id);
    let window = app.get_window("main");
    let sep: Entry = ("", "", "");
    match name {
        "playback" => {
            let keys = crate::shortcuts::get_shortcuts(app.clone());
            add(app, &root, &[("play", "Play / Pause", &keys.play), ("next", "Next", &keys.next),
                ("prev", "Previous", &keys.prev), sep, ("shuffle", "Shuffle", ""), ("repeat", "Repeat", ""), ("like", "Like", ""), sep])?;
            add(app, &sub(app, &root, "Sleep timer")?, &[("sleep15", "15 minutes", ""), ("sleep30", "30 minutes", ""), ("sleep60", "1 hour", ""), sep, ("sleep0", "Off", "")])?;
        }
        "view" => {
            add(app, &root, &[("music", "Music", ""), ("lyrics", "Lyrics", ""), ("mini", "Mini player", "")])?;
            if has("visualizer") { add(app, &root, &[("moon", "Moon view", "V")])?; }
            add(app, &root, &[sep])?;
            check(app, &root, "pin", "Always on top", window.as_ref().is_some_and(|w| w.is_always_on_top().unwrap_or(false)))?;
            check(app, &root, "fullscreen", "Full screen", window.as_ref().is_some_and(|w| w.is_fullscreen().unwrap_or(false)))?;
            add(app, &sub(app, &root, "Zoom")?, &[("zoomin", "Zoom in", ""), ("zoomout", "Zoom out", ""), ("zoomreset", "Actual size", "")])?;
        }
        "go" => add(app, &root, &[("ytmusic", "YouTube Music", ""), ("spotify", "Spotify", ""), sep, ("home", "Home", ""), ("explore", "Explore", ""), ("library", "Library", ""), sep,
            ("back", "Back", ""), ("forward", "Forward", ""), ("reload", "Reload", "")])?,
        "plugins" => {
            for (group, ids) in GROUPS {
                let child = sub(app, &root, group)?;
                for id in ids {
                    let text = PLUGINS.iter().find(|p| p.0 == *id).map_or(*id, |p| p.1);
                    check(app, &child, &format!("plugin:{id}"), text, has(id))?;
                }
            }
            add(app, &root, &[sep, ("plugins", "Manage plugins…", "")])?;
        }
        "options" => {
            add(app, &root, &[("settings", "Settings", "")])?;
            check(app, &root, "autostart", "Start with Windows", app.autolaunch().is_enabled().unwrap_or(false))?;
            add(app, &root, &[sep, ("restart", "Restart Tsukine", ""), ("quit", "Quit", "")])?;
        }
        "tray" => add(app, &root, &[("show", "Open Tsukine", ""), ("play", "Play / Pause", ""), ("next", "Next", ""), ("prev", "Previous", ""), sep,
            ("sleep30", "Sleep in 30 minutes", ""), ("sleep0", "Cancel sleep timer", ""), sep, ("quit", "Quit", "")])?,
        _ => {}
    }
    Ok(root)
}

/// Brings the window forward and switches the interface to a page.
pub fn open_page(app: &AppHandle, page: &str) {
    show_window(app);
    let _ = app.emit_to("main", "menu", page);
}

#[tauri::command]
pub async fn open_menu(app: AppHandle, name: String) -> Result<(), String> {
    let window = app.get_window("main").ok_or("Main window not found")?;
    let menu = build(&app, &name).map_err(|e| e.to_string())?;
    window.popup_menu(&menu).map_err(|e| e.to_string())
}

pub fn tray(app: &AppHandle) -> tauri::Result<()> {
    let mut tray = TrayIconBuilder::with_id("tray").tooltip("Tsukine").menu(&build(app, "tray")?);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn save(app: &AppHandle, on: &[String]) {
    let Ok(data) = crate::data_dir(app) else { return };
    let _ = fs::create_dir_all(data.join("config"));
    if let Ok(json) = serde_json::to_string(on) {
        let _ = fs::write(data.join("config/plugins.json"), json);
    }
    engine::apply_plugins(app);
}

/// The one way to switch a plugin, so the ad blocking warning can't be skipped.
fn toggle_plugin(app: &AppHandle, id: &str) {
    let Ok(data) = crate::data_dir(app) else { return };
    let mut on = engine::enabled_plugins(&data);
    if let Some(i) = on.iter().position(|x| x == id) {
        on.remove(i);
    } else if id.starts_with("adblock") && !data.join("config/adblock_warning_hidden").exists() {
        open_page(app, "plugins");
        let _ = app.emit_to("main", "adblock-warning", id);
        return;
    } else {
        on.push(id.into());
    }
    save(app, &on);
}

#[tauri::command]
pub fn toggle(app: AppHandle, id: String) -> Result<(), String> {
    if !PLUGINS.iter().any(|p| p.0 == id) {
        return Err("Unknown plugin".into());
    }
    toggle_plugin(&app, &id);
    Ok(())
}

/// Called once the warning has been accepted.
#[tauri::command]
pub fn accept_adblock(app: AppHandle, id: String, dont_show: bool) -> Result<(), String> {
    if id != "adblock" && id != "adblock-spotify" {
        return Err("Unknown plugin".into());
    }
    let data = crate::data_dir(&app)?;
    if dont_show {
        fs::create_dir_all(data.join("config")).map_err(|e| e.to_string())?;
        fs::write(data.join("config/adblock_warning_hidden"), "accepted").map_err(|e| e.to_string())?;
    }
    let mut on = engine::enabled_plugins(&data);
    if !on.contains(&id) {
        on.push(id);
    }
    save(&app, &on);
    Ok(())
}

pub fn show_window(app: &AppHandle) {
    if let Some(w) = app.get_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        mini::keep_on_screen(&w);
        let _ = w.set_focus();
        engine::set_in_tray(app, false);
    }
}

pub fn handle(app: &AppHandle, event: MenuEvent) {
    let id = event.id().as_ref();
    let eval = |script: &str| if let Some(web) = engine::current(app) { let _ = web.eval(script); };
    let youtube = |script: &str| if let Some(web) = app.get_webview("ytmusic") { let _ = web.eval(script); };
    let spotify = engine::current(app).is_some_and(|w| w.label() == "spotify");
    if let Some(plugin) = id.strip_prefix("plugin:") {
        return toggle_plugin(app, plugin);
    }
    if let Some(minutes) = id.strip_prefix("sleep").and_then(|m| m.parse::<u32>().ok()) {
        if let Some(web) = engine::player(app) {
            let _ = web.eval(&format!("clearTimeout(window.tskSleep); if ({minutes}) window.tskSleep = setTimeout(() => window.tskPause?.(), {minutes} * 60000)"));
        }
        return;
    }
    match id {
        "quit" => { mini::restore(app); app.exit(0) }
        "restart" => { mini::restore(app); app.request_restart() }
        "show" => show_window(app),
        "autostart" => {
            let auto = app.autolaunch();
            let _ = if auto.is_enabled().unwrap_or(false) { auto.disable() } else { auto.enable() };
        }
        "music" | "lyrics" | "settings" | "plugins" | "mini" | "pin" | "ytmusic" | "spotify" => open_page(app, id),
        "zoomin" | "zoomout" | "zoomreset" => {
            let data = crate::data_dir(app).ok();
            let current = data.as_deref().and_then(engine::saved_zoom).unwrap_or(100);
            let zoom = match id { "zoomin" => current + 10, "zoomout" => current - 10, _ => 100 }.clamp(50, 200);
            if let Some(data) = data {
                let _ = fs::create_dir_all(data.join("config"));
                let _ = fs::write(data.join("config/zoom"), zoom.to_string());
            }
            for web in engine::all(app) { let _ = web.set_zoom(f64::from(zoom) / 100.0); }
        }
        "fullscreen" => if let Some(w) = app.get_window("main") {
            let _ = w.set_fullscreen(!w.is_fullscreen().unwrap_or(false));
        },
        "moon" => { let _ = app.emit_to("main", "menu", "music"); youtube("window.tskMoon?.()") }
        "home" => eval("location.href = '/'"),
        "explore" => eval(if spotify { "location.href = '/search'" } else { "location.href = '/explore'" }),
        "library" => eval(if spotify { "location.href = '/collection/tracks'" } else { "location.href = '/library'" }),
        "back" => eval("history.back()"),
        "forward" => eval("history.forward()"),
        "reload" => eval("location.reload()"),
        _ => if let Some(web) = engine::player(app) {
            if let Some(script) = mini::script(id, web.label()) { let _ = web.eval(script); }
        },
    }
}
