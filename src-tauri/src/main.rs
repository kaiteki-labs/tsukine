#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
mod history;
mod update;
mod mini;
mod notify;
mod presence;
mod shortcuts;
mod equalizer;
mod romaji;
mod menu;
mod safe;
mod debug;
mod cursor;

use presence::{Presence, Settings};
use std::{fs, path::PathBuf};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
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
    // The saved window position is only restored after setup, so check it once the interface is up.
    static PLACED: AtomicBool = AtomicBool::new(false);
    if !PLACED.swap(true, Ordering::SeqCst) {
        if let Some(window) = app.get_window("main") { mini::keep_on_screen(&window); }
    }
    engine::show(&app, visible, &data_dir(&app)?, &provider)
}

#[tauri::command]
fn set_layout(app: AppHandle, left: u32, bottom: u32) {
    engine::set_insets(&app, left, bottom);
}

#[tauri::command]
async fn navigate(app: AppHandle, action: String) -> Result<(), String> {
    let web = engine::current(&app).ok_or("Player not open")?;
    let service = web.label();
    let script = match action.as_str() {
        "home" => "location.href = '/'",
        "explore" => match service { "spotify" => "location.href = '/search'", "deezer" => "location.href = '/channels/explore'", _ => "location.href = '/explore'" },
        "library" => match service { "spotify" => "location.href = '/collection/tracks'", "deezer" => "location.href = '/profile/me/loved'", _ => "location.href = '/library'" },
        "back" => "history.back()",
        "forward" => "history.forward()",
        "reload" => "location.reload()",
        _ => return Err("Unknown action".into()),
    };
    web.eval(script).map_err(|e| e.to_string())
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

// VISIBLE is left out on purpose: quitting from the tray must not start hidden next time.
fn window_flags() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN
}

fn main() {
    tauri::Builder::default()
        .manage(Presence::start())
        .plugin(tauri_plugin_updater::Builder::new().build())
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
            safe::start(app.handle());
            let settings = get_discord(app.handle().clone());
            app.state::<Presence>().configure(settings);
            menu::tray(app.handle())?;
            // Left over from the old extension-based ad blocker.
            if let Ok(data) = data_dir(app.handle()) { let _ = fs::remove_dir_all(data.join("extensions")); }
            notify::register(app.handle());
            shortcuts::register(app.handle(), &shortcuts::get_shortcuts(app.handle().clone()));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![show_player, navigate, get_discord, set_discord, discord_status, update::check_update, update::install_update, shortcuts::get_shortcuts, shortcuts::set_shortcuts, history::history, history::clear_history, history::play_again, set_frame, menu::open_menu, plugin_list, mini::set_mini, mini::control, now_playing, get_plugins, menu::toggle, equalizer::get_equalizer, equalizer::set_equalizer, romaji::romanize, get_css, set_css, restart, set_layout, cursor::get_cursor, cursor::set_cursor, debug::get_debug, debug::set_debug, debug::open_debug_folder, debug::add_debug_script, debug::remove_debug_script, safe::safe_mode, safe::end_safe_mode])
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
                if !mini::is_mini(window.app_handle()) { let _ = window.app_handle().save_window_state(window_flags()); }
                engine::set_awake(window.app_handle(), false);
                engine::set_in_tray(window.app_handle(), true);
                let _ = window.hide();
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("failed to start Tsukine")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event { safe::clean_exit(app); }
            // A click on the Dock icon brings the window back.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event { menu::show_window(app); }
        });
}
