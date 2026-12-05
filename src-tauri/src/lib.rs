use serde::{Deserialize, Serialize};
use std::env;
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressPayload {
    pub percent: u32,
    pub downloaded_mb: String,
    pub total_mb: String,
}

fn detect_launch_mode() -> String {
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
fn get_launch_mode() -> String {
    detect_launch_mode()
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
fn run_custom_install(create_desktop_shortcut: bool, startup_on_boot: bool) -> Result<String, String> {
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

        // Register Windows Apps & Features Uninstall entry (No generic wizard)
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

        // Startup registration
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
            let mode = detect_launch_mode();

            if mode == "install" || mode == "uninstall" {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.set_size(LogicalSize::new(540.0, 410.0));
                    let _ = win.set_resizable(false);
                    let _ = win.set_skip_taskbar(false);
                    let _ = win.center();
                }
                return Ok(());
            }

            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            let _ = app.global_shortcut().register("CommandOrControl+Shift+D");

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
            get_launch_mode,
            get_deck_data,
            save_deck_data,
            run_custom_install,
            launch_installed_app,
            run_custom_uninstall,
            start_in_app_update,
            apply_update_and_restart,
            set_window_mode,
            hide_to_tray,
            set_startup_on_boot,
            pin_android_widget,
            request_android_alarm_permission
        ])
        .run(tauri::generate_context!())
        .expect("error while running D-Deck");
}
