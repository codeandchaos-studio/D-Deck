use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[cfg(desktop)]
use std::sync::{Arc, Mutex};
#[cfg(desktop)]
use std::time::{Duration, Instant};
#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, LogicalPosition, LogicalSize, WindowEvent,
};

fn default_theme() -> String { "spDark".to_string() }
fn default_notification_theme() -> String { "match".to_string() }
fn default_notification_sound() -> String { "fluent".to_string() }
fn default_true() -> bool { true }
fn default_volume() -> u32 { 90 }
fn default_snooze() -> u32 { 10 }
fn default_quiet_start() -> String { "22:30".to_string() }
fn default_quiet_end() -> String { "07:30".to_string() }
fn default_start_mode() -> String { "widget".to_string() }
fn default_close_behavior() -> String { "tray".to_string() }
fn default_opacity() -> u32 { 100 }
fn default_snap_corner() -> String { "top-right".to_string() }
fn default_startup_list() -> String { "__today".to_string() }
fn default_shortcut_toggle() -> String { "CommandOrControl+Shift+D".to_string() }
fn default_shortcut_switch() -> String { "CommandOrControl+Shift+E".to_string() }
fn default_shortcut_capture() -> String { "CommandOrControl+Shift+N".to_string() }
fn default_schema_version() -> u32 { 3 }
fn default_pomodoro_work() -> u32 { 25 }
fn default_pomodoro_break() -> u32 { 5 }
fn default_focus_mode() -> String { "pomodoro".to_string() }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubTask {
    pub id: String,
    pub title: String,
    pub completed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteItem {
    pub id: String,
    pub title: String,
    pub body: String,
    pub tag: String,
    #[serde(default)]
    pub color_index: u32,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskList {
    pub id: String,
    pub name: String,
    pub icon: String,
    #[serde(default)]
    pub color: Option<String>,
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
    #[serde(default)]
    pub pinned: Option<bool>,
    #[serde(default)]
    pub order: Option<i64>,
    pub created_at: String,
    pub completed_at: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub reminder_enabled: Option<bool>,
    pub reminder_stages: Option<ReminderStages>,
    #[serde(default)]
    pub sub_tasks: Option<Vec<SubTask>>,
    #[serde(default)]
    pub time_estimate_ms: Option<u64>,
    #[serde(default)]
    pub time_spent_ms: Option<u64>,
    #[serde(default)]
    pub tag_ids: Option<Vec<String>>,
    #[serde(default)]
    pub board_status: Option<String>,
    #[serde(default)]
    pub in_today: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_notification_theme")]
    pub notification_theme: String,
    #[serde(default = "default_notification_sound")]
    pub notification_sound: String,
    #[serde(default)]
    pub custom_sound_path: Option<String>,
    #[serde(default)]
    pub custom_sound_name: Option<String>,
    #[serde(default = "default_true")]
    pub notifications_enabled: bool,
    #[serde(default = "default_true")]
    pub sound_enabled: bool,
    #[serde(default = "default_volume")]
    pub sound_volume: u32,
    #[serde(default = "default_snooze")]
    pub snooze_minutes: u32,
    #[serde(default)]
    pub quiet_hours_enabled: bool,
    #[serde(default = "default_quiet_start")]
    pub quiet_hours_start: String,
    #[serde(default = "default_quiet_end")]
    pub quiet_hours_end: String,
    #[serde(default = "default_true")]
    pub always_on_top: bool,
    #[serde(default)]
    pub startup_on_boot: bool,
    #[serde(default)]
    pub widget_collapsed: bool,
    #[serde(default = "default_start_mode")]
    pub start_mode: String,
    #[serde(default = "default_close_behavior")]
    pub close_behavior: String,
    #[serde(default = "default_true")]
    pub auto_hide_widget_over_apps: bool,
    #[serde(default = "default_opacity")]
    pub widget_opacity: u32,
    #[serde(default = "default_snap_corner")]
    pub widget_snap_corner: String,
    #[serde(default)]
    pub widget_x: Option<f64>,
    #[serde(default)]
    pub widget_y: Option<f64>,
    #[serde(default = "default_startup_list")]
    pub default_startup_list: String,
    #[serde(default = "default_shortcut_toggle")]
    pub shortcut_toggle_widget: String,
    #[serde(default = "default_shortcut_switch")]
    pub shortcut_switch_mode: String,
    #[serde(default = "default_shortcut_capture")]
    pub shortcut_quick_capture: String,
    #[serde(default = "default_true")]
    pub auto_backup_on_update: bool,
    #[serde(default)]
    pub sync_folder_path: Option<String>,
    #[serde(default)]
    pub low_power_mode: bool,
    #[serde(default = "default_pomodoro_work")]
    pub pomodoro_work_min: u32,
    #[serde(default = "default_pomodoro_break")]
    pub pomodoro_break_min: u32,
    #[serde(default = "default_focus_mode")]
    pub focus_mode_default: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            notification_theme: default_notification_theme(),
            notification_sound: default_notification_sound(),
            custom_sound_path: None,
            custom_sound_name: None,
            notifications_enabled: true,
            sound_enabled: true,
            sound_volume: default_volume(),
            snooze_minutes: default_snooze(),
            quiet_hours_enabled: false,
            quiet_hours_start: default_quiet_start(),
            quiet_hours_end: default_quiet_end(),
            always_on_top: true,
            startup_on_boot: false,
            widget_collapsed: false,
            start_mode: default_start_mode(),
            close_behavior: default_close_behavior(),
            auto_hide_widget_over_apps: true,
            widget_opacity: default_opacity(),
            widget_snap_corner: default_snap_corner(),
            widget_x: None,
            widget_y: None,
            default_startup_list: default_startup_list(),
            shortcut_toggle_widget: default_shortcut_toggle(),
            shortcut_switch_mode: default_shortcut_switch(),
            shortcut_quick_capture: default_shortcut_capture(),
            auto_backup_on_update: true,
            sync_folder_path: None,
            low_power_mode: false,
            pomodoro_work_min: default_pomodoro_work(),
            pomodoro_break_min: default_pomodoro_break(),
            focus_mode_default: default_focus_mode(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeckData {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    #[serde(default)]
    pub lists: Vec<TaskList>,
    #[serde(default)]
    pub tasks: Vec<TaskItem>,
    #[serde(default)]
    pub notes: Vec<NoteItem>,
    #[serde(default)]
    pub settings: AppSettings,
}

impl Default for DeckData {
    fn default() -> Self {
        Self {
            schema_version: default_schema_version(),
            lists: vec![TaskList {
                id: "inbox".to_string(),
                name: "Inbox".to_string(),
                icon: "📥".to_string(),
                color: Some("#29A1AA".to_string()),
                created_at: "2026-01-01T00:00:00.000Z".to_string(),
            }],
            tasks: vec![],
            notes: vec![],
            settings: AppSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomSoundChoice {
    pub path: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataStorageInfo {
    pub data_file_path: String,
    pub legacy_found: bool,
    pub backup_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressPayload {
    pub percent: u32,
    pub downloaded_mb: String,
    pub total_mb: String,
}

#[cfg(desktop)]
#[derive(Debug, Clone)]
pub struct RuntimeState {
    pub view_mode: String,
    pub auto_hide_over_apps: bool,
    pub close_behavior: String,
    pub always_on_top: bool,
    pub widget_snap_corner: String,
    pub manual_hidden: bool,
    pub peek_over_app: bool,
    pub peek_grace_until: Option<Instant>,
    pub suppress_auto_hide_until: Option<Instant>,
    pub shortcut_toggle: String,
    pub shortcut_switch: String,
    pub shortcut_capture: String,
    pub open_app_arg: bool,
    pub hidden_since: Option<Instant>,
    pub pending_quick_capture: bool,
    pub initial_update_checked: bool,
}

#[cfg(desktop)]
impl Default for RuntimeState {
    fn default() -> Self {
        Self {
            view_mode: "widget".to_string(),
            auto_hide_over_apps: true,
            close_behavior: "tray".to_string(),
            always_on_top: true,
            widget_snap_corner: "top-right".to_string(),
            manual_hidden: false,
            peek_over_app: false,
            peek_grace_until: None,
            suppress_auto_hide_until: None,
            shortcut_toggle: default_shortcut_toggle(),
            shortcut_switch: default_shortcut_switch(),
            shortcut_capture: default_shortcut_capture(),
            open_app_arg: false,
            hidden_since: None,
            pending_quick_capture: false,
            initial_update_checked: false,
        }
    }
}

#[cfg(desktop)]
pub struct SharedRuntimeState(pub Arc<Mutex<RuntimeState>>);

fn detect_msix_packaged() -> bool {
    #[cfg(target_os = "windows")]
    {
        #[link(name = "kernel32")]
        extern "system" {
            fn GetCurrentPackageFullName(
                package_full_name_length: *mut u32,
                package_full_name: *mut u16,
            ) -> i32;
        }
        let mut len: u32 = 0;
        let rc = unsafe { GetCurrentPackageFullName(&mut len, std::ptr::null_mut()) };
        return rc == 0 || rc == 122;
    }
    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

#[cfg(target_os = "windows")]
fn prepare_windows_webview2_runtime() {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    // Ensure WebView2 writes profile state to LocalAppData rather than read-only package folders.
    if detect_msix_packaged() && env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_none() {
        if let Ok(local_app_data) = env::var("LOCALAPPDATA") {
            let wv_dir = PathBuf::from(local_app_data)
                .join("com.codeandchaos.ddeck")
                .join("EBWebView");
            let _ = fs::create_dir_all(&wv_dir);
            env::set_var("WEBVIEW2_USER_DATA_FOLDER", wv_dir);
        }
    }

    // Verify Microsoft Edge WebView2 Evergreen Runtime availability on older Windows 10 systems.
    let mut has_webview2 = false;
    for key in [
        r"HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
        r"HKLM\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
        r"HKCU\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
    ] {
        if let Ok(out) = Command::new("reg")
            .args(["query", key, "/v", "pv"])
            .creation_flags(0x08000000)
            .output()
        {
            if out.status.success() {
                has_webview2 = true;
                break;
            }
        }
    }

    if !has_webview2 {
        #[link(name = "user32")]
        extern "system" {
            fn MessageBoxW(
                hwnd: *mut std::ffi::c_void,
                text: *const u16,
                caption: *const u16,
                u_type: u32,
            ) -> i32;
        }
        let msg: Vec<u16> = "D-Deck requires the Microsoft Edge WebView2 Runtime.\n\nOpen the official Microsoft WebView2 download page now?\0"
            .encode_utf16()
            .collect();
        let cap: Vec<u16> = "D-Deck Runtime Check\0".encode_utf16().collect();
        // MB_YESNO (0x04) | MB_ICONINFORMATION (0x40), IDYES = 6
        let choice = unsafe { MessageBoxW(std::ptr::null_mut(), msg.as_ptr(), cap.as_ptr(), 0x44) };
        if choice == 6 {
            let _ = Command::new("cmd")
                .args([
                    "/C",
                    "start",
                    "",
                    "https://developer.microsoft.com/en-us/microsoft-edge/webview2/",
                ])
                .creation_flags(0x08000000)
                .spawn();
        }
    }
}

fn detect_launch_mode() -> String {
    if detect_msix_packaged() {
        return "app".to_string();
    }
    let args: Vec<String> = env::args().collect();
    if args.iter().any(|a| a == "--uninstall") {
        return "uninstall".to_string();
    }
    if args.iter().any(|a| a == "--install") {
        return "install".to_string();
    }
    if args.iter().any(|a| a == "--updated") {
        return "updated".to_string();
    }
    if let Ok(exe) = env::current_exe() {
        if let Some(name) = exe.file_name().and_then(|n| n.to_str()) {
            if name.to_lowercase().contains("setup") {
                return "install".to_string();
            }
        }
    }
    "app".to_string()
}

fn data_dir_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Unable to resolve app_data_dir: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed creating data dir: {e}"))?;
    }
    Ok(dir)
}

fn data_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir_path(app)?.join("d-deck-data.json"))
}

fn legacy_v3_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir_path(app)?.join("d-deck-v3-data.json"))
}

fn legacy_v2_file_path() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = env::var("APPDATA") {
            let p = PathBuf::from(appdata).join("d-deck").join("d-deck-data.json");
            if p.exists() {
                return Some(p);
            }
        }
    }
    None
}

fn parse_legacy_v2_json(raw: &str) -> Option<DeckData> {
    let val: serde_json::Value = serde_json::from_str(raw).ok()?;
    // If it already matches v3 schema (`lists` present and non-empty), parse directly
    if val.get("lists").and_then(|v| v.as_array()).is_some() {
        if let Ok(mut parsed) = serde_json::from_value::<DeckData>(val.clone()) {
            if parsed.lists.is_empty() {
                parsed.lists = DeckData::default().lists;
            }
            parsed.schema_version = 3;
            return Some(parsed);
        }
    }

    let mut out = DeckData::default();
    let mut list_ids: std::collections::HashSet<String> =
        out.lists.iter().map(|l| l.id.clone()).collect();

    if let Some(tasks_arr) = val.get("tasks").and_then(|v| v.as_array()) {
        for (idx, t) in tasks_arr.iter().enumerate() {
            let id = t
                .get("id")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("task-v2-{idx}"));
            let title = t
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("Untitled Task")
                .to_string();
            let notes = t
                .get("notes")
                .or_else(|| t.get("description"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let completed = t.get("completed").and_then(|v| v.as_bool()).unwrap_or(false);
            let created_at = t
                .get("createdAt")
                .and_then(|v| v.as_str())
                .unwrap_or("2026-01-01T00:00:00.000Z")
                .to_string();
            let completed_at = t
                .get("completedAt")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let due_date = t
                .get("dueDate")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let due_time = t
                .get("dueTime")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let reminder_enabled = t.get("reminderEnabled").and_then(|v| v.as_bool());
            let reminder_stages = t
                .get("reminderStages")
                .and_then(|v| serde_json::from_value::<ReminderStages>(v.clone()).ok());

            let raw_cat = t
                .get("category")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let list_id = if !raw_cat.is_empty()
                && !raw_cat.eq_ignore_ascii_case("general")
                && !raw_cat.eq_ignore_ascii_case("quick tasks")
            {
                let slug: String = raw_cat
                    .to_lowercase()
                    .chars()
                    .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
                    .collect();
                let list_id = format!("list-{}", slug.trim_matches('-'));
                if !list_ids.contains(&list_id) {
                    list_ids.insert(list_id.clone());
                    let mut chars = raw_cat.chars();
                    let label = match chars.next() {
                        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                        None => raw_cat.to_string(),
                    };
                    out.lists.push(TaskList {
                        id: list_id.clone(),
                        name: label,
                        icon: "📋".to_string(),
                        color: Some("#29A1AA".to_string()),
                        created_at: created_at.clone(),
                    });
                }
                list_id
            } else {
                "inbox".to_string()
            };

            out.tasks.push(TaskItem {
                id,
                list_id,
                title,
                notes,
                completed,
                pinned: None,
                order: None,
                created_at,
                completed_at,
                due_date,
                due_time,
                reminder_enabled,
                reminder_stages,
                sub_tasks: None,
                time_estimate_ms: None,
                time_spent_ms: None,
                tag_ids: None,
                board_status: None,
                in_today: None,
            });
        }
    }

    if let Some(s) = val.get("settings") {
        if let Some(v) = s.get("startupOnBoot").and_then(|x| x.as_bool()) {
            out.settings.startup_on_boot = v;
        }
        if let Some(v) = s.get("alwaysOnTop").and_then(|x| x.as_bool()) {
            out.settings.always_on_top = v;
        }
        if let Some(v) = s.get("notificationsEnabled").and_then(|x| x.as_bool()) {
            out.settings.notifications_enabled = v;
        }
        if let Some(v) = s.get("soundEnabled").and_then(|x| x.as_bool()) {
            out.settings.sound_enabled = v;
        }
        if let Some(v) = s.get("customSoundPath").and_then(|x| x.as_str()) {
            if !v.is_empty() {
                out.settings.custom_sound_path = Some(v.to_string());
                out.settings.custom_sound_name = Path::new(v)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n.to_string());
                out.settings.notification_sound = "custom".to_string();
            }
        }
        if let Some(v) = s.get("widgetOpacity").and_then(|x| x.as_f64()) {
            let pct = if v <= 1.0 { (v * 100.0).round() as u32 } else { v.round() as u32 };
            out.settings.widget_opacity = pct.clamp(65, 100);
        }
    }

    Some(out)
}

fn merge_deck_records(base: &mut DeckData, incoming: DeckData) {
    let mut existing_lists: std::collections::HashSet<String> =
        base.lists.iter().map(|l| l.id.clone()).collect();
    for list in incoming.lists {
        if !existing_lists.contains(&list.id) {
            existing_lists.insert(list.id.clone());
            base.lists.push(list);
        }
    }

    let mut existing_tasks: std::collections::HashSet<String> =
        base.tasks.iter().map(|t| t.id.clone()).collect();
    for task in incoming.tasks {
        if !existing_tasks.contains(&task.id) {
            existing_tasks.insert(task.id.clone());
            base.tasks.push(task);
        }
    }
}

fn create_backup_snapshot(app: &AppHandle, label: &str) {
    if let Ok(path) = data_file_path(app) {
        if !path.exists() {
            return;
        }
        if let Ok(dir) = data_dir_path(app) {
            let backups_dir = dir.join("backups");
            let _ = fs::create_dir_all(&backups_dir);
            let secs = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let backup_path = backups_dir.join(format!("d-deck-{label}-{secs}.json"));
            let _ = fs::copy(&path, &backup_path);

            // Keep only the 6 newest snapshots
            if let Ok(entries) = fs::read_dir(&backups_dir) {
                let mut files: Vec<(u64, PathBuf)> = entries
                    .filter_map(|e| e.ok())
                    .filter_map(|e| {
                        let p = e.path();
                        let modified = e
                            .metadata()
                            .ok()
                            .and_then(|m| m.modified().ok())
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_secs())
                            .unwrap_or(0);
                        Some((modified, p))
                    })
                    .collect();
                files.sort_by(|a, b| b.0.cmp(&a.0));
                for (_, old_path) in files.into_iter().skip(6) {
                    let _ = fs::remove_file(old_path);
                }
            }
        }
    }
}

fn persist_deck_to_disk(app: &AppHandle, data: &DeckData) -> Result<(), String> {
    let path = data_file_path(app)?;
    let serialized = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    let temp_path = path.with_extension("json.tmp");
    fs::write(&temp_path, &serialized).map_err(|e| e.to_string())?;
    if fs::rename(&temp_path, &path).is_err() {
        fs::write(&path, &serialized).map_err(|e| e.to_string())?;
        let _ = fs::remove_file(&temp_path);
    }

    if let Some(ref sync_dir) = data.settings.sync_folder_path {
        let trimmed = sync_dir.trim();
        if !trimmed.is_empty() {
            let sync_path = Path::new(trimmed);
            if sync_path.exists() && sync_path.is_dir() {
                let mirror_file = sync_path.join("d-deck-data.json");
                let _ = fs::write(mirror_file, &serialized);
            }
        }
    }

    Ok(())
}

fn load_or_migrate_deck_data(app: &AppHandle) -> Result<DeckData, String> {
    let main_path = data_file_path(app)?;
    let v3_path = legacy_v3_file_path(app)?;

    let mut current: Option<DeckData> = None;
    let mut dirty = false;

    if main_path.exists() {
        if let Ok(raw) = fs::read_to_string(&main_path) {
            if let Ok(parsed) = serde_json::from_str::<DeckData>(&raw) {
                current = Some(parsed);
            }
        }
    }

    if current.is_none() && v3_path.exists() {
        if let Ok(raw) = fs::read_to_string(&v3_path) {
            if let Ok(parsed) = serde_json::from_str::<DeckData>(&raw) {
                current = Some(parsed);
                dirty = true;
            }
        }
    }

    let mut resolved = current.unwrap_or_else(|| {
        dirty = true;
        DeckData::default()
    });

    if resolved.lists.is_empty() {
        resolved.lists = DeckData::default().lists;
        dirty = true;
    }

    // Check if an automated v2.3 -> v3.x migration is still needed (only auto-merge once if current store has no tasks)
    if resolved.tasks.is_empty() {
        if let Some(v2_path) = legacy_v2_file_path() {
            if let Ok(raw) = fs::read_to_string(&v2_path) {
                if let Some(v2_data) = parse_legacy_v2_json(&raw) {
                    if !v2_data.tasks.is_empty() || v2_data.lists.len() > 1 {
                        merge_deck_records(&mut resolved, v2_data);
                        dirty = true;
                    }
                }
            }
        }
    }

    if dirty || !main_path.exists() {
        resolved.schema_version = 3;
        let _ = persist_deck_to_disk(app, &resolved);
    }

    Ok(resolved)
}

#[tauri::command]
fn get_launch_mode() -> String {
    detect_launch_mode()
}

#[tauri::command]
fn is_msix_packaged() -> bool {
    detect_msix_packaged()
}

#[tauri::command]
fn get_deck_data(app: AppHandle) -> Result<DeckData, String> {
    load_or_migrate_deck_data(&app)
}

#[tauri::command]
fn save_deck_data(app: AppHandle, mut data: DeckData) -> Result<bool, String> {
    data.schema_version = 3;
    persist_deck_to_disk(&app, &data)?;

    #[cfg(desktop)]
    {
        if let Some(shared) = app.try_state::<SharedRuntimeState>() {
            if let Ok(mut st) = shared.0.lock() {
                st.auto_hide_over_apps = data.settings.auto_hide_widget_over_apps;
                st.close_behavior = data.settings.close_behavior.clone();
                st.always_on_top = data.settings.always_on_top;
                st.widget_snap_corner = data.settings.widget_snap_corner.clone();
                st.shortcut_toggle = data.settings.shortcut_toggle_widget.clone();
                st.shortcut_switch = data.settings.shortcut_switch_mode.clone();
                st.shortcut_capture = data.settings.shortcut_quick_capture.clone();
            }
        }
    }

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
fn import_legacy_v2_data(app: AppHandle) -> Result<Option<DeckData>, String> {
    if let Some(v2_path) = legacy_v2_file_path() {
        let raw = fs::read_to_string(&v2_path).map_err(|e| e.to_string())?;
        if let Some(v2_data) = parse_legacy_v2_json(&raw) {
            let mut current = load_or_migrate_deck_data(&app)?;
            merge_deck_records(&mut current, v2_data);
            persist_deck_to_disk(&app, &current)?;
            return Ok(Some(current));
        }
    }
    Ok(None)
}

#[tauri::command]
fn get_data_storage_info(app: AppHandle) -> Result<DataStorageInfo, String> {
    let path = data_file_path(&app)?;
    let dir = data_dir_path(&app)?;
    let backups_dir = dir.join("backups");
    let backup_count = fs::read_dir(backups_dir)
        .map(|entries| entries.filter_map(|e| e.ok()).count())
        .unwrap_or(0);
    Ok(DataStorageInfo {
        data_file_path: path.to_string_lossy().to_string(),
        legacy_found: legacy_v2_file_path().is_some(),
        backup_count,
    })
}

fn to_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[tauri::command]
fn save_custom_sound(app: AppHandle, source_path: String) -> Result<CustomSoundChoice, String> {
    let src = PathBuf::from(&source_path);
    if !src.exists() {
        return Err("Selected audio file was not found.".to_string());
    }
    let orig_name = src
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("custom-sound.mp3")
        .to_string();
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("mp3")
        .to_lowercase();

    let sounds_dir = data_dir_path(&app)?.join("sounds");
    if !sounds_dir.exists() {
        fs::create_dir_all(&sounds_dir).map_err(|e| e.to_string())?;
    }

    // Clear old cached chime files before storing the new selection
    if let Ok(entries) = fs::read_dir(&sounds_dir) {
        for entry in entries.filter_map(|e| e.ok()) {
            let _ = fs::remove_file(entry.path());
        }
    }

    let dest = sounds_dir.join(format!("custom-chime.{ext}"));
    fs::copy(&src, &dest).map_err(|e| format!("Failed copying audio file: {e}"))?;

    Ok(CustomSoundChoice {
        path: dest.to_string_lossy().to_string(),
        name: orig_name,
    })
}

#[tauri::command]
fn read_custom_sound_data(app: AppHandle, path: String) -> Result<String, String> {
    let mut target = PathBuf::from(&path);
    if !target.exists() {
        if let Ok(dir) = data_dir_path(&app) {
            let sounds_dir = dir.join("sounds");
            if let Ok(entries) = fs::read_dir(sounds_dir) {
                if let Some(first) = entries.filter_map(|e| e.ok()).next() {
                    target = first.path();
                }
            }
        }
    }

    if !target.exists() {
        return Err("Custom sound file not found".to_string());
    }

    let bytes = fs::read(&target).map_err(|e| e.to_string())?;
    let ext = target
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("mp3")
        .to_lowercase();
    let mime = match ext.as_str() {
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "m4a" | "aac" => "audio/mp4",
        "flac" => "audio/flac",
        _ => "audio/mpeg",
    };

    Ok(format!("data:{mime};base64,{}", to_base64(&bytes)))
}

#[cfg(target_os = "windows")]
fn install_dir_path() -> Result<PathBuf, String> {
    let local_app_data =
        env::var("LOCALAPPDATA").map_err(|_| "LOCALAPPDATA not set".to_string())?;
    Ok(PathBuf::from(local_app_data).join("D-Deck"))
}

#[cfg(target_os = "windows")]
fn create_windows_shortcut(lnk_path: &PathBuf, target_exe: &PathBuf) {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let lnk = lnk_path.to_string_lossy().replace('\'', "''");
    let target = target_exe.to_string_lossy().replace('\'', "''");
    let workdir = target_exe
        .parent()
        .map(|p| p.to_string_lossy().replace('\'', "''"))
        .unwrap_or_default();

    let script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $sc = $ws.CreateShortcut('{lnk}'); \
         $sc.TargetPath = '{target}'; \
         $sc.WorkingDirectory = '{workdir}'; \
         $sc.IconLocation = '{target},0'; \
         $sc.Save()"
    );

    let _ = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(0x08000000)
        .output();
}

#[tauri::command]
fn run_custom_install(
    app: AppHandle,
    create_desktop_shortcut: bool,
    startup_on_boot: bool,
) -> Result<String, String> {
    create_backup_snapshot(&app, "pre-install");

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;

        let install_dir = install_dir_path()?;
        if !install_dir.exists() {
            fs::create_dir_all(&install_dir).map_err(|e| e.to_string())?;
        }

        let target_exe = install_dir.join("D-Deck.exe");
        let current_exe = env::current_exe().map_err(|e| e.to_string())?;

        if current_exe != target_exe {
            // Stop any background D-Deck instance so updating D-Deck.exe succeeds cleanly
            let my_pid = std::process::id().to_string();
            let _ = Command::new("taskkill")
                .args(["/F", "/IM", "D-Deck.exe", "/FI", &format!("PID ne {my_pid}")])
                .creation_flags(0x08000000)
                .output();
            std::thread::sleep(std::time::Duration::from_millis(350));

            fs::copy(&current_exe, &target_exe).map_err(|e| format!("Failed copying app: {e}"))?;
        }

        // Start Menu Shortcut
        if let Ok(appdata) = env::var("APPDATA") {
            let start_lnk = PathBuf::from(appdata)
                .join("Microsoft\\Windows\\Start Menu\\Programs\\D-Deck.lnk");
            create_windows_shortcut(&start_lnk, &target_exe);
        }

        // Optional Desktop Shortcut
        if create_desktop_shortcut {
            if let Ok(profile) = env::var("USERPROFILE") {
                let desktop_lnk = PathBuf::from(profile).join("Desktop\\D-Deck.lnk");
                create_windows_shortcut(&desktop_lnk, &target_exe);
            }
        }

        let uninstall_cmd = format!("\"{}\" --uninstall", target_exe.to_string_lossy());
        let icon_str = format!("{},0", target_exe.to_string_lossy());
        let reg_key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\D-Deck";

        for (name, val) in [
            ("DisplayName", "D-Deck"),
            ("Publisher", "Code & Chaos"),
            ("DisplayVersion", env!("CARGO_PKG_VERSION")),
            ("URLInfoAbout", "https://codeandchaos.dpdns.org/"),
            ("DisplayIcon", &icon_str),
            ("UninstallString", &uninstall_cmd),
        ] {
            let _ = Command::new("reg")
                .args(["add", reg_key, "/v", name, "/t", "REG_SZ", "/d", val, "/f"])
                .creation_flags(0x08000000)
                .output();
        }

        if startup_on_boot {
            let _ = Command::new("reg")
                .args([
                    "add",
                    "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
                    "/v",
                    "D-Deck",
                    "/t",
                    "REG_SZ",
                    "/d",
                    &format!("\"{}\"", target_exe.to_string_lossy()),
                    "/f",
                ])
                .creation_flags(0x08000000)
                .output();
        }

        return Ok(target_exe.to_string_lossy().to_string());
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (create_desktop_shortcut, startup_on_boot);
        Ok(String::new())
    }
}

#[tauri::command]
fn launch_installed_app(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        let target_exe = install_dir_path()?.join("D-Deck.exe");
        if target_exe.exists() {
            let _ = Command::new(&target_exe).arg("--open-app").spawn();
        }
    }
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn run_custom_uninstall(app: AppHandle, delete_user_data: bool) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;

        let my_pid = std::process::id().to_string();
        let _ = Command::new("taskkill")
            .args(["/F", "/IM", "D-Deck.exe", "/FI", &format!("PID ne {my_pid}")])
            .creation_flags(0x08000000)
            .output();

        if let Ok(appdata) = env::var("APPDATA") {
            let start_lnk = PathBuf::from(appdata)
                .join("Microsoft\\Windows\\Start Menu\\Programs\\D-Deck.lnk");
            let _ = fs::remove_file(start_lnk);
        }

        if let Ok(profile) = env::var("USERPROFILE") {
            let desktop_lnk = PathBuf::from(profile).join("Desktop\\D-Deck.lnk");
            let _ = fs::remove_file(desktop_lnk);
        }

        let _ = Command::new("reg")
            .args([
                "delete",
                "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
                "/v",
                "D-Deck",
                "/f",
            ])
            .creation_flags(0x08000000)
            .output();

        let _ = Command::new("reg")
            .args([
                "delete",
                "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\D-Deck",
                "/f",
            ])
            .creation_flags(0x08000000)
            .output();

        if delete_user_data {
            if let Ok(dir) = app.path().app_data_dir() {
                let _ = fs::remove_dir_all(dir);
            }
        }

        if let Ok(install_dir) = install_dir_path() {
            let cmd_str = format!(
                "timeout /t 2 /nobreak >nul & rmdir /s /q \"{}\"",
                install_dir.to_string_lossy()
            );
            let _ = Command::new("cmd")
                .args(["/C", &cmd_str])
                .creation_flags(0x08000000)
                .spawn();
        }
    }

    #[cfg(not(target_os = "windows"))]
    let _ = (app, delete_user_data);

    Ok(())
}

#[tauri::command]
fn start_in_app_update(app: AppHandle, url: String) -> Result<bool, String> {
    if detect_msix_packaged() {
        let _ = (app, url);
        return Err("D-Deck updates are delivered through Microsoft Store.".to_string());
    }

    create_backup_snapshot(&app, "pre-update");

    #[cfg(target_os = "windows")]
    {
        use std::io::{BufRead, BufReader};
        use std::os::windows::process::CommandExt;
        use std::process::{Command, Stdio};

        let temp_exe = env::temp_dir().join("D-Deck-Update-Next.exe");
        if temp_exe.exists() {
            let _ = fs::remove_file(&temp_exe);
        }
        let target_path = temp_exe.to_string_lossy().to_string();

        std::thread::spawn(move || {
            let safe_url = url.replace('\'', "''");
            let safe_out = target_path.replace('\'', "''");
            let ps_script = format!(
                "$ProgressPreference='SilentlyContinue'; \
                 Add-Type -AssemblyName System.Net.Http; \
                 $c = New-Object System.Net.Http.HttpClient; \
                 $c.DefaultRequestHeaders.Add('User-Agent','D-Deck-Updater'); \
                 $resp = $c.GetAsync('{safe_url}', [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).Result; \
                 $resp.EnsureSuccessStatusCode() | Out-Null; \
                 $tot = $resp.Content.Headers.ContentLength; \
                 if (-not $tot) {{ $tot = 6500000 }}; \
                 $stream = $resp.Content.ReadAsStreamAsync().Result; \
                 $fs = [System.IO.File]::Create('{safe_out}'); \
                 $buf = New-Object byte[] 65536; \
                 $dl = 0; $lastPct = -1; \
                 while (($read = $stream.Read($buf, 0, $buf.Length)) -gt 0) {{ \
                   $fs.Write($buf, 0, $read); \
                   $dl += $read; \
                   $pct = [Math]::Min(100, [int](($dl * 100) / $tot)); \
                   if ($pct -ne $lastPct) {{ \
                     $lastPct = $pct; \
                     $dlMb = [Math]::Round($dl / 1MB, 1).ToString('0.0'); \
                     $totMb = [Math]::Round($tot / 1MB, 1).ToString('0.0'); \
                     Write-Output \"PROGRESS:$pct`:$dlMb`:$totMb\"; \
                   }} \
                 }} \
                 $fs.Close(); $stream.Close(); $c.Dispose(); \
                 Write-Output 'DONE';"
            );

            let child = Command::new("powershell")
                .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_script])
                .creation_flags(0x08000000)
                .stdout(Stdio::piped())
                .spawn();

            match child {
                Ok(mut proc) => {
                    if let Some(stdout) = proc.stdout.take() {
                        let reader = BufReader::new(stdout);
                        for line in reader.lines().map_while(Result::ok) {
                            if let Some(rest) = line.strip_prefix("PROGRESS:") {
                                let parts: Vec<&str> = rest.split(':').collect();
                                if parts.len() == 3 {
                                    let pct = parts[0].parse::<u32>().unwrap_or(0);
                                    let _ = app.emit(
                                        "deck:update-progress",
                                        UpdateProgressPayload {
                                            percent: pct,
                                            downloaded_mb: parts[1].to_string(),
                                            total_mb: parts[2].to_string(),
                                        },
                                    );
                                }
                            } else if line.trim() == "DONE" {
                                let _ = app.emit("deck:update-complete", ());
                            }
                        }
                    }
                    let status = proc.wait();
                    if status.map(|s| !s.success()).unwrap_or(true) {
                        let _ = app.emit("deck:update-error", "Update download failed.");
                    }
                }
                Err(e) => {
                    let _ = app.emit("deck:update-error", e.to_string());
                }
            }
        });
        return Ok(true);
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, url);
        Ok(false)
    }
}

#[tauri::command]
fn apply_update_and_restart(app: AppHandle) -> Result<(), String> {
    if detect_msix_packaged() {
        let _ = app;
        return Err("D-Deck updates are delivered through Microsoft Store.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        let temp_exe = env::temp_dir().join("D-Deck-Update-Next.exe");
        if !temp_exe.exists() {
            return Err("Downloaded update package not found".to_string());
        }
        let current_exe = env::current_exe().map_err(|e| e.to_string())?;
        let pid = std::process::id().to_string();

        Command::new(&temp_exe)
            .args([
                "--apply-update",
                &pid,
                &current_exe.to_string_lossy().to_string(),
            ])
            .spawn()
            .map_err(|e| e.to_string())?;

        app.exit(0);
    }

    #[cfg(not(target_os = "windows"))]
    let _ = app;

    Ok(())
}

#[cfg(desktop)]
fn position_widget_window(win: &tauri::WebviewWindow, settings: &AppSettings) {
    if settings.widget_snap_corner == "remember" {
        if let (Some(x), Some(y)) = (settings.widget_x, settings.widget_y) {
            let _ = win.set_position(LogicalPosition::new(x, y));
            return;
        }
    }

    if let Ok(Some(monitor)) = win.current_monitor() {
        let size = monitor.size();
        let scale = monitor.scale_factor();
        let logical_w = size.width as f64 / scale;
        let logical_h = size.height as f64 / scale;
        let (x, y) = match settings.widget_snap_corner.as_str() {
            "top-left" => (24.0, 28.0),
            "bottom-right" => ((logical_w - 316.0).max(20.0), (logical_h - 265.0).max(28.0)),
            _ => ((logical_w - 316.0).max(20.0), 32.0),
        };
        let _ = win.set_position(LogicalPosition::new(x, y));
    }
}

#[cfg(desktop)]
fn ensure_main_window(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    if let Some(win) = app.get_webview_window("main") {
        return Some(win);
    }
    let cfg = app.config().app.windows.first()?.clone();
    tauri::WebviewWindowBuilder::from_config(app, &cfg)
        .ok()?
        .visible(false)
        .build()
        .ok()
}

#[cfg(desktop)]
fn destroy_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.destroy();
    }
}

#[tauri::command]
fn get_initial_view_mode(app: AppHandle) -> String {
    #[cfg(desktop)]
    {
        if let Some(shared) = app.try_state::<SharedRuntimeState>() {
            if let Ok(st) = shared.0.lock() {
                return st.view_mode.clone();
            }
        }
    }
    #[cfg(not(desktop))]
    let _ = app;
    "app".to_string()
}

#[tauri::command]
fn claim_auto_update_check(app: AppHandle) -> bool {
    #[cfg(desktop)]
    {
        if let Some(shared) = app.try_state::<SharedRuntimeState>() {
            if let Ok(mut st) = shared.0.lock() {
                if !st.initial_update_checked {
                    st.initial_update_checked = true;
                    return true;
                }
                return false;
            }
        }
    }
    #[cfg(not(desktop))]
    let _ = app;
    true
}

#[tauri::command]
fn consume_pending_quick_capture(app: AppHandle) -> bool {
    #[cfg(desktop)]
    {
        if let Some(shared) = app.try_state::<SharedRuntimeState>() {
            if let Ok(mut st) = shared.0.lock() {
                if st.pending_quick_capture {
                    st.pending_quick_capture = false;
                    return true;
                }
            }
        }
    }
    #[cfg(not(desktop))]
    let _ = app;
    false
}

#[cfg(desktop)]
fn apply_window_mode_internal(app: &AppHandle, mode: &str, focus_window: bool) {
    let saved = load_or_migrate_deck_data(app).unwrap_or_default();

    if let Some(shared) = app.try_state::<SharedRuntimeState>() {
        if let Ok(mut st) = shared.0.lock() {
            st.view_mode = mode.to_string();
            st.manual_hidden = false;
            st.peek_over_app = false;
            st.peek_grace_until = None;
            st.hidden_since = None;
            st.suppress_auto_hide_until = Some(Instant::now() + Duration::from_millis(850));
            st.always_on_top = saved.settings.always_on_top;
            st.auto_hide_over_apps = saved.settings.auto_hide_widget_over_apps;
            st.widget_snap_corner = saved.settings.widget_snap_corner.clone();
        }
    }

    if let Some(win) = ensure_main_window(app) {
        if mode == "widget" {
            let _ = win.set_skip_taskbar(true);
            let _ = win.set_always_on_top(saved.settings.always_on_top);
            let _ = win.set_size(LogicalSize::new(296.0, 210.0));
            position_widget_window(&win, &saved.settings);
        } else {
            let _ = win.set_skip_taskbar(false);
            let _ = win.set_always_on_top(false);
            let _ = win.set_size(LogicalSize::new(1020.0, 680.0));
            let _ = win.center();
        }
        let _ = win.unminimize();
        if focus_window {
            let _ = win.show();
            let _ = win.set_focus();
        } else {
            #[cfg(target_os = "windows")]
            win_focus::show_window_no_activate(&win);
            #[cfg(not(target_os = "windows"))]
            let _ = win.show();
        }
        let _ = win.emit("deck:mode-changed", mode);
    }
}

#[tauri::command]
fn set_window_mode(app: AppHandle, mode: String) -> Result<(), String> {
    #[cfg(desktop)]
    {
        apply_window_mode_internal(&app, &mode, true);
    }
    #[cfg(not(desktop))]
    let _ = (app, mode);

    Ok(())
}

#[tauri::command]
fn sync_runtime_settings(app: AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let saved = load_or_migrate_deck_data(&app)?;
        let mut current_mode = "widget".to_string();
        if let Some(shared) = app.try_state::<SharedRuntimeState>() {
            if let Ok(mut st) = shared.0.lock() {
                current_mode = st.view_mode.clone();
                st.auto_hide_over_apps = saved.settings.auto_hide_widget_over_apps;
                st.close_behavior = saved.settings.close_behavior.clone();
                st.always_on_top = saved.settings.always_on_top;
                st.widget_snap_corner = saved.settings.widget_snap_corner.clone();
                st.shortcut_toggle = saved.settings.shortcut_toggle_widget.clone();
                st.shortcut_switch = saved.settings.shortcut_switch_mode.clone();
                st.shortcut_capture = saved.settings.shortcut_quick_capture.clone();
            }
        }
        if current_mode == "widget" {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_always_on_top(saved.settings.always_on_top);
                position_widget_window(&win, &saved.settings);
            }
        }
    }
    #[cfg(not(desktop))]
    let _ = app;
    Ok(())
}

#[tauri::command]
fn update_global_shortcuts(
    app: AppHandle,
    toggle_widget: String,
    switch_mode: String,
    quick_capture: String,
) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_global_shortcut::GlobalShortcutExt;
        let _ = app.global_shortcut().unregister_all();

        let t = if toggle_widget.trim().is_empty() {
            default_shortcut_toggle()
        } else {
            toggle_widget.trim().to_string()
        };
        let s = if switch_mode.trim().is_empty() {
            default_shortcut_switch()
        } else {
            switch_mode.trim().to_string()
        };
        let c = if quick_capture.trim().is_empty() {
            default_shortcut_capture()
        } else {
            quick_capture.trim().to_string()
        };

        if let Some(shared) = app.try_state::<SharedRuntimeState>() {
            if let Ok(mut st) = shared.0.lock() {
                st.shortcut_toggle = t.clone();
                st.shortcut_switch = s.clone();
                st.shortcut_capture = c.clone();
            }
        }

        let r1 = app.global_shortcut().register(t.as_str());
        if s != t {
            let _ = app.global_shortcut().register(s.as_str());
        }
        if c != t && c != s {
            let _ = app.global_shortcut().register(c.as_str());
        }
        return Ok(r1.is_ok());
    }
    #[cfg(not(desktop))]
    {
        let _ = (app, toggle_widget, switch_mode, quick_capture);
        Ok(false)
    }
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        if let Some(shared) = app.try_state::<SharedRuntimeState>() {
            if let Ok(mut st) = shared.0.lock() {
                st.manual_hidden = true;
                st.peek_over_app = false;
                st.hidden_since = None;
            }
        }
        // Destroy WebView2 completely so D-Deck idles in Pure Rust Background Mode (~5-8 MB RAM, 0% CPU)
        destroy_main_window(&app);
    }
    #[cfg(not(desktop))]
    let _ = app;
    Ok(())
}

#[tauri::command]
fn set_startup_on_boot(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        if let Ok(exe_path) = env::current_exe() {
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
                    .creation_flags(0x08000000)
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
                    .creation_flags(0x08000000)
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
    false
}

#[tauri::command]
fn request_android_alarm_permission() -> bool {
    true
}

#[cfg(target_os = "windows")]
fn ensure_ddeck_protocol_registered() {
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    if let Ok(exe_path) = env::current_exe() {
        let exe = exe_path.to_string_lossy().to_string();
        let cmd_val = format!("\"{}\" \"%1\"", exe);
        let _ = Command::new("reg")
            .args([
                "add",
                "HKCU\\Software\\Classes\\ddeck",
                "/ve",
                "/t",
                "REG_SZ",
                "/d",
                "URL:D-Deck Action",
                "/f",
            ])
            .creation_flags(0x08000000)
            .output();
        let _ = Command::new("reg")
            .args([
                "add",
                "HKCU\\Software\\Classes\\ddeck",
                "/v",
                "URL Protocol",
                "/t",
                "REG_SZ",
                "/d",
                "",
                "/f",
            ])
            .creation_flags(0x08000000)
            .output();
        let _ = Command::new("reg")
            .args([
                "add",
                "HKCU\\Software\\Classes\\ddeck\\shell\\open\\command",
                "/ve",
                "/t",
                "REG_SZ",
                "/d",
                &cmd_val,
                "/f",
            ])
            .creation_flags(0x08000000)
            .output();
    }
}

#[cfg(desktop)]
fn handle_protocol_args(app: &AppHandle, args: &[String]) -> bool {
    let Some(uri) = args.iter().find(|a| a.starts_with("ddeck://")) else {
        return false;
    };
    let trimmed = uri.trim_start_matches("ddeck://").trim_end_matches('/');
    let parts: Vec<&str> = trimmed.split('/').collect();
    if parts.len() < 2 {
        return true;
    }

    let action = parts[0];
    let task_id = parts[1];
    if let Ok(mut data) = load_or_migrate_deck_data(app) {
        let mut changed = false;
        if action == "done" {
            for t in &mut data.tasks {
                if t.id == task_id {
                    t.completed = true;
                    t.completed_at = Some("2026-01-01T00:00:00.000Z".to_string());
                    changed = true;
                }
            }
        } else if action == "snooze" {
            let mins: i64 = parts
                .get(2)
                .and_then(|s| s.parse::<i64>().ok())
                .unwrap_or(data.settings.snooze_minutes as i64)
                .max(1);
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                use std::process::Command;
                let script = format!(
                    "$d = (Get-Date).AddMinutes({mins}); Write-Output ($d.ToString('yyyy-MM-dd') + '|' + $d.ToString('HH:mm'))"
                );
                if let Ok(out) = Command::new("powershell")
                    .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
                    .creation_flags(0x08000000)
                    .output()
                {
                    let txt = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    let dt: Vec<&str> = txt.split('|').collect();
                    if dt.len() == 2 {
                        for t in &mut data.tasks {
                            if t.id == task_id {
                                t.due_date = Some(dt[0].to_string());
                                t.due_time = Some(dt[1].to_string());
                                t.reminder_enabled = Some(true);
                                t.reminder_stages = Some(ReminderStages::default());
                                changed = true;
                            }
                        }
                    }
                }
            }
        }
        if changed {
            let _ = persist_deck_to_disk(app, &data);
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.emit("deck:data-reloaded", ());
            }
        }
    }
    true
}

#[tauri::command]
fn send_windows_action_notification(
    title: String,
    body: String,
    task_id: String,
    snooze_minutes: u32,
) -> bool {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        ensure_ddeck_protocol_registered();
        let esc = |s: &str| -> String {
            s.replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;")
                .replace('"', "&quot;")
                .replace('\'', "&apos;")
        };
        let safe_title = esc(&title).replace('\'', "''");
        let safe_body = esc(&body).replace('\'', "''");
        let safe_id = esc(&task_id).replace('\'', "''");
        let snooze = snooze_minutes.max(1);

        std::thread::spawn(move || {
            let script = format!(
                "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; \
                 [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null; \
                 $xml = '<toast><visual><binding template=\"ToastGeneric\"><text>{safe_title}</text><text>{safe_body}</text></binding></visual><actions><action content=\"Mark Done\" activationType=\"protocol\" arguments=\"ddeck://done/{safe_id}\" /><action content=\"+{snooze}m Snooze\" activationType=\"protocol\" arguments=\"ddeck://snooze/{safe_id}/{snooze}\" /></actions></toast>'; \
                 $doc = New-Object Windows.Data.Xml.Dom.XmlDocument; \
                 $doc.LoadXml($xml); \
                 $toast = New-Object Windows.UI.Notifications.ToastNotification $doc; \
                 $appId = '{{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}}\\WindowsPowerShell\\v1.0\\powershell.exe'; \
                 [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)"
            );
            let _ = Command::new("powershell")
                .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
                .creation_flags(0x08000000)
                .output();
        });
        return true;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (title, body, task_id, snooze_minutes);
        false
    }
}

#[cfg(target_os = "windows")]
mod win_focus {
    use std::ffi::c_void;

    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> *mut c_void;
        fn GetClassNameW(hwnd: *mut c_void, lp_class_name: *mut u16, n_max_count: i32) -> i32;
        fn GetWindowThreadProcessId(hwnd: *mut c_void, lpdw_process_id: *mut u32) -> u32;
        fn ShowWindow(hwnd: *mut c_void, n_cmd_show: i32) -> i32;
    }

    pub enum ForegroundState {
        Desktop,
        OwnApp,
        Taskbar,
        OtherApp,
    }

    pub fn classify_foreground() -> ForegroundState {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return ForegroundState::Desktop;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == std::process::id() {
                return ForegroundState::OwnApp;
            }
            let mut buf = [0u16; 128];
            let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            if len > 0 {
                let class_name = String::from_utf16_lossy(&buf[..len as usize]);
                if class_name == "Progman" || class_name == "WorkerW" {
                    return ForegroundState::Desktop;
                }
                if class_name == "Shell_TrayWnd" || class_name == "NotifyIconOverflowWindow" {
                    return ForegroundState::Taskbar;
                }
            }
            ForegroundState::OtherApp
        }
    }

    pub fn show_window_no_activate(win: &tauri::WebviewWindow) {
        if let Ok(hwnd) = win.hwnd() {
            unsafe {
                // SW_SHOWNOACTIVATE (4): shows widget on desktop without stealing keyboard focus
                ShowWindow(hwnd.0 as *mut c_void, 4);
            }
        } else {
            let _ = win.show();
        }
    }

    #[repr(C)]
    #[allow(non_snake_case)]
    struct SystemTime {
        wYear: u16,
        wMonth: u16,
        wDayOfWeek: u16,
        wDay: u16,
        wHour: u16,
        wMinute: u16,
        wSecond: u16,
        wMilliseconds: u16,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetLocalTime(lp_system_time: *mut SystemTime);
    }

    fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
        let y = y - if m <= 2 { 1 } else { 0 };
        let era = if y >= 0 { y } else { y - 399 } / 400;
        let yoe = y - era * 400;
        let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        era * 146097 + doe - 719468
    }

    pub fn local_now_components() -> (i64, u32) {
        unsafe {
            let mut st = SystemTime {
                wYear: 2026,
                wMonth: 1,
                wDayOfWeek: 0,
                wDay: 1,
                wHour: 0,
                wMinute: 0,
                wSecond: 0,
                wMilliseconds: 0,
            };
            GetLocalTime(&mut st);
            let days = days_from_civil(st.wYear as i64, st.wMonth as i64, st.wDay as i64);
            let secs = days * 86400 + (st.wHour as i64) * 3600 + (st.wMinute as i64) * 60 + (st.wSecond as i64);
            let cur_min_of_day = (st.wHour as u32) * 60 + (st.wMinute as u32);
            (secs, cur_min_of_day)
        }
    }

    pub fn parse_target_epoch_secs(due_date: &str, due_time: &str) -> Option<i64> {
        let d_parts: Vec<&str> = due_date.split('-').collect();
        let t_parts: Vec<&str> = due_time.split(':').collect();
        if d_parts.len() != 3 || t_parts.len() < 2 {
            return None;
        }
        let y: i64 = d_parts[0].parse().ok()?;
        let m: i64 = d_parts[1].parse().ok()?;
        let d: i64 = d_parts[2].parse().ok()?;
        let hh: i64 = t_parts[0].parse().ok()?;
        let mm: i64 = t_parts[1].parse().ok()?;
        let days = days_from_civil(y, m, d);
        Some(days * 86400 + hh * 3600 + mm * 60)
    }

    pub fn play_background_chime(custom_sound_path: Option<&str>) {
        if let Some(p) = custom_sound_path {
            if std::path::Path::new(p).exists() {
                let escaped = p.replace('\'', "''");
                std::thread::spawn(move || {
                    use std::os::windows::process::CommandExt;
                    use std::process::Command;
                    let script = format!(
                        "Add-Type -AssemblyName PresentationCore; \
                         $mp = New-Object System.Windows.Media.MediaPlayer; \
                         $mp.Open([Uri]::new('{}')); \
                         $mp.Volume = 0.9; \
                         $mp.Play(); \
                         Start-Sleep -Seconds 4; \
                         $mp.Stop(); $mp.Close()",
                        escaped
                    );
                    let _ = Command::new("powershell")
                        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
                        .creation_flags(0x08000000)
                        .output();
                });
            }
        }
    }
}

#[cfg(desktop)]
fn handle_shortcut_action(app: &AppHandle, action: &str, shared: &Arc<Mutex<RuntimeState>>) {
    match action {
        "toggle" => {
            let (mode, was_visible) = {
                let st = shared.lock().map(|g| g.view_mode.clone()).unwrap_or_else(|_| "widget".to_string());
                let vis = app
                    .get_webview_window("main")
                    .and_then(|w| w.is_visible().ok())
                    .unwrap_or(false);
                (st, vis)
            };

            if mode == "widget" {
                if was_visible {
                    if let Ok(mut st) = shared.lock() {
                        st.manual_hidden = true;
                        st.peek_over_app = false;
                        st.hidden_since = None;
                    }
                    destroy_main_window(app);
                } else {
                    #[cfg(target_os = "windows")]
                    let on_other_app = matches!(
                        win_focus::classify_foreground(),
                        win_focus::ForegroundState::OtherApp | win_focus::ForegroundState::Taskbar
                    );
                    #[cfg(not(target_os = "windows"))]
                    let on_other_app = false;

                    apply_window_mode_internal(app, "widget", true);
                    if let Ok(mut st) = shared.lock() {
                        st.manual_hidden = false;
                        st.peek_over_app = on_other_app;
                        st.peek_grace_until = Some(Instant::now() + Duration::from_millis(950));
                        st.hidden_since = None;
                    }
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.set_always_on_top(true);
                    }
                }
            } else if was_visible {
                apply_window_mode_internal(app, "widget", true);
            } else {
                #[cfg(target_os = "windows")]
                let on_other_app = matches!(
                    win_focus::classify_foreground(),
                    win_focus::ForegroundState::OtherApp | win_focus::ForegroundState::Taskbar
                );
                #[cfg(not(target_os = "windows"))]
                let on_other_app = false;

                apply_window_mode_internal(app, "widget", true);
                if on_other_app {
                    if let Ok(mut st) = shared.lock() {
                        st.peek_over_app = true;
                        st.peek_grace_until = Some(Instant::now() + Duration::from_millis(950));
                    }
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.set_always_on_top(true);
                    }
                }
            }
        }
        "switch" => {
            let mode = shared.lock().map(|g| g.view_mode.clone()).unwrap_or_else(|_| "widget".to_string());
            let next = if mode == "widget" { "app" } else { "widget" };
            apply_window_mode_internal(app, next, true);
        }
        "capture" => {
            let mode = shared.lock().map(|g| g.view_mode.clone()).unwrap_or_else(|_| "widget".to_string());
            let was_destroyed = app.get_webview_window("main").is_none();
            if was_destroyed {
                if let Ok(mut st) = shared.lock() {
                    st.pending_quick_capture = true;
                }
            }
            apply_window_mode_internal(app, &mode, true);
            if mode == "widget" {
                #[cfg(target_os = "windows")]
                let on_other_app = matches!(
                    win_focus::classify_foreground(),
                    win_focus::ForegroundState::OtherApp | win_focus::ForegroundState::Taskbar
                );
                #[cfg(not(target_os = "windows"))]
                let on_other_app = false;

                if let Ok(mut st) = shared.lock() {
                    st.manual_hidden = false;
                    st.peek_over_app = on_other_app;
                    st.peek_grace_until = Some(Instant::now() + Duration::from_millis(1200));
                }
            }
            if let Some(win) = app.get_webview_window("main") {
                if mode == "widget" {
                    let _ = win.set_always_on_top(true);
                }
                let _ = win.emit("deck:quick-capture", ());
            }
        }
        _ => {}
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    prepare_windows_webview2_runtime();

    let _launch_mode = detect_launch_mode();

    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init());

    #[cfg(desktop)]
    {
        let open_app_flag = env::args().any(|a| a == "--open-app");
        let shared_state = Arc::new(Mutex::new(RuntimeState {
            open_app_arg: open_app_flag,
            ..RuntimeState::default()
        }));

        builder = builder.manage(SharedRuntimeState(shared_state.clone()));

        if _launch_mode != "install" && _launch_mode != "uninstall" {
            builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
                if handle_protocol_args(app, &argv) {
                    return;
                }
                // Another shortcut/process launch focuses the existing Windows App cleanly
                apply_window_mode_internal(app, "app", true);
            }));
        }

        let handler_state = shared_state.clone();
        builder = builder
            .plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(move |app, shortcut, event| {
                        if event.state() != tauri_plugin_global_shortcut::ShortcutState::Pressed {
                            return;
                        }
                        use std::str::FromStr;
                        use tauri_plugin_global_shortcut::Shortcut;

                        let (t_str, s_str, c_str) = match handler_state.lock() {
                            Ok(st) => (
                                st.shortcut_toggle.clone(),
                                st.shortcut_switch.clone(),
                                st.shortcut_capture.clone(),
                            ),
                            Err(_) => return,
                        };

                        if Shortcut::from_str(&t_str).ok().as_ref() == Some(shortcut) {
                            handle_shortcut_action(app, "toggle", &handler_state);
                        } else if Shortcut::from_str(&s_str).ok().as_ref() == Some(shortcut) {
                            handle_shortcut_action(app, "switch", &handler_state);
                        } else if Shortcut::from_str(&c_str).ok().as_ref() == Some(shortcut) {
                            handle_shortcut_action(app, "capture", &handler_state);
                        }
                    })
                    .build(),
            )
            .on_window_event(|win, event| {
                if win.label() != "main" {
                    return;
                }
                match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        let mode = detect_launch_mode();
                        if mode == "install" || mode == "uninstall" {
                            return;
                        }
                        api.prevent_close();
                        let app = win.app_handle();
                        let close_behavior = app
                            .try_state::<SharedRuntimeState>()
                            .and_then(|s| s.0.lock().ok().map(|st| st.close_behavior.clone()))
                            .unwrap_or_else(|| "tray".to_string());
                        if close_behavior == "widget" {
                            apply_window_mode_internal(app, "widget", false);
                        } else {
                            let _ = hide_to_tray(app.clone());
                        }
                    }
                    WindowEvent::Moved(pos) => {
                        let app = win.app_handle();
                        let is_widget = app
                            .try_state::<SharedRuntimeState>()
                            .and_then(|s| s.0.lock().ok().map(|st| st.view_mode == "widget"))
                            .unwrap_or(false);
                        if is_widget {
                            if let Ok(scale) = win.scale_factor() {
                                let lx = (pos.x as f64 / scale).round();
                                let ly = (pos.y as f64 / scale).round();
                                if lx > -2000.0 && ly > -2000.0 {
                                    if let Ok(mut data) = load_or_migrate_deck_data(app) {
                                        if data.settings.widget_snap_corner == "remember" {
                                            data.settings.widget_x = Some(lx);
                                            data.settings.widget_y = Some(ly);
                                            let _ = persist_deck_to_disk(app, &data);
                                        }
                                    }
                                }
                            }
                        }
                    }
                    _ => {}
                }
            })
            .setup(move |app| {
                let mode = detect_launch_mode();

                if mode == "install" || mode == "uninstall" {
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.set_size(LogicalSize::new(540.0, 410.0));
                        let _ = win.set_resizable(false);
                        let _ = win.set_skip_taskbar(false);
                        let _ = win.center();
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                    return Ok(());
                }

                let startup_args: Vec<String> = env::args().collect();
                let _ = handle_protocol_args(app.handle(), &startup_args);
                #[cfg(target_os = "windows")]
                ensure_ddeck_protocol_registered();

                let loaded = load_or_migrate_deck_data(app.handle()).unwrap_or_default();
                if let Ok(mut st) = shared_state.lock() {
                    st.auto_hide_over_apps = loaded.settings.auto_hide_widget_over_apps;
                    st.close_behavior = loaded.settings.close_behavior.clone();
                    st.always_on_top = loaded.settings.always_on_top;
                    st.widget_snap_corner = loaded.settings.widget_snap_corner.clone();
                    st.shortcut_toggle = loaded.settings.shortcut_toggle_widget.clone();
                    st.shortcut_switch = loaded.settings.shortcut_switch_mode.clone();
                    st.shortcut_capture = loaded.settings.shortcut_quick_capture.clone();
                }

                use tauri_plugin_global_shortcut::GlobalShortcutExt;
                let t = loaded.settings.shortcut_toggle_widget.clone();
                let s = loaded.settings.shortcut_switch_mode.clone();
                let c = loaded.settings.shortcut_quick_capture.clone();
                let _ = app.global_shortcut().register(t.as_str());
                if s != t {
                    let _ = app.global_shortcut().register(s.as_str());
                }
                if c != t && c != s {
                    let _ = app.global_shortcut().register(c.as_str());
                }

                let open_app = MenuItem::with_id(app, "open_app", "Open Windows App", true, None::<&str>)?;
                let open_widget = MenuItem::with_id(app, "open_widget", "Compact Desktop Widget", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(app, "quit", "Quit D-Deck", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&open_app, &open_widget, &quit_item])?;

                let tray_builder = TrayIconBuilder::new()
                    .menu(&menu)
                    .tooltip("D-Deck")
                    .show_menu_on_left_click(false)
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            apply_window_mode_internal(tray.app_handle(), "app", true);
                        }
                    })
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "open_app" => {
                            apply_window_mode_internal(app, "app", true);
                        }
                        "open_widget" => {
                            apply_window_mode_internal(app, "widget", true);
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

                // Apply initial window state according to CLI flag or user Start Mode preference
                let open_app_arg = shared_state.lock().map(|g| g.open_app_arg).unwrap_or(false);
                if mode == "updated" || open_app_arg || loaded.settings.start_mode == "app" {
                    apply_window_mode_internal(app.handle(), "app", true);
                } else if loaded.settings.start_mode == "tray" {
                    if let Ok(mut st) = shared_state.lock() {
                        st.view_mode = "widget".to_string();
                        st.manual_hidden = true;
                        st.hidden_since = None;
                    }
                    destroy_main_window(app.handle());
                } else {
                    apply_window_mode_internal(app.handle(), "widget", false);
                }

                // Auto-hide compact widget over active apps (Chrome / VS Code / YouTube) & release WebView2 in Pure Rust Background Mode
                #[cfg(target_os = "windows")]
                {
                    let app_handle = app.handle().clone();
                    let monitor_state = shared_state.clone();
                    std::thread::spawn(move || loop {
                        std::thread::sleep(Duration::from_millis(320));

                        let snapshot = match monitor_state.lock() {
                            Ok(st) => st.clone(),
                            Err(_) => continue,
                        };

                        if snapshot.view_mode != "widget" || !snapshot.auto_hide_over_apps {
                            continue;
                        }

                        if let Some(until) = snapshot.suppress_auto_hide_until {
                            if Instant::now() < until {
                                continue;
                            }
                        }

                        let maybe_win = app_handle.get_webview_window("main");
                        let is_visible = maybe_win.as_ref().and_then(|w| w.is_visible().ok()).unwrap_or(false);

                        match win_focus::classify_foreground() {
                            win_focus::ForegroundState::Desktop => {
                                if snapshot.peek_over_app {
                                    if let Ok(mut st) = monitor_state.lock() {
                                        st.peek_over_app = false;
                                        st.peek_grace_until = None;
                                    }
                                    if let Some(ref win) = maybe_win {
                                        let _ = win.set_always_on_top(snapshot.always_on_top);
                                    }
                                }
                                if let Ok(mut st) = monitor_state.lock() {
                                    st.hidden_since = None;
                                }
                                if !snapshot.manual_hidden && !is_visible {
                                    if maybe_win.is_some() {
                                        if let Some(ref win) = maybe_win {
                                            let _ = win.set_always_on_top(snapshot.always_on_top);
                                            win_focus::show_window_no_activate(win);
                                        }
                                    } else {
                                        apply_window_mode_internal(&app_handle, "widget", false);
                                    }
                                }
                            }
                            win_focus::ForegroundState::OwnApp => {
                                if snapshot.peek_over_app {
                                    if let Ok(mut st) = monitor_state.lock() {
                                        st.peek_grace_until = None;
                                    }
                                }
                            }
                            win_focus::ForegroundState::Taskbar => {}
                            win_focus::ForegroundState::OtherApp => {
                                if snapshot.peek_over_app {
                                    if let Some(grace) = snapshot.peek_grace_until {
                                        if Instant::now() < grace {
                                            continue;
                                        }
                                    }
                                    if let Ok(mut st) = monitor_state.lock() {
                                        st.peek_over_app = false;
                                        st.peek_grace_until = None;
                                        st.hidden_since = Some(Instant::now());
                                    }
                                    if let Some(ref win) = maybe_win {
                                        let _ = win.set_always_on_top(snapshot.always_on_top);
                                        let _ = win.hide();
                                    }
                                } else if is_visible {
                                    if let Some(ref win) = maybe_win {
                                        let _ = win.hide();
                                    }
                                    if let Ok(mut st) = monitor_state.lock() {
                                        st.hidden_since = Some(Instant::now());
                                    }
                                } else if maybe_win.is_some() {
                                    if let Some(since) = snapshot.hidden_since {
                                        if since.elapsed() >= Duration::from_secs(3) {
                                            if let Ok(mut st) = monitor_state.lock() {
                                                st.hidden_since = None;
                                            }
                                            destroy_main_window(&app_handle);
                                        }
                                    }
                                }
                            }
                        }
                    });

                    // Pure Rust Background Reminder Ticker (15s interval; runs even when WebView2 is destroyed at ~5 MB RAM)
                    let reminder_app = app.handle().clone();
                    std::thread::spawn(move || loop {
                        std::thread::sleep(Duration::from_secs(15));
                        let ui_visible = reminder_app
                            .get_webview_window("main")
                            .and_then(|w| w.is_visible().ok())
                            .unwrap_or(false);
                        if ui_visible {
                            continue;
                        }
                        let Ok(mut data) = load_or_migrate_deck_data(&reminder_app) else {
                            continue;
                        };
                        if !data.settings.notifications_enabled {
                            continue;
                        }
                        let (now_secs, cur_min) = win_focus::local_now_components();
                        if data.settings.quiet_hours_enabled {
                            let parse_m = |s: &str| -> Option<u32> {
                                let p: Vec<&str> = s.split(':').collect();
                                Some(p.first()?.parse::<u32>().ok()? * 60 + p.get(1)?.parse::<u32>().ok()?)
                            };
                            if let (Some(sm), Some(em)) = (
                                parse_m(&data.settings.quiet_hours_start),
                                parse_m(&data.settings.quiet_hours_end),
                            ) {
                                let quiet = if sm <= em {
                                    cur_min >= sm && cur_min < em
                                } else {
                                    cur_min >= sm || cur_min < em
                                };
                                if quiet {
                                    continue;
                                }
                            }
                        }

                        let snooze_min = data.settings.snooze_minutes.max(1);
                        let mut mutated = false;
                        let custom_sound = if data.settings.sound_enabled
                            && data.settings.notification_sound == "custom"
                        {
                            data.settings.custom_sound_path.clone()
                        } else {
                            None
                        };

                        for t in &mut data.tasks {
                            if t.completed || !t.reminder_enabled.unwrap_or(false) {
                                continue;
                            }
                            let (Some(ref dd), Some(ref dt)) = (t.due_date.as_ref(), t.due_time.as_ref()) else {
                                continue;
                            };
                            let Some(target_secs) = win_focus::parse_target_epoch_secs(dd, dt) else {
                                continue;
                            };
                            let diff_sec = target_secs - now_secs;
                            let stages = t.reminder_stages.get_or_insert_with(ReminderStages::default);

                            if (20..=70).contains(&diff_sec) && !stages.pre1.unwrap_or(false) {
                                stages.pre1 = Some(true);
                                mutated = true;
                                send_windows_action_notification(
                                    "D-Deck (Upcoming in 1m)".to_string(),
                                    t.title.clone(),
                                    t.id.clone(),
                                    snooze_min,
                                );
                                win_focus::play_background_chime(custom_sound.as_deref());
                            } else if (-35..=15).contains(&diff_sec) && !stages.exact.unwrap_or(false) {
                                stages.exact = Some(true);
                                mutated = true;
                                send_windows_action_notification(
                                    "D-Deck Reminder".to_string(),
                                    format!("{} ({})", t.title, dt),
                                    t.id.clone(),
                                    snooze_min,
                                );
                                win_focus::play_background_chime(custom_sound.as_deref());
                            } else if diff_sec <= -45 {
                                let overdue_min = (diff_sec.abs() / 60) as u32;
                                if overdue_min >= 1 && stages.last_minute_notified != Some(overdue_min) {
                                    stages.last_minute_notified = Some(overdue_min);
                                    mutated = true;
                                    send_windows_action_notification(
                                        format!("D-Deck Reminder (+{}m)", overdue_min),
                                        t.title.clone(),
                                        t.id.clone(),
                                        snooze_min,
                                    );
                                    win_focus::play_background_chime(custom_sound.as_deref());
                                }
                            }
                        }

                        if mutated {
                            let _ = persist_deck_to_disk(&reminder_app, &data);
                        }
                    });
                }

                Ok(())
            });
    }

    let app = builder
        .invoke_handler(tauri::generate_handler![
            get_launch_mode,
            is_msix_packaged,
            get_initial_view_mode,
            claim_auto_update_check,
            consume_pending_quick_capture,
            get_deck_data,
            save_deck_data,
            import_legacy_v2_data,
            get_data_storage_info,
            save_custom_sound,
            read_custom_sound_data,
            run_custom_install,
            launch_installed_app,
            run_custom_uninstall,
            start_in_app_update,
            apply_update_and_restart,
            set_window_mode,
            sync_runtime_settings,
            update_global_shortcuts,
            hide_to_tray,
            set_startup_on_boot,
            pin_android_widget,
            request_android_alarm_permission,
            send_windows_action_notification
        ])
        .build(tauri::generate_context!())
        .expect("error while building D-Deck");

    app.run(|_app_handle, event| {
        #[cfg(desktop)]
        if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
            if code.is_none() {
                api.prevent_exit();
            }
        }
    });
}
