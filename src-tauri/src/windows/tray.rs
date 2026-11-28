//! Sistem tepsisi simgesi ve menüsü (§5.1.1, M1.8).

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::windows::{backdrop, theme};
use crate::AppState;

pub const TRAY_ID: &str = "meetin-tray";
const MENU_OPEN: &str = "tray_open";
const MENU_PAUSE: &str = "tray_pause";
const MENU_QUIT: &str = "tray_quit";

const ICON_ACTIVE: &[u8] = include_bytes!("../../icons/tray.png");
const ICON_PAUSED: &[u8] = include_bytes!("../../icons/tray-paused.png");

pub fn setup_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, MENU_OPEN, "Meetin'i Aç", true, None::<&str>)?;
    let pause_item = MenuItem::with_id(app, MENU_PAUSE, "Duraklat", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, MENU_QUIT, "Çıkış", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open_item, &pause_item, &quit_item])?;

    let icon = Image::from_bytes(ICON_ACTIVE)?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("Meetin — Etkin")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            MENU_OPEN => {
                show_main_window(app);
            }
            MENU_PAUSE => {
                let state = app.state::<AppState>();
                let paused = state.hook.toggle_paused();
                update_tray_paused(app, paused);
                let _ = app.emit("engine-status-changed", paused);
            }
            MENU_QUIT => {
                // Yedek `RunEvent::Exit` → `record_shutdown` içinde alınır (R4.3)
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(win) = app.get_webview_window("main") {
        backdrop::sync_app_windows(app, theme::read_system_theme().dark);
        let _ = win.show();
        let _ = win.unminimize();
        fit_main_window_to_work_area(app);
        let _ = win.set_focus();
    }
}

/// Ana pencereyi bulunduğu ekranın çalışma alanına sığdırır (R4.4): görev çubuğunun
/// arkasına ya da ekran dışına taşmaz. Büyütülmüş pencereye dokunulmaz.
pub fn fit_main_window_to_work_area<R: Runtime>(app: &AppHandle<R>) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    if win.is_maximized().unwrap_or(false) || win.is_minimized().unwrap_or(false) {
        return;
    }
    let (Ok(Some(monitor)), Ok(pos), Ok(outer), Ok(inner)) = (
        win.current_monitor(),
        win.outer_position(),
        win.outer_size(),
        win.inner_size(),
    ) else {
        return;
    };
    let area = monitor.work_area();
    let (fit_pos, fit_w, fit_h) = fit_rect(
        (pos.x, pos.y, outer.width, outer.height),
        (
            area.position.x,
            area.position.y,
            area.size.width,
            area.size.height,
        ),
    );
    if fit_w != outer.width || fit_h != outer.height {
        // set_size iç boyutu alır; çerçeve payı korunur
        let frame_w = outer.width.saturating_sub(inner.width);
        let frame_h = outer.height.saturating_sub(inner.height);
        let _ = win.set_size(tauri::PhysicalSize::new(
            fit_w.saturating_sub(frame_w),
            fit_h.saturating_sub(frame_h),
        ));
    }
    if fit_pos != (pos.x, pos.y) {
        let _ = win.set_position(tauri::PhysicalPosition::new(fit_pos.0, fit_pos.1));
    }
}

/// Pencere dikdörtgenini (x, y, w, h) çalışma alanına sığdırır; konum ve boyut döner.
fn fit_rect(win: (i32, i32, u32, u32), area: (i32, i32, u32, u32)) -> ((i32, i32), u32, u32) {
    let (x, y, w, h) = win;
    let (ax, ay, aw, ah) = area;
    let w = w.min(aw);
    let h = h.min(ah);
    let max_x = ax + aw as i32 - w as i32;
    let max_y = ay + ah as i32 - h as i32;
    ((x.clamp(ax, max_x), y.clamp(ay, max_y)), w, h)
}

pub fn update_tray_paused<R: Runtime>(app: &AppHandle<R>, paused: bool) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let bytes = if paused { ICON_PAUSED } else { ICON_ACTIVE };
        if let Ok(img) = Image::from_bytes(bytes) {
            let _ = tray.set_icon(Some(img));
        }
        let tip = if paused {
            "Meetin — Duraklatıldı"
        } else {
            "Meetin — Etkin"
        };
        let _ = tray.set_tooltip(Some(tip));

        if let (Ok(open_i), Ok(pause_i), Ok(quit_i)) = (
            MenuItem::with_id(app, MENU_OPEN, "Meetin'i Aç", true, None::<&str>),
            MenuItem::with_id(
                app,
                MENU_PAUSE,
                if paused { "Sürdür" } else { "Duraklat" },
                true,
                None::<&str>,
            ),
            MenuItem::with_id(app, MENU_QUIT, "Çıkış", true, None::<&str>),
        ) {
            if let Ok(menu) = Menu::with_items(app, &[&open_i, &pause_i, &quit_i]) {
                let _ = tray.set_menu(Some(menu));
            }
        }
    }
}

#[cfg(test)]
mod fit_tests {
    use super::fit_rect;

    #[test]
    fn window_below_taskbar_moves_up() {
        // 1920x1032 çalışma alanı (görev çubuğu 48 px); pencere altı 1050'de
        assert_eq!(
            fit_rect((200, 200, 1225, 850), (0, 0, 1920, 1032)),
            ((200, 182), 1225, 850)
        );
    }

    #[test]
    fn oversized_window_shrinks_to_area() {
        assert_eq!(
            fit_rect((-50, -20, 2400, 1200), (0, 0, 1920, 1032)),
            ((0, 0), 1920, 1032)
        );
    }

    #[test]
    fn fitting_window_is_unchanged() {
        assert_eq!(
            fit_rect((100, 50, 900, 600), (0, 0, 1920, 1032)),
            ((100, 50), 900, 600)
        );
    }

    #[test]
    fn second_monitor_area_is_respected() {
        assert_eq!(
            fit_rect((1900, 10, 800, 600), (1920, 0, 1280, 984)),
            ((1920, 10), 800, 600)
        );
    }
}
