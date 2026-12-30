//! The desktop pet: a small window that stays on top.
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

// Async on purpose: creating a window in a sync command can deadlock on Windows.
#[tauri::command]
pub async fn set_pet(app: AppHandle, on: bool) -> Result<(), String> {
    if let Some(pet) = app.get_webview_window("pet") {
        if !on { pet.destroy().map_err(|e| e.to_string())?; }
        return Ok(());
    }
    if !on { return Ok(()); }
    let pet = WebviewWindowBuilder::new(&app, "pet", WebviewUrl::default())
        .title("Tsukine pet")
        .inner_size(140.0, 140.0)
        .decorations(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false);
    // Transparency on macOS needs a private API, so the pet sits on a square there.
    #[cfg(not(target_os = "macos"))]
    let pet = pet.transparent(true);
    pet.build().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn show_main(app: AppHandle) {
    crate::menu::show_window(&app);
}
