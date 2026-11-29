//! Maskot, seçim baloncuğu ve stüdyo penceresi komutları (§5).

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::selection;
use crate::windows::bubble;
use crate::windows::mascot::{
    capture_foreground_target, ensure_mascot_shown,
    get_mascot_monitor_layout as get_monitor_layout_inner, move_mascot_window_pos,
    resize_mascot_window, toggle_user_visibility, MonitorLayoutDto,
};
use crate::windows::tray;
use crate::AppState;

#[tauri::command]
pub(crate) fn set_mascot_mode(app: AppHandle, state: State<'_, AppState>, mode: String) {
    match mode.as_str() {
        "search" => {
            capture_foreground_target(&app, &state.mascot);
            resize_mascot_window(&app, &state.mascot, 560.0, 380.0, true);
        }
        "add" => {
            capture_foreground_target(&app, &state.mascot);
            resize_mascot_window(&app, &state.mascot, 460.0, 410.0, true);
        }
        "fill" => {
            resize_mascot_window(&app, &state.mascot, 420.0, 340.0, true);
        }
        "pill" => {
            resize_mascot_window(&app, &state.mascot, 290.0, 96.0, false);
        }
        "suggest" => {
            resize_mascot_window(&app, &state.mascot, 360.0, 96.0, false);
        }
        _ => {
            resize_mascot_window(&app, &state.mascot, 100.0, 100.0, false);
        }
    }
}

/// Maskotun dairesel sağ tık menüsünü açar (R3.0g); koyunun pencere içindeki merkezini döner.
#[tauri::command]
pub(crate) fn open_mascot_radial(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<crate::windows::mascot::RadialLayout, String> {
    crate::windows::mascot::open_radial_window(&app, &state.mascot)
        .ok_or_else(|| "Maskot penceresi bulunamadı".to_string())
}

#[tauri::command]
pub(crate) fn accept_selection_bubble(app: AppHandle, state: State<'_, AppState>) {
    let text = bubble::take_pending_text(&state.bubble).unwrap_or_default();
    bubble::hide_bubble(&app, &state.bubble);
    ensure_mascot_shown(&app, &state.mascot);
    resize_mascot_window(&app, &state.mascot, 460.0, 410.0, true);
    let _ = app.emit("open-add-island", text);
}

#[tauri::command]
pub(crate) fn dismiss_selection_bubble(app: AppHandle, state: State<'_, AppState>) {
    bubble::hide_bubble(&app, &state.bubble);
}

#[tauri::command]
pub(crate) fn open_add_from_squeeze(app: AppHandle, state: State<'_, AppState>) {
    let text = selection::read_selected_text()
        .or_else(selection::read_clipboard_text)
        .unwrap_or_default();
    capture_foreground_target(&app, &state.mascot);
    ensure_mascot_shown(&app, &state.mascot);
    resize_mascot_window(&app, &state.mascot, 460.0, 410.0, true);
    let _ = app.emit("open-add-island", text);
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StudioDraftPayload {
    pub abbr: String,
    pub content: String,
    pub description: String,
}

#[tauri::command]
pub(crate) fn open_studio_with_draft(
    app: AppHandle,
    abbr: String,
    content: String,
    description: String,
) {
    tray::show_main_window(&app);
    let _ = app.emit(
        "studio-new-draft",
        StudioDraftPayload {
            abbr,
            content,
            description,
        },
    );
}

#[tauri::command]
pub(crate) fn move_mascot_window(app: AppHandle, state: State<'_, AppState>, x: i32, y: i32) {
    move_mascot_window_pos(&app, &state.mascot, x, y);
}

#[tauri::command]
pub(crate) fn get_mascot_monitor_layout(app: AppHandle) -> Result<MonitorLayoutDto, String> {
    get_monitor_layout_inner(&app)
}

#[tauri::command]
pub(crate) fn save_mascot_position(
    state: State<'_, AppState>,
    x: i32,
    y: i32,
) -> Result<(), String> {
    state
        .storage
        .set_setting("mascot_x", &x.to_string())
        .map_err(|e| e.to_string())?;
    state
        .storage
        .set_setting("mascot_y", &y.to_string())
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Ayarlar'daki anahtarların gösterdiği durum (R4.4): kullanıcı maskotu gizledi mi, pota açık mı.
#[derive(Debug, Clone, Serialize)]
pub struct MascotToggleState {
    pub mascot_shown: bool,
    pub basketball_active: bool,
}

#[tauri::command]
pub(crate) fn get_mascot_toggle_state(state: State<'_, AppState>) -> MascotToggleState {
    use std::sync::atomic::Ordering;
    MascotToggleState {
        mascot_shown: !state.mascot.user_hidden.load(Ordering::Relaxed),
        basketball_active: state.hoop.active.load(Ordering::Relaxed),
    }
}

#[tauri::command]
pub(crate) fn toggle_mascot_visible(app: AppHandle, state: State<'_, AppState>) -> bool {
    toggle_user_visibility(&app, &state.mascot)
}

#[tauri::command]
pub(crate) fn open_studio_window(app: AppHandle) {
    tray::show_main_window(&app);
}

#[tauri::command]
pub(crate) fn toggle_studio_window(app: AppHandle) -> bool {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
            return false;
        }
    }
    tray::show_main_window(&app);
    true
}

#[tauri::command]
pub(crate) fn quit_app(app: AppHandle) {
    // Yedek `RunEvent::Exit` → `record_shutdown` içinde alınır; burada ikinci kez alınmaz (R4.3)
    app.exit(0);
}
