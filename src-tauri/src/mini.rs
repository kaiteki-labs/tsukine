use crate::engine;
use std::sync::Mutex;
use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, PhysicalSize, State, Window};

/// How the window was before it became the mini player.
#[derive(Clone, Copy)]
struct Full { position: PhysicalPosition<i32>, size: PhysicalSize<u32>, maximized: bool, fullscreen: bool }

#[derive(Default)]
pub struct Before(Mutex<Option<Full>>);

pub fn is_mini(app: &AppHandle) -> bool {
    app.state::<Before>().0.lock().is_ok_and(|s| s.is_some())
}

#[tauri::command]
pub async fn set_mini(app: AppHandle, before: State<'_, Before>, mini: bool) -> Result<(), String> {
    let window = app.get_window("main").ok_or("Main window not found")?;
    let text = |e: tauri::Error| e.to_string();
    let mut saved = before.0.lock().map_err(|e| e.to_string())?;
    if mini && saved.is_none() {
        let (maximized, fullscreen) = (window.is_maximized().map_err(text)?, window.is_fullscreen().map_err(text)?);
        if fullscreen { window.set_fullscreen(false).map_err(text)?; }
        if maximized { window.unmaximize().map_err(text)?; }
        *saved = Some(Full { position: window.outer_position().map_err(text)?, size: window.inner_size().map_err(text)?, maximized, fullscreen });
        window.set_min_size(Some(LogicalSize::new(380.0, 190.0))).map_err(text)?;
        window.set_size(LogicalSize::new(380.0, 190.0)).map_err(text)?;
    } else if let (false, Some(full)) = (mini, saved.take()) {
        leave(&window, full);
        window.set_min_size(Some(LogicalSize::new(900.0, 500.0))).map_err(text)?;
    }
    window.set_always_on_top(mini).map_err(text)
}

fn leave(window: &Window, full: Full) {
    let _ = window.set_size(full.size);
    let _ = window.set_position(full.position);
    if full.maximized { let _ = window.maximize(); }
    if full.fullscreen { let _ = window.set_fullscreen(true); }
    keep_on_screen(window);
}

/// Goes back to the full window before exiting, so the small one isn't remembered.
pub fn restore(app: &AppHandle) {
    let saved = app.state::<Before>().0.lock().ok().and_then(|mut s| s.take());
    if let (Some(full), Some(window)) = (saved, app.get_window("main")) {
        leave(&window, full);
    }
}

fn inside(at: i32, length: u32, start: i32, space: u32) -> i32 {
    at.min(start + space as i32 - length as i32).max(start)
}

/// Pulls a window that hangs off the screen back, so its title bar can always be reached.
pub fn keep_on_screen(window: &Window) {
    if window.is_maximized().unwrap_or(false) || window.is_fullscreen().unwrap_or(false) { return }
    let (Ok(position), Ok(size)) = (window.outer_position(), window.outer_size()) else { return };
    let Ok(Some(monitor)) = window.current_monitor() else {
        let _ = window.center();
        return;
    };
    let area = monitor.work_area();
    let x = inside(position.x, size.width, area.position.x, area.size.width);
    let y = inside(position.y, size.height, area.position.y, area.size.height);
    if (x, y) != (position.x, position.y) { let _ = window.set_position(PhysicalPosition::new(x, y)); }
}

#[cfg(test)]
mod tests {
    #[test]
    fn pulls_windows_back_on_screen() {
        use super::inside;
        assert_eq!(inside(1500, 1200, 0, 1920), 720);
        assert_eq!(inside(-300, 1200, 0, 1920), 0);
        assert_eq!(inside(100, 1200, 0, 1920), 100);
        assert_eq!(inside(50, 2000, 0, 1920), 0);
    }
}

/// A number after `name:`, limited to a safe range, so nothing else reaches the page.
fn number(action: &str, name: &str, max: f64) -> Option<f64> {
    action.strip_prefix(name)?.parse::<f64>().ok().filter(|v| v.is_finite() && (0.0..=max).contains(v))
}

pub fn script(action: &str, service: &str) -> Option<&'static str> {
    if service == "deezer" {
        return match action {
            "play" => Some("window.tskControl?.('play')"),
            "next" => Some("window.tskControl?.('next')"),
            "prev" => Some("window.tskControl?.('prev')"),
            _ => None,
        };
    }
    if service == "spotify" {
        return match action {
            "play" => Some("document.querySelector('[data-testid=control-button-playpause]')?.click()"),
            "next" => Some("document.querySelector('[data-testid=control-button-skip-forward]')?.click()"),
            "prev" => Some("document.querySelector('[data-testid=control-button-skip-back]')?.click()"),
            "shuffle" => Some("document.querySelector('[data-testid=control-button-shuffle]')?.click()"),
            "repeat" => Some("document.querySelector('[data-testid=control-button-repeat]')?.click()"),
            _ => None,
        };
    }
    match action {
        "play" => Some("{const v=document.querySelector('video'); if(v) v.paused ? v.play() : v.pause()}"),
        "next" => Some("document.querySelector('ytmusic-player-bar .next-button')?.click()"),
        "prev" => Some("document.querySelector('ytmusic-player-bar .previous-button')?.click()"),
        "shuffle" => Some("{const bar=document.querySelector('ytmusic-player-bar'); bar?.queue?.shuffle ? bar.queue.shuffle() : bar?.querySelector('.shuffle')?.click()}"),
        "repeat" => Some("document.querySelector('ytmusic-player-bar .repeat')?.click()"),
        "like" => Some("document.querySelector('ytmusic-player-bar #button-shape-like button')?.click()"),
        _ => None,
    }
}

#[tauri::command]
pub fn control(app: AppHandle, action: String) -> Result<(), String> {
    let web = engine::player(&app).ok_or("Player not open")?;
    if web.label() == "deezer" {
        let action = serde_json::to_string(&action).map_err(|e| e.to_string())?;
        return web.eval(format!("window.tskControl?.({action})")).map_err(|e| e.to_string());
    }
    let code = if let Some(at) = number(&action, "seek:", 1e6) {
        format!("{{const v=document.querySelector('video'); if(v) v.currentTime={at}}}")
    } else if let Some(level) = number(&action, "volume:", 100.0) {
        if web.label() == "spotify" {
            // Spotify's slider is a React input: use the native setter so it notices.
            format!("{{const i=document.querySelector('[data-testid=volume-bar] input'); if(i){{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,{level}/100*Number(i.max||1)); i.dispatchEvent(new Event('input',{{bubbles:true}})); i.dispatchEvent(new Event('change',{{bubbles:true}}))}}}}")
        } else {
            format!("{{const p=document.querySelector('#movie_player'); if(p&&p.setVolume){{p.unMute(); p.setVolume({level})}}else{{const v=document.querySelector('video'); if(v) v.volume={level}/100}}}}")
        }
    } else {
        script(&action, web.label()).ok_or("Not available here")?.to_string()
    };
    web.eval(code).map_err(|e| e.to_string())
}
