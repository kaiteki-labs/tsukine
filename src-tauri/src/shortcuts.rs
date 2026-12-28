//! Global shortcuts for play, next and previous, editable in Settings.
use serde::{Deserialize, Serialize};
use std::fs;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Shortcuts { pub play: String, pub next: String, pub prev: String }

impl Default for Shortcuts {
    fn default() -> Self {
        let key = |k: &str| format!("Ctrl+Alt+Shift+{k}");
        Self { play: key("Space"), next: key("ArrowRight"), prev: key("ArrowLeft") }
    }
}

#[tauri::command]
pub fn get_shortcuts(app: AppHandle) -> Shortcuts {
    crate::data_dir(&app)
        .ok()
        .and_then(|d| fs::read_to_string(d.join("config/shortcuts.json")).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

/// Registers the shortcuts, returning those Windows or another app refused.
pub fn register(app: &AppHandle, keys: &Shortcuts) -> Vec<String> {
    let global = app.global_shortcut();
    let _ = global.unregister_all();
    let mut failed = Vec::new();
    for (combo, action) in [(&keys.play, "play"), (&keys.next, "next"), (&keys.prev, "prev")] {
        if combo.is_empty() { continue }
        let added = global.on_shortcut(combo.as_str(), move |app, _, event| {
            if event.state == ShortcutState::Pressed { let _ = crate::mini::control(app.clone(), action.into()); }
        });
        if added.is_err() { failed.push(combo.clone()); }
    }
    failed
}

#[tauri::command]
pub fn set_shortcuts(app: AppHandle, shortcuts: Shortcuts) -> Result<(), String> {
    let used: Vec<&String> = [&shortcuts.play, &shortcuts.next, &shortcuts.prev].into_iter().filter(|k| !k.is_empty()).collect();
    if used.iter().enumerate().any(|(i, k)| used[..i].contains(k)) {
        return Err("Each action needs its own shortcut".into());
    }
    let previous = get_shortcuts(app.clone());
    let failed = register(&app, &shortcuts);
    if !failed.is_empty() {
        register(&app, &previous);
        return Err(format!("{} is already in use", failed.join(", ")));
    }
    let config = crate::data_dir(&app)?.join("config");
    fs::create_dir_all(&config).map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&shortcuts).map_err(|e| e.to_string())?;
    fs::write(config.join("shortcuts.json"), json).map_err(|e| e.to_string())
}
