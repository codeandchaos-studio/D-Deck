use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, LogicalPosition, LogicalSize,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskList {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ReminderStages {
    pub pre1: Option<bool>,
    pub exact: Option<bool>,
    pub last_minute_notified: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskItem {
    pub id: String,
    pub list_id: String,
    pub title: String,
    pub notes: Option<String>,
    pub completed: bool,
    pub created_at: String,
    pub completed_at: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub reminder_enabled: Option<bool>,
    pub reminder_stages: Option<ReminderStages>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub notification_theme: String,
    pub notification_sound: String,
    pub custom_sound_path: Option<String>,
    pub notifications_enabled: bool,
    pub sound_enabled: bool,
    pub always_on_top: bool,
    pub startup_on_boot: bool,
    pub widget_collapsed: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "obsidian".to_string(),
            notification_theme: "match".to_string(),
            notification_sound: "fluent".to_string(),
            custom_sound_path: None,
            notifications_enabled: true,
            sound_enabled: true,
            always_on_top: true,
            startup_on_boot: false,
            widget_collapsed: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeckData {
    pub lists: Vec<TaskList>,
    pub tasks: Vec<TaskItem>,
    pub settings: AppSettings,
}

impl Default for DeckData {
    fn default() -> Self {
        Self {
            lists: vec![TaskList {
                id: "inbox".to_string(),
                name: "Quick Tasks".to_string(),
                icon: "⚡".to_string(),
                created_at: "2026-01-01T00:00:00.000Z".to_string(),
            }],
            tasks: vec![],
            settings: AppSettings::default(),
        }
    }
}

fn data_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Unable to resolve app_data_dir: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed creating data dir: {e}"))?;
    }
    Ok(dir.join("d-deck-v3-data.json"))
}

#[tauri::command]
fn get_deck_data(app: AppHandle) -> Result<DeckData, String> {
    let path = data_file_path(&app)?;
    if path.exists() {
        let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        if let Ok(parsed) = serde_json::from_str::<DeckData>(&raw) {
            return Ok(parsed);
        }
    }
    let default_data = DeckData::default();
    let serialized = serde_json::to_string_pretty(&default_data).map_err(|e| e.to_string())?;
    let _ = fs::write(&path, serialized);
    Ok(default_data)
}

#[tauri::command]
fn save_deck_data(app: AppHandle, data: DeckData) -> Result<bool, String> {
    let path = data_file_path(&app)?;
    let serialized = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    fs::write(&path, serialized).map_err(|e| e.to_string())?;

    // Sync lightweight snapshot for Android Home/Lock Screen Widget
    #[cfg(target_os = "android")]
    {
        if let Ok(dir) = app.path().app_data_dir() {
            let widget_file = dir.join("widget_snapshot.json");
            let pending_titles: Vec<String> = data
                .tasks
                .iter()
                .filter(|t| !t.completed)
                .take(5)
                .map(|t| t.title.clone())
                .collect();
            let snapshot = serde_json::json!({
                "theme": data.settings.theme,
                "totalPending": data.tasks.iter().filter(|t| !t.completed).count(),
                "items": pending_titles
            });
            let _ = fs::write(widget_file, snapshot.to_string());
        }
    }

    Ok(true)
}

#[tauri::command]
fn set_window_mode(app: AppHandle, mode: String) -> Result<(), String> {
    #[cfg(desktop)]
    {
        if let Some(win) = app.get_webview_window("main") {
            let saved = get_deck_data(app.clone()).unwrap_or_default();
            if mode == "widget" {
                let _ = win.set_skip_taskbar(true);
                let _ = win.set_always_on_top(saved.settings.always_on_top);
                let _ = win.set_size(LogicalSize::new(296.0, 210.0));
                if let Ok(Some(monitor)) = win.current_monitor() {
                    let size = monitor.size();
                    let scale = monitor.scale_factor();
                    let logical_w = size.width as f64 / scale;
                    let x = (logical_w - 316.0).max(20.0);
                    let _ = win.set_position(LogicalPosition::new(x, 32.0));
                }
            } else {
                let _ = win.set_skip_taskbar(false);
                let _ = win.set_always_on_top(false);
                let _ = win.set_size(LogicalSize::new(1020.0, 680.0));
                let _ = win.center();
            }
            let _ = win.emit("deck:mode-changed", mode);
        }
    }
    #[cfg(not(desktop))]
    let _ = (app, mode);

    Ok(())
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.hide();
        }
    }
    #[cfg(not(desktop))]
    let _ = app;
    Ok(())
}

#[tauri::command]
fn set_startup_on_boot(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        if let Ok(exe_path) = std::env::current_exe() {
            let exe_str = exe_path.to_string_lossy().to_string();
            if enabled {
                let _ = Command::new("reg")
                    .args([
                        "add",
                        "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
                        "/v",
                        "D-Deck",
                        "/t",
                        "REG_SZ",
                        "/d",
                        &format!("\"{}\"", exe_str),
                        "/f",
                    ])
                    .output();
            } else {
                let _ = Command::new("reg")
                    .args([
                        "delete",
                        "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
                        "/v",
                        "D-Deck",
                        "/f",
                    ])
                    .output();
            }
            return Ok(true);
        }
    }
    let _ = enabled;
    Ok(false)
}

#[tauri::command]
fn pin_android_widget() -> bool {
    // Native Android AppWidgetProvider handles pinning via Android launcher / widget tray
    #[cfg(target_os = "android")]
    {
        return false;
    }
    #[cfg(not(target_os = "android"))]
    {
        false
    }
}

#[tauri::command]
fn request_android_alarm_permission() -> bool {
    true
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init());

    #[cfg(desktop)]
    let builder = builder
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false) {
                                let _ = win.hide();
                            } else {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            let _ = app.global_shortcut().register("CommandOrControl+Shift+D");

            // Build clean Windows System Tray Menu
            let open_app = MenuItem::with_id(app, "open_app", "Open Windows App", true, None::<&str>)?;
            let open_widget = MenuItem::with_id(app, "open_widget", "Compact Desktop Widget", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit D-Deck", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_app, &open_widget, &quit_item])?;

            let tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("D-Deck")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open_app" => {
                        let _ = set_window_mode(app.clone(), "app".to_string());
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "open_widget" => {
                        let _ = set_window_mode(app.clone(), "widget".to_string());
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon() {
                let _ = tray_builder.icon(icon.clone()).build(app)?;
            } else {
                let _ = tray_builder.build(app)?;
            }

            Ok(())
        });

    builder
        .invoke_handler(tauri::generate_handler![
            get_deck_data,
            save_deck_data,
            set_window_mode,
            hide_to_tray,
            set_startup_on_boot,
            pin_android_widget,
            request_android_alarm_permission
        ])
        .run(tauri::generate_context!())
        .expect("error while running D-Deck");
}
