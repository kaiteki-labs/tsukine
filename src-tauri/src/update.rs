//! In-app updates from GitHub releases. Each download is checked against the public key in tauri.conf.json.
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::{Update, UpdaterExt};
use tauri_plugin_window_state::AppHandleExt;

const RELEASES: &str = "https://github.com/kaiteki-labs/tsukine/releases/latest";

async fn newer(app: &AppHandle) -> Result<Option<Update>, String> {
    app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())
}

/// The newer version, if there is one.
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<String>, String> {
    Ok(newer(&app).await?.map(|u| u.version))
}

#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    // A portable copy must stay where it is, so it is updated by hand.
    let portable = std::env::current_exe().is_ok_and(|e| e.with_file_name("portable").exists());
    // On Linux only the AppImage can replace itself.
    if portable || (cfg!(target_os = "linux") && std::env::var_os("APPIMAGE").is_none()) {
        return open::that(RELEASES).map_err(|e| e.to_string());
    }
    crate::safe::clean_exit(&app);
    let update = newer(&app).await?.ok_or("Tsukine is already up to date")?;
    let (handle, mut done) = (app.clone(), 0usize);
    let installer = update
        .download(
            move |chunk, total| {
                done += chunk;
                if let Some(total) = total.filter(|t| *t > 0) {
                    let _ = handle.emit_to("main", "update-progress", done as u64 * 100 / total);
                }
            },
            || {},
        )
        .await
        .map_err(|e| format!("Update failed: {e}"))?;
    // The Windows installer closes Tsukine itself, so save the window first.
    crate::mini::restore(&app);
    let _ = app.save_window_state(crate::window_flags());
    update.install(installer).map_err(|e| format!("Update failed: {e}"))?;
    app.request_restart();
    Ok(())
}
