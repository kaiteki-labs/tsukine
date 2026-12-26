#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
mod mini;
mod notify;
mod presence;
mod ubol;
mod menu;

use presence::{Presence, Settings};
use std::{fs, path::PathBuf};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};
use std::sync::atomic::{AtomicU32, Ordering};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri::{AppHandle, Manager, State, WindowEvent};

/// Portable mode: a file named `portable` next to the exe keeps all data beside it.
fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent().filter(|d| d.join("portable").exists()) {
            return Ok(dir.join("TsukineData"));
        }
    }
    app.path().app_local_data_dir().map_err(|e| e.to_string())
}

// Async on purpose: creating a webview in a sync command can deadlock on Windows.
#[tauri::command]
async fn show_player(app: AppHandle, visible: bool, provider: String) -> Result<(), String> {
    let data = data_dir(&app)?;
    let adblock = if provider == "spotify" { "adblock-spotify" } else { "adblock" };
    let mut warning = None;
    if app.get_webview(&provider).is_none() && engine::enabled_plugins(&data).iter().any(|p| p == adblock) && ubol::stale(&data) {
        // An older copy still works if the refresh fails.
        warning = ubol::install(&data).await.err().filter(|_| !ubol::installed(&data));
    }
    engine::show(&app, visible, &data, &provider)?;
    warning.map_or(Ok(()), Err)
}

#[tauri::command]
async fn navigate(app: AppHandle, action: String) -> Result<(), String> {
    let script = match action.as_str() {
        "back" => "history.back()",
        "forward" => "history.forward()",
        "reload" => "location.reload()",
        _ => return Err("Unknown action".into()),
    };
    engine::current(&app).ok_or("Player not open")?.eval(script).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_discord(app: AppHandle) -> Settings {
    data_dir(&app)
        .ok()
        .and_then(|d| fs::read_to_string(d.join("config/discord.json")).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

#[tauri::command]
fn set_discord(app: AppHandle, presence: State<'_, Presence>, settings: Settings) -> Result<(), String> {
    let config = data_dir(&app)?.join("config");
    fs::create_dir_all(&config).map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&settings).map_err(|e| e.to_string())?;
    fs::write(config.join("discord.json"), json).map_err(|e| e.to_string())?;
    presence.configure(settings);
    Ok(())
}

#[tauri::command]
fn get_plugins(app: AppHandle) -> Result<Vec<String>, String> {
    Ok(engine::enabled_plugins(&data_dir(&app)?))
}

#[tauri::command]
fn set_plugins(app: AppHandle, enabled: Vec<String>) -> Result<(), String> {
    let config = data_dir(&app)?.join("config");
    fs::create_dir_all(&config).map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&enabled).map_err(|e| e.to_string())?;
    fs::write(config.join("plugins.json"), json).map_err(|e| e.to_string())?;
    engine::apply_plugins(&app);
    Ok(())
}

#[tauri::command]
fn restart(app: AppHandle) {
    app.request_restart();
}

#[tauri::command]
fn discord_status(presence: State<'_, Presence>) -> String {
    presence.status()
}

#[tauri::command]
fn get_css(app: AppHandle) -> Result<String, String> {
    Ok(fs::read_to_string(data_dir(&app)?.join("config/custom.css")).unwrap_or_default())
}

#[tauri::command]
fn set_css(app: AppHandle, css: String) -> Result<(), String> {
    let config = data_dir(&app)?.join("config");
    fs::create_dir_all(&config).map_err(|e| e.to_string())?;
    fs::write(config.join("custom.css"), css).map_err(|e| e.to_string())
}

#[tauri::command]
fn now_playing(presence: State<'_, Presence>) -> Option<presence::Track> {
    presence.now_playing()
}

#[tauri::command]
fn plugin_list() -> Vec<(&'static str, &'static str)> {
    menu::PLUGINS.to_vec()
}

#[tauri::command]
fn set_frame(app: AppHandle, bg: String, line: String) -> Result<(), String> {
    let hex = |c: &str| c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|x| x.is_ascii_hexdigit());
    if !hex(&bg) || !hex(&line) {
        return Err("Invalid colour".into());
    }
    for web in engine::all(&app) {
        web.eval(&format!("window.tskFrame?.('{bg}', '{line}')")).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn open_releases() -> Result<(), String> {
    open::that("https://github.com/ghostyx1337/tsukine/releases/latest").map_err(|e| e.to_string())
}

// VISIBLE is left out on purpose: quitting from the tray must not start hidden next time.
fn window_flags() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN
}

fn main() {
    tauri::Builder::default()
        .manage(Presence::start())
        .manage(mini::Before::default())
        // Must stay first: a second launch just brings back the running window.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| menu::show_window(app)))
        .plugin(tauri_plugin_window_state::Builder::new()
            .with_state_flags(window_flags())
            .build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .on_menu_event(menu::handle)
        .setup(|app| {
            let settings = get_discord(app.handle().clone());
            app.state::<Presence>().configure(settings);
            menu::tray(app.handle())?;
            notify::register(app.handle());
            for (keys, action) in [("ctrl+alt+shift+space", "play"), ("ctrl+alt+shift+right", "next"), ("ctrl+alt+shift+left", "prev")] {
                // Ignore failures: another app may already own the shortcut.
                let _ = app.global_shortcut().on_shortcut(keys, move |app, _, event| {
                    if event.state == ShortcutState::Pressed { let _ = mini::control(app.clone(), action.into()); }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![show_player, navigate, get_discord, set_discord, discord_status, open_releases, set_frame, menu::open_menu, plugin_list, mini::set_mini, mini::control, now_playing, get_plugins, set_plugins, get_css, set_css, restart])
        .on_window_event(|window, event| match event {
            WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => {
                engine::layout(window.app_handle());
                if window.is_minimized().unwrap_or(false) { engine::set_awake(window.app_handle(), false); }
            }
            // Focus hops between the title bar and the site, so act on the last value once it settles.
            WindowEvent::Focused(focused) => {
                static LATEST: AtomicU32 = AtomicU32::new(0);
                let (app, focused) = (window.app_handle().clone(), *focused);
                let turn = LATEST.fetch_add(1, Ordering::SeqCst) + 1;
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(300));
                    if LATEST.load(Ordering::SeqCst) == turn { engine::set_awake(&app, focused); }
                });
            }
            // Closing keeps the music going; Quit is in the tray menu.
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                // Saved now too, in case the PC shuts down while Tsukine sits in the tray.
                let _ = window.app_handle().save_window_state(window_flags());
                engine::set_awake(window.app_handle(), false);
                engine::set_in_tray(window.app_handle(), true);
                let _ = window.hide();
            }
            _ => {}
        })
        .run(tauri::generate_context!())
        .expect("failed to start Tsukine");
}
