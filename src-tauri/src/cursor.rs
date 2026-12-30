//! The Tsukine cursor setting. The cursor itself is CSS, in cursor.js.
use std::{fs, path::Path};
use tauri::AppHandle;

pub fn enabled(data: &Path) -> bool {
    !data.join("config/cursor-off").exists()
}

/// The script a player page starts with.
pub fn script(data: &Path) -> String {
    format!("{}\nwindow.tskCursor({});", include_str!("cursor.js"), enabled(data))
}

#[tauri::command]
pub fn get_cursor(app: AppHandle) -> Result<bool, String> {
    Ok(enabled(&crate::data_dir(&app)?))
}

#[tauri::command]
pub fn set_cursor(app: AppHandle, on: bool) -> Result<(), String> {
    let config = crate::data_dir(&app)?.join("config");
    fs::create_dir_all(&config).map_err(|e| e.to_string())?;
    if on {
        let _ = fs::remove_file(config.join("cursor-off"));
    } else {
        fs::write(config.join("cursor-off"), "").map_err(|e| e.to_string())?;
    }
    crate::engine::apply_plugins(&app);
    Ok(())
}
