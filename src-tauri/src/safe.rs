//! Safe mode: if Tsukine dies within a minute of starting, the next launch starts without plugins.
use std::{fs, path::PathBuf, time::Duration};
use tauri::AppHandle;

fn file(app: &AppHandle, name: &str) -> Option<PathBuf> {
    crate::data_dir(app).ok().map(|d| d.join("config").join(name))
}

pub fn start(app: &AppHandle) {
    let (Some(marker), Some(plugins), Some(off)) = (file(app, "starting"), file(app, "plugins.json"), file(app, "plugins.safe.json")) else { return };
    if marker.exists() {
        let _ = fs::rename(plugins, off);
        if let Some(debug) = file(app, "debug-on") { let _ = fs::remove_file(debug); }
    }
    if let Some(dir) = marker.parent() { let _ = fs::create_dir_all(dir); }
    let _ = fs::write(&marker, "");
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(60));
        let _ = fs::remove_file(marker);
    });
}

/// A normal quit or an update is not a crash.
pub fn clean_exit(app: &AppHandle) {
    if let Some(marker) = file(app, "starting") { let _ = fs::remove_file(marker); }
}

/// The plugins safe mode turned off.
#[tauri::command]
pub fn safe_mode(app: AppHandle) -> Vec<String> {
    file(&app, "plugins.safe.json")
        .and_then(|f| fs::read_to_string(f).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

#[tauri::command]
pub fn end_safe_mode(app: AppHandle) {
    if let Some(off) = file(&app, "plugins.safe.json") { let _ = fs::remove_file(off); }
}
