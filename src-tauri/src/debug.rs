//! Alpha debug API: a sandboxed Lua (Luau) script that can block the players' web requests. Off by default, Windows only.
use std::{fs, path::{Path, PathBuf}};
use tauri::{AppHandle, Webview};

fn config(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = crate::data_dir(app)?.join("config");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[derive(serde::Serialize)]
pub struct Debug { on: bool, supported: bool, log: String }

#[tauri::command]
pub fn get_debug(app: AppHandle) -> Result<Debug, String> {
    let dir = config(&app)?;
    Ok(Debug { on: dir.join("debug-on").exists(), supported: cfg!(windows), log: fs::read_to_string(dir.join("debug.log")).unwrap_or_default() })
}

#[tauri::command]
pub fn set_debug(app: AppHandle, on: bool) -> Result<(), String> {
    let dir = config(&app)?;
    if !on {
        let _ = fs::remove_file(dir.join("debug-on"));
        return Ok(());
    }
    // The sample blocks nothing until the person adds a domain.
    if !dir.join("debug.lua").exists() {
        fs::write(dir.join("debug.lua"), include_str!("debug.lua")).map_err(|e| e.to_string())?;
    }
    fs::write(dir.join("debug-on"), "").map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_debug_folder(app: AppHandle) -> Result<(), String> {
    open::that(config(&app)?).map_err(|e| e.to_string())
}

#[cfg(not(windows))]
pub fn attach(_: &Webview, _: &Path) {}

#[cfg(windows)]
pub use hook::attach;

#[cfg(windows)]
mod hook {
    use super::*;
    use mlua::{Function, Lua, Value, VmState};
    use std::{cell::Cell, io::Write, rc::Rc, time::{Duration, Instant}};
    use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, WebResourceRequestedEventHandler};
    use windows::core::{Interface, HSTRING, PWSTR};

    const KINDS: [&str; 17] = ["all", "document", "stylesheet", "image", "media", "font", "script", "xhr", "fetch", "texttrack", "eventsource", "websocket", "manifest", "exchange", "ping", "csp", "other"];

    fn log(dir: &Path, line: &str) {
        let path = dir.join("debug.log");
        // Start over rather than grow without limit.
        if fs::metadata(&path).is_ok_and(|m| m.len() > 100_000) { let _ = fs::remove_file(&path); }
        if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(file, "{line}");
        }
    }

    /// Loads the script with no file, process or network access, a memory cap and a time limit.
    fn load(dir: &Path) -> mlua::Result<(Lua, Function, Rc<Cell<Instant>>)> {
        let lua = Lua::new();
        lua.set_memory_limit(16 << 20)?;
        let deadline = Rc::new(Cell::new(Instant::now() + Duration::from_secs(1)));
        let until = deadline.clone();
        lua.set_interrupt(move |_| if Instant::now() > until.get() { Err(mlua::Error::runtime("the script took too long")) } else { Ok(VmState::Continue) });
        let path = dir.to_path_buf();
        lua.globals().set("log", lua.create_function(move |_, line: String| { log(&path, &line); Ok(()) })?)?;
        // require would read files.
        lua.globals().set("require", Value::Nil)?;
        lua.sandbox(true)?;
        lua.load(fs::read_to_string(dir.join("debug.lua"))?).set_name("debug.lua").exec()?;
        let on_request = lua.globals().get("on_request")?;
        Ok((lua, on_request, deadline))
    }

    fn host(url: &str) -> &str {
        let rest = url.split_once("://").map_or("", |(_, r)| r);
        let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
        authority.rsplit('@').next().unwrap_or("").split(':').next().unwrap_or("")
    }

    unsafe fn hook(controller: ICoreWebView2Controller, dir: PathBuf) -> Result<(), String> {
        let (lua, on_request, deadline) = load(&dir).map_err(|e| e.to_string())?;
        let text = |e: windows::core::Error| e.to_string();
        let core = controller.CoreWebView2().map_err(text)?;
        let environment = core.cast::<ICoreWebView2_2>().and_then(|c| c.Environment()).map_err(text)?;
        core.AddWebResourceRequestedFilter(&HSTRING::from("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL).map_err(text)?;
        let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            let _keep = &lua;
            let Some(args) = args else { return Ok(()) };
            let mut uri = PWSTR::null();
            args.Request()?.Uri(&mut uri)?;
            let url = take_pwstr(uri);
            let mut context = COREWEBVIEW2_WEB_RESOURCE_CONTEXT::default();
            args.ResourceContext(&mut context)?;
            let kind = KINDS.get(context.0 as usize).copied().unwrap_or("other");
            deadline.set(Instant::now() + Duration::from_millis(50));
            // A broken script lets requests through.
            match on_request.call::<Value>((url.as_str(), kind, host(&url))) {
                Ok(Value::Boolean(false)) => {
                    let response = environment.CreateWebResourceResponse(None, 403, &HSTRING::from("Blocked"), &HSTRING::new())?;
                    args.SetResponse(&response)?;
                }
                Ok(_) => {}
                Err(e) => log(&dir, &e.to_string()),
            }
            Ok(())
        }));
        let mut token = 0;
        core.add_WebResourceRequested(&handler, &mut token).map_err(text)?;
        // Load again so the first requests are covered too.
        core.Reload().map_err(text)
    }

    pub fn attach(web: &Webview, data: &Path) {
        let dir = data.join("config");
        if !dir.join("debug-on").exists() { return; }
        let _ = web.with_webview(move |platform| {
            let errors = dir.clone();
            if let Err(e) = unsafe { hook(platform.controller(), dir) } { log(&errors, &e); }
        });
    }
}
