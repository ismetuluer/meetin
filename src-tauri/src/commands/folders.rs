//! Klasör komutları.

use tauri::State;

use crate::db::{FolderAbbrSeparator, FolderDeleteSnapshot, FolderRecord, FolderTrashItem};
use crate::AppState;

#[tauri::command]
pub(crate) fn list_folders(state: State<'_, AppState>) -> Result<Vec<FolderRecord>, String> {
    state.storage.list_folders().map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn create_folder(
    state: State<'_, AppState>,
    name: String,
    parent_id: Option<i64>,
    color: Option<String>,
) -> Result<FolderRecord, String> {
    state
        .storage
        .create_folder(&name, parent_id, color.as_deref())
        .map_err(|e| e.to_string())
}

/// Klasör kısaltmasının içeriği klasör yapısına bağlıdır (R4.12); değişince eşleyici yenilenir.
fn reload(state: &State<'_, AppState>) -> Result<(), String> {
    state
        .hook
        .reload_matcher(&state.storage)
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Klasörü alt klasörleriyle siler; geri almak için anlık görüntü döner (R4.12).
#[tauri::command]
pub(crate) fn delete_folder(
    state: State<'_, AppState>,
    id: i64,
) -> Result<FolderDeleteSnapshot, String> {
    let snap = state.storage.delete_folder(id).map_err(|e| e.to_string())?;
    reload(&state)?;
    Ok(snap)
}

/// Çöp kutusundaki klasörü ifadeleriyle geri getirir (R4.12; Geri al / Ctrl+Z da bunu kullanır).
#[tauri::command]
pub(crate) fn restore_folder_from_trash(
    state: State<'_, AppState>,
    trash_id: i64,
) -> Result<(), String> {
    state
        .storage
        .restore_folder_from_trash(trash_id)
        .map_err(|e| e.to_string())?;
    reload(&state)
}

/// Çöp kutusundaki silinmiş klasörler (R4.12).
#[tauri::command]
pub(crate) fn list_folder_trash(
    state: State<'_, AppState>,
) -> Result<Vec<FolderTrashItem>, String> {
    state.storage.list_folder_trash().map_err(|e| e.to_string())
}

/// Klasörü çöp kutusundan kalıcı siler; ifadeleri çöpte kalır (R4.12).
#[tauri::command]
pub(crate) fn delete_folder_trash_entry(
    state: State<'_, AppState>,
    trash_id: i64,
) -> Result<(), String> {
    state
        .storage
        .delete_folder_trash_entry(trash_id)
        .map_err(|e| e.to_string())
}

/// Klasör kısaltmasını ayarlar; boş değer kaldırır (R4.12).
#[tauri::command]
pub(crate) fn set_folder_abbr(
    state: State<'_, AppState>,
    id: i64,
    abbr: Option<String>,
) -> Result<FolderRecord, String> {
    let rec = state
        .storage
        .set_folder_abbr(id, abbr.as_deref())
        .map_err(|e| e.to_string())?;
    reload(&state)?;
    Ok(rec)
}

/// Klasör kısaltması ayarları: ayraç ve alt klasörler dahil mi (R4.12).
#[derive(serde::Serialize, serde::Deserialize)]
pub(crate) struct FolderAbbrSettings {
    separator: String,
    include_subfolders: bool,
}

#[tauri::command]
pub(crate) fn get_folder_abbr_settings(
    state: State<'_, AppState>,
) -> Result<FolderAbbrSettings, String> {
    let get = |k: &str| state.storage.get_setting(k).map_err(|e| e.to_string());
    let sep = FolderAbbrSeparator::parse(get(crate::db::FOLDER_ABBR_SEPARATOR_KEY)?.as_deref());
    let sub = get(crate::db::FOLDER_ABBR_SUBFOLDERS_KEY)?.as_deref() != Some("false");
    Ok(FolderAbbrSettings {
        separator: sep.as_str().to_string(),
        include_subfolders: sub,
    })
}

#[tauri::command]
pub(crate) fn set_folder_abbr_settings(
    state: State<'_, AppState>,
    settings: FolderAbbrSettings,
) -> Result<(), String> {
    let sep = FolderAbbrSeparator::parse(Some(settings.separator.as_str()));
    if sep.as_str() != settings.separator {
        return Err(format!("Geçersiz ayraç: {}", settings.separator));
    }
    state
        .storage
        .set_setting(crate::db::FOLDER_ABBR_SEPARATOR_KEY, sep.as_str())
        .map_err(|e| e.to_string())?;
    state
        .storage
        .set_setting(
            crate::db::FOLDER_ABBR_SUBFOLDERS_KEY,
            if settings.include_subfolders {
                "true"
            } else {
                "false"
            },
        )
        .map_err(|e| e.to_string())?;
    reload(&state)
}

/// Klasörü başka klasörün altına ya da en üste taşır (R4.11, döngü engelli).
#[tauri::command]
pub(crate) fn move_folder(
    state: State<'_, AppState>,
    id: i64,
    parent_id: Option<i64>,
) -> Result<(), String> {
    state
        .storage
        .move_folder(id, parent_id)
        .map_err(|e| e.to_string())?;
    reload(&state)
}

#[tauri::command]
pub(crate) fn update_folder(
    state: State<'_, AppState>,
    id: i64,
    name: Option<String>,
    color: Option<String>,
) -> Result<FolderRecord, String> {
    let color_arg = color.map(|c| if c.trim().is_empty() { None } else { Some(c) });
    let color_ref = color_arg.as_ref().map(|opt| opt.as_deref());
    state
        .storage
        .update_folder(id, name.as_deref(), color_ref)
        .map_err(|e| e.to_string())
}
