#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::thread;
use std::time::Duration;

fn handle_silent_update_args() -> bool {
    let args: Vec<String> = env::args().collect();
    if let Some(idx) = args.iter().position(|a| a == "--apply-update") {
        if let (Some(pid_str), Some(target_str)) = (args.get(idx + 1), args.get(idx + 2)) {
            let pid = pid_str.clone();
            let target = PathBuf::from(target_str);

            // Wait cleanly until the previous running D-Deck process exits
            for _ in 0..20 {
                #[cfg(target_os = "windows")]
                {
                    use std::os::windows::process::CommandExt;
                    let out = Command::new("tasklist")
                        .args(["/FI", &format!("PID eq {pid}")])
                        .creation_flags(0x08000000)
                        .output();
                    if let Ok(res) = out {
                        let txt = String::from_utf8_lossy(&res.stdout);
                        if !txt.contains(&pid) {
                            break;
                        }
                    }
                }
                thread::sleep(Duration::from_millis(300));
            }

            if let Ok(current_exe) = env::current_exe() {
                for _ in 0..10 {
                    if fs::copy(&current_exe, &target).is_ok() {
                        break;
                    }
                    thread::sleep(Duration::from_millis(300));
                }
            }

            let _ = Command::new(&target).arg("--updated").spawn();
            return true;
        }
    }
    false
}

fn main() {
    if handle_silent_update_args() {
        return;
    }
    d_deck_lib::run();
}
