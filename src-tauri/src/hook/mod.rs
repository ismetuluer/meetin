//! Windows düşük seviye klavye/fare kancası (`WH_KEYBOARD_LL` + `WH_MOUSE_LL`, §3.1, §7.4, M1.5).
//!
//! - Kanca ayrı iş parçacığında mesaj döngüsüyle çalışır.
//! - Kanca geri çağrısı bloklamaz (< 1 ms); ağır iş (enjeksiyon, DB istatistik)
//!   kanal üzerinden çalışan iş parçacığına aktarılır.
//! - Kendi enjekte ettiğimiz olaylar `INJECTED_EXTRA_INFO` imzasıyla yok sayılır.
//! - Tuş vuruşları ASLA diske veya loga yazılmaz.

pub mod buffer;
pub mod focus;
pub mod gate;
pub mod probe;
mod proc_cache;
pub mod watchdog;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock, RwLock};
use std::thread;
use std::time::Instant;

use chrono::Local;
use serde::{Deserialize, Serialize};

use crate::db::Storage;
use crate::inject;
use crate::matcher::case::{normalize_abbr, tr_lower};
use crate::matcher::{is_trigger_char, ActiveContext, MatchResult, Matcher, SuggestionItem};
use crate::selection;
use crate::vars::{self, FormField, ResolveContext};

use self::buffer::KeyBuffer;
use self::focus::FocusTracker;
use self::gate::{InjectGate, QueuedKey};

/// Kanca geri çağrısı süre istatistiği (R1.6).
#[derive(Debug, Clone, Copy, Default)]
pub struct HookStats {
    pub calls: u64,
    pub slow_calls: u64,
    pub max_micros: u64,
    /// Parola sorgusu süre aşımı (UIA yanıt vermedi; genişletme sürdü, R4.6).
    pub uia_timeouts: u64,
    /// Bırakılmış ve hâlâ takılı parola sorgusu iş parçacığı.
    pub uia_stuck: u32,
    /// Odak sorgusu bitmeden gelen ve dokunulmadan geçirilen tuşlar.
    pub unknown_focus_skips: u64,
    /// Kancanın yeniden kurulma sayısı.
    pub reinstalls: u64,
}

/// Kapanışta günlüğe yazılmak üzere kanca istatistiği.
pub fn stats() -> HookStats {
    #[cfg(windows)]
    {
        win_impl::stats()
    }
    #[cfg(not(windows))]
    {
        HookStats::default()
    }
}

/// Kendi `SendInput` olaylarımızı tanımak için `dwExtraInfo` imzası.
pub const INJECTED_EXTRA_INFO: usize = 0x4D45_4554;

/// Genişletme sırasında bekletilip yeniden gönderilen kullanıcı tuşlarının imzası
/// (bkz. [`gate`]). Kanca bunları normal yazı gibi işler, yeniden kuyruğa almaz.
pub const REPLAYED_EXTRA_INFO: usize = 0x4D45_5250;

/// Varsayılan dışlanan programlar (boş başlar; parola alanları UIA ile sessizce korunur).
pub const DEFAULT_EXCLUDED_PROCESSES: &[&str] = &[];

/// Seçim balonunun gizlendiği ek programlar (§4.1).
pub const DEFAULT_BUBBLE_HIDDEN_PROCESSES: &[&str] = &["photoshop.exe", "meetin.exe"];

/// Genişletme tamamlandığında üst katmana bildirilen olay.
#[derive(Debug, Clone)]
pub struct ExpansionNotice {
    pub phrase_id: i64,
    pub abbr: String,
}

/// Fareyle metin seçimi algılandığında bildirilen aday.
#[derive(Debug, Clone)]
pub struct SelectionCandidate {
    pub x: i32,
    pub y: i32,
    pub process_name: Option<String>,
}

/// `{alan:...}` içeren ifadede form doldurma istendiğinde bildirilen istek.
#[derive(Debug, Clone)]
pub struct FillRequest {
    pub matched: MatchResult,
    pub fields: Vec<FormField>,
    pub process_name: Option<String>,
}

pub type ExpandedCb = Arc<dyn Fn(ExpansionNotice) + Send + Sync>;
pub type SelectionCandidateCb = Arc<dyn Fn(SelectionCandidate) + Send + Sync>;
pub type UserActivityCb = Arc<dyn Fn(Option<(i32, i32)>) + Send + Sync>;
pub type FillRequestedCb = Arc<dyn Fn(FillRequest) + Send + Sync>;
pub type SuggestionsChangedCb = Arc<dyn Fn(Vec<SuggestionItem>) + Send + Sync>;

/// Kanca geri çağrıları.
#[derive(Default)]
pub struct HookCallbacks {
    pub on_expanded: Option<ExpandedCb>,
    pub on_selection_candidate: Option<SelectionCandidateCb>,
    /// `Some((x, y))` fare tıklaması, `None` klavye etkinliğidir.
    pub on_user_activity: Option<UserActivityCb>,
    pub on_fill_requested: Option<FillRequestedCb>,
    pub on_suggestions_changed: Option<SuggestionsChangedCb>,
}

/// Tetik karakterleri yapılandırması (M6.4).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TriggerConfig {
    pub space: bool,
    pub enter: bool,
    pub tab: bool,
    pub punctuation: bool,
}

impl Default for TriggerConfig {
    fn default() -> Self {
        Self {
            space: true,
            enter: true,
            tab: true,
            punctuation: true,
        }
    }
}

impl TriggerConfig {
    pub fn matches(&self, c: char) -> bool {
        match c {
            ' ' => self.space,
            '\n' | '\r' => self.enter,
            '\t' => self.tab,
            '.' | ',' | ';' | ':' | '!' | '?' | ')' | '"' => self.punctuation,
            _ => false,
        }
    }
}

/// Kanca durumunun paylaşılan denetleyicisi.
pub struct HookController {
    paused: Arc<AtomicBool>,
    suggest_enabled: Arc<AtomicBool>,
    shift_f3_enabled: Arc<AtomicBool>,
    matcher: Arc<RwLock<Matcher>>,
    excluded: Arc<RwLock<Vec<String>>>,
    trigger_config: Arc<RwLock<TriggerConfig>>,
    tx: mpsc::Sender<WorkerJob>,
}

impl HookController {
    pub fn is_paused(&self) -> bool {
        self.paused.load(Ordering::Relaxed)
    }

    pub fn set_paused(&self, paused: bool) {
        self.paused.store(paused, Ordering::Relaxed);
    }

    pub fn toggle_paused(&self) -> bool {
        let prev = self.paused.fetch_xor(true, Ordering::Relaxed);
        !prev
    }

    pub fn reload_matcher(&self, storage: &Storage) -> Result<usize, crate::db::DbError> {
        let entries = storage.load_matcher_entries()?;
        let count = entries.len();
        if let Ok(mut m) = self.matcher.write() {
            m.rebuild(entries);
        }
        Ok(count)
    }

    pub fn set_fold_dotted_i(&self, fold: bool) {
        if let Ok(mut m) = self.matcher.write() {
            m.set_fold_dotted_i(fold);
        }
    }

    pub fn set_excluded_processes(&self, list: Vec<String>) {
        if let Ok(mut ex) = self.excluded.write() {
            *ex = list.into_iter().map(|s| tr_lower(&s)).collect();
        }
    }

    pub fn get_excluded_processes(&self) -> Vec<String> {
        self.excluded
            .read()
            .map(|ex| ex.clone())
            .unwrap_or_default()
    }

    pub fn set_trigger_config(&self, cfg: TriggerConfig) {
        if let Ok(mut tc) = self.trigger_config.write() {
            *tc = cfg;
        }
    }

    pub fn get_trigger_config(&self) -> TriggerConfig {
        self.trigger_config
            .read()
            .map(|tc| tc.clone())
            .unwrap_or_default()
    }

    pub fn is_suggest_enabled(&self) -> bool {
        self.suggest_enabled.load(Ordering::Relaxed)
    }

    pub fn set_suggest_enabled(&self, enabled: bool) {
        self.suggest_enabled.store(enabled, Ordering::Relaxed);
        if !enabled {
            let _ = self.tx.send(WorkerJob::SuggestionsChanged {
                items: Vec::new(),
                check_password: false,
            });
        }
    }

    pub fn accept_suggestion(&self, phrase_id: i64) {
        let _ = self.tx.send(WorkerJob::AcceptSuggestion { phrase_id });
    }

    pub fn is_shift_f3_enabled(&self) -> bool {
        self.shift_f3_enabled.load(Ordering::Relaxed)
    }

    pub fn set_shift_f3_enabled(&self, enabled: bool) {
        self.shift_f3_enabled.store(enabled, Ordering::Relaxed);
    }
}

/// İşlem adının dışlanan programlar listesinde olup olmadığını denetler.
pub fn is_process_excluded(process_name: Option<&str>, excluded: &[String]) -> bool {
    let Some(name) = process_name else {
        return false;
    };
    let lower = tr_lower(name);
    excluded
        .iter()
        .any(|e| e.eq_ignore_ascii_case(name) || e == &lower)
}

/// Seçim balonunun bu programda gizlenip gizlenmeyeceğini denetler (§4.1).
pub fn is_bubble_hidden_process(process_name: Option<&str>, excluded: &[String]) -> bool {
    let Some(name) = process_name else {
        return false;
    };
    let lower = tr_lower(name);
    if excluded
        .iter()
        .any(|e| e.eq_ignore_ascii_case(name) || e == &lower)
    {
        return true;
    }
    DEFAULT_BUBBLE_HIDDEN_PROCESSES
        .iter()
        .any(|&p| p.eq_ignore_ascii_case(name) || p == lower)
}

#[derive(Debug, Clone)]
struct LastExpansion {
    hwnd: isize,
    delete_len: usize,
    original_abbr: String,
}

#[derive(Debug)]
enum WorkerJob {
    Expand {
        matched: MatchResult,
        hwnd: isize,
        process_name: Option<String>,
    },
    UndoExpansion {
        delete_len: usize,
        original_abbr: String,
    },
    SelectionCandidate(SelectionCandidate),
    UserActivity(Option<(i32, i32)>),
    SuggestionsChanged {
        items: Vec<SuggestionItem>,
        check_password: bool,
    },
    AcceptSuggestion {
        phrase_id: i64,
    },
    CycleSelectionCase,
}

struct HookShared {
    paused: Arc<AtomicBool>,
    suggest_enabled: Arc<AtomicBool>,
    shift_f3_enabled: Arc<AtomicBool>,
    /// Genişletme sürerken kullanıcı tuşlarını sırayla bekleten kapı (§1.3).
    gate: InjectGate,
    matcher: Arc<RwLock<Matcher>>,
    excluded: Arc<RwLock<Vec<String>>>,
    trigger_config: Arc<RwLock<TriggerConfig>>,
    state: Mutex<HookFastState>,
    tx: mpsc::Sender<WorkerJob>,
    /// Odaklanan denetim parola kutusu mu? (§7.4) Kanca yalnız `Normal` durumda tuş işler.
    focus: FocusTracker,
    /// `meetin-focus` iş parçacığını uyandırır (odak değişti, yeniden sorgula).
    focus_tx: mpsc::Sender<()>,
}

#[derive(Default)]
struct HookFastState {
    last_hwnd: isize,
    buffer: KeyBuffer,
    last_expansion: Option<LastExpansion>,
    mouse_down_pos: Option<(i32, i32)>,
    last_click_up: Option<(Instant, i32, i32)>,
    active_suggestions: Vec<SuggestionItem>,
    active_suggest_hwnd: isize,
    active_suggest_typed: String,
    active_suggest_process: Option<String>,
}

static HOOK_SHARED: OnceLock<Arc<HookShared>> = OnceLock::new();

/// Veritabanından `{ifade:KISALTMA}` başvurularını çözmek için yardımcı arar.
pub fn resolve_with_storage(
    storage: &Storage,
    template: &str,
    field_values: HashMap<String, String>,
    fold_dotted_i: bool,
) -> vars::ResolvedOutput {
    let all_phrases = storage.list_phrases(false).unwrap_or_default();
    let clip = if template.contains("{pano}") {
        selection::read_clipboard_text()
    } else {
        None
    };

    let ctx = ResolveContext {
        now: Local::now(),
        clipboard_text: clip,
        field_values,
        fold_dotted_i,
        english_dates: storage
            .get_setting("language")
            .ok()
            .flatten()
            .is_some_and(|l| l == "en"),
        phrase_lookup: Box::new(move |abbr_ref| {
            let target = normalize_abbr(abbr_ref, fold_dotted_i);
            all_phrases
                .iter()
                .find(|p| p.enabled && normalize_abbr(&p.abbr, fold_dotted_i) == target)
                .map(|p| p.content.clone())
        }),
    };
    vars::resolve_template(template, &ctx)
}

/// Kanca başlatıcı (`AppState` yönetildikten sonra `.setup` içinde başlatılır).
pub struct HookStarter {
    storage: Arc<Storage>,
    shared: Arc<HookShared>,
    rx: mpsc::Receiver<WorkerJob>,
    focus_rx: mpsc::Receiver<()>,
}

/// Önce `HookController` + `HookStarter` üretir; böylece `AppState` Builder'da `.manage()` edilebilir.
pub fn create_controller(storage: Arc<Storage>) -> (HookController, HookStarter) {
    let paused = Arc::new(AtomicBool::new(false));

    let fold_dotted_i = storage
        .get_setting("fold_dotted_i")
        .ok()
        .flatten()
        .map(|v| v == "true")
        .unwrap_or(false);

    let mut matcher_init = Matcher::new(fold_dotted_i);
    if let Ok(entries) = storage.load_matcher_entries() {
        matcher_init.rebuild(entries);
    }
    let matcher = Arc::new(RwLock::new(matcher_init));

    let excluded_init: Vec<String> = storage
        .get_setting("excluded_processes")
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str::<Vec<String>>(&raw).ok())
        .map(|list| list.into_iter().map(|s| tr_lower(&s)).collect())
        .unwrap_or_else(|| {
            DEFAULT_EXCLUDED_PROCESSES
                .iter()
                .map(|s| s.to_string())
                .collect()
        });
    let excluded = Arc::new(RwLock::new(excluded_init));

    let trigger_init: TriggerConfig = storage
        .get_setting("trigger_config")
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str::<TriggerConfig>(&raw).ok())
        .unwrap_or_default();
    let trigger_config = Arc::new(RwLock::new(trigger_init));

    let suggest_init = storage
        .get_setting("suggest_enabled")
        .ok()
        .flatten()
        .map(|v| v == "true")
        .unwrap_or(true);
    let suggest_enabled = Arc::new(AtomicBool::new(suggest_init));

    let shift_f3_init = storage
        .get_setting("shift_f3_enabled")
        .ok()
        .flatten()
        .map(|v| v == "true")
        .unwrap_or(true);
    let shift_f3_enabled = Arc::new(AtomicBool::new(shift_f3_init));

    let (tx, rx) = mpsc::channel::<WorkerJob>();
    let (focus_tx, focus_rx) = mpsc::channel::<()>();

    let shared = Arc::new(HookShared {
        paused: Arc::clone(&paused),
        suggest_enabled: Arc::clone(&suggest_enabled),
        shift_f3_enabled: Arc::clone(&shift_f3_enabled),
        gate: InjectGate::default(),
        matcher: Arc::clone(&matcher),
        excluded: Arc::clone(&excluded),
        trigger_config: Arc::clone(&trigger_config),
        state: Mutex::new(HookFastState::default()),
        tx: tx.clone(),
        focus: FocusTracker::default(),
        focus_tx,
    });

    let controller = HookController {
        paused,
        suggest_enabled,
        shift_f3_enabled,
        matcher,
        excluded,
        trigger_config,
        tx,
    };

    let starter = HookStarter {
        storage,
        shared,
        rx,
        focus_rx,
    };
    (controller, starter)
}

impl HookStarter {
    pub fn start(self, callbacks: HookCallbacks) {
        let _ = HOOK_SHARED.set(Arc::clone(&self.shared));
        let worker_storage = self.storage;
        let worker_shared = self.shared;
        let rx = self.rx;
        let focus_rx = self.focus_rx;
        let on_expanded = callbacks.on_expanded;
        let on_selection_candidate = callbacks.on_selection_candidate;
        let on_user_activity = callbacks.on_user_activity;
        let on_fill_requested = callbacks.on_fill_requested;
        let on_suggestions_changed = callbacks.on_suggestions_changed;

        thread::Builder::new()
            .name("meetin-expander".to_string())
            .spawn(move || {
                while let Ok(job) = rx.recv() {
                    match job {
                        WorkerJob::Expand {
                            matched,
                            hwnd,
                            process_name,
                        } => {
                            // Kapı, tetiği yutan kancada açıldı; arm bitince (continue dahil)
                            // bekleyen kullanıcı tuşları sırayla gönderilir (§1.3).
                            let gate_guard = worker_shared.gate.open(inject::replay_keys);

                            // Parola kutusundaysa ASLA genişletme; yutulan tetik tuşunu ilet (§7.4)
                            #[cfg(windows)]
                            if win_impl::is_focused_control_password() {
                                if matched.trigger != '\0' {
                                    let _ = inject::logged(
                                        inject::send_single_trigger(matched.trigger),
                                        "password_trigger",
                                    );
                                }
                                continue;
                            }

                            // Doldurulacak alan ({alan:...}) varsa kısaltmayı silip Alan Adasını aç (§3.3, §5.2)
                            let fields = vars::extract_form_fields(&matched.expanded_text);
                            if !fields.is_empty() {
                                let _ = inject::logged(
                                    inject::inject_undo(matched.abbr_char_len, ""),
                                    "fill_erase",
                                );
                                if let Some(cb) = &on_fill_requested {
                                    cb(FillRequest {
                                        matched,
                                        fields,
                                        process_name,
                                    });
                                }
                                continue;
                            }

                            let fold = worker_shared
                                .matcher
                                .read()
                                .map(|m| m.fold_dotted_i())
                                .unwrap_or(false);
                            let resolved = resolve_with_storage(
                                &worker_storage,
                                &matched.expanded_text,
                                HashMap::new(),
                                fold,
                            );
                            let resolved_html = matched.content_html.as_deref().map(|h| {
                                resolve_with_storage(&worker_storage, h, HashMap::new(), fold).text
                            });
                            let trigger_opt = if matched.trigger == '\0' {
                                None
                            } else {
                                Some(matched.trigger)
                            };

                            let res = inject::logged(
                                inject::inject_resolved(
                                    matched.abbr_char_len,
                                    &resolved.text,
                                    resolved_html.as_deref(),
                                    trigger_opt,
                                    resolved.cursor_left_steps,
                                    process_name.as_deref(),
                                ),
                                "expand",
                            );
                            // Geri alma kaydı kapı kapanmadan yazılır: bekleyen tuşlar yeniden
                            // gönderilince kanca bu kaydı doğru biçimde geçersiz kılar (§3.1).
                            if res.is_ok() && resolved.cursor_left_steps == 0 {
                                if let Ok(mut st) = worker_shared.state.lock() {
                                    st.last_expansion = Some(LastExpansion {
                                        hwnd,
                                        delete_len: resolved.text.chars().count()
                                            + usize::from(trigger_opt.is_some()),
                                        original_abbr: matched.abbr.clone(),
                                    });
                                }
                            }
                            drop(gate_guard);

                            if res.is_ok() {
                                let _ = worker_storage
                                    .record_usage(matched.phrase_id, process_name.as_deref());
                                if let Some(cb) = &on_expanded {
                                    cb(ExpansionNotice {
                                        phrase_id: matched.phrase_id,
                                        abbr: matched.abbr.clone(),
                                    });
                                }
                            }
                        }
                        WorkerJob::UndoExpansion {
                            delete_len,
                            original_abbr,
                        } => {
                            let gate_guard = worker_shared.gate.open(inject::replay_keys);
                            let _ = inject::logged(
                                inject::inject_undo(delete_len, &original_abbr),
                                "undo",
                            );
                            drop(gate_guard);
                        }
                        WorkerJob::SelectionCandidate(cand) => {
                            if let Some(cb) = &on_selection_candidate {
                                cb(cand);
                            }
                        }
                        WorkerJob::UserActivity(pos) => {
                            if let Some(cb) = &on_user_activity {
                                cb(pos);
                            }
                        }
                        WorkerJob::SuggestionsChanged {
                            items,
                            check_password,
                        } => {
                            #[cfg(windows)]
                            let safe_items =
                                if check_password && win_impl::is_focused_control_password() {
                                    if let Ok(mut st) = worker_shared.state.lock() {
                                        st.active_suggestions.clear();
                                        st.active_suggest_typed.clear();
                                    }
                                    Vec::new()
                                } else {
                                    items
                                };
                            #[cfg(not(windows))]
                            let safe_items = {
                                let _ = check_password;
                                items
                            };
                            if let Some(cb) = &on_suggestions_changed {
                                cb(safe_items);
                            }
                        }
                        WorkerJob::AcceptSuggestion { phrase_id } => {
                            let pending = if let Ok(mut st) = worker_shared.state.lock() {
                                let typed = std::mem::take(&mut st.active_suggest_typed);
                                let proc_name = st.active_suggest_process.take();
                                let hwnd = st.active_suggest_hwnd;
                                st.active_suggestions.clear();
                                st.buffer.clear();
                                let built =
                                    worker_shared.matcher.read().ok().and_then(|m| {
                                        m.build_match_for_id(phrase_id, &typed, '\0')
                                    });
                                built.map(|m| (m, hwnd, proc_name))
                            } else {
                                None
                            };
                            if let Some(cb) = &on_suggestions_changed {
                                cb(Vec::new());
                            }
                            if let Some((matched, hwnd, proc_name)) = pending {
                                let _ = worker_shared.tx.send(WorkerJob::Expand {
                                    matched,
                                    hwnd,
                                    process_name: proc_name,
                                });
                            }
                        }
                        WorkerJob::CycleSelectionCase => {
                            #[cfg(windows)]
                            {
                                let gate_guard = worker_shared.gate.open(inject::replay_keys);
                                if win_impl::is_focused_control_password() {
                                    continue;
                                }
                                let _ = inject::release_shift_keys();
                                thread::sleep(std::time::Duration::from_millis(20));
                                if let Some(selected) = selection::read_selected_text() {
                                    if !selected.trim().is_empty() {
                                        let cycled =
                                            crate::matcher::case::cycle_turkish_case(&selected);
                                        let (_, ctx) = win_impl::active_window_info();
                                        let shortcut = inject::paste_shortcut_for_process(
                                            ctx.process_name.as_deref(),
                                        );
                                        if inject::logged(
                                            inject::clipboard::paste_rich_preserving_clipboard(
                                                &cycled, None, shortcut,
                                            ),
                                            "cycle_case",
                                        )
                                        .is_ok()
                                        {
                                            thread::sleep(std::time::Duration::from_millis(30));
                                            let left_n = inject::build_reselect_left_count(&cycled);
                                            let _ = inject::send_reselect_left(left_n);
                                        }
                                    }
                                }
                                drop(gate_guard);
                            }
                        }
                    }
                }
            })
            .ok();

        // Odak (parola kutusu) sorgu iş parçacığı (§7.4)
        #[cfg(windows)]
        {
            thread::Builder::new()
                .name("meetin-focus".to_string())
                .spawn(move || {
                    win_impl::run_focus_loop(focus_rx);
                })
                .ok();
        }
        #[cfg(not(windows))]
        drop(focus_rx);

        // Windows kanca iş parçacığı
        #[cfg(windows)]
        {
            thread::Builder::new()
                .name("meetin-hook".to_string())
                .spawn(move || {
                    win_impl::run_hook_loop();
                })
                .ok();
        }
    }
}

#[cfg(windows)]
mod win_impl {
    use super::focus::FocusState;
    use super::*;
    use std::sync::atomic::{AtomicU32, AtomicU64};
    use std::time::Duration;
    use windows::core::Interface;
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::StationsAndDesktops::{
        CloseDesktop, GetUserObjectInformationW, OpenInputDesktop, DESKTOP_CONTROL_FLAGS,
        DESKTOP_READOBJECTS, UOI_NAME,
    };
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomation2, SetWinEventHook, UIA_IsPasswordPropertyId,
        UnhookWinEvent, HWINEVENTHOOK,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, GetKeyState, GetKeyboardLayout, GetLastInputInfo, ToUnicodeEx,
        LASTINPUTINFO, VK_BACK, VK_CAPITAL, VK_CONTROL, VK_DELETE, VK_DOWN, VK_END, VK_ESCAPE,
        VK_F3, VK_HOME, VK_LEFT, VK_LSHIFT, VK_LWIN, VK_MENU, VK_NEXT, VK_PRIOR, VK_RETURN,
        VK_RIGHT, VK_RSHIFT, VK_RWIN, VK_SHIFT, VK_SPACE, VK_TAB, VK_UP,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetForegroundWindow, GetMessageW,
        GetWindowThreadProcessId, InternalGetWindowText, PostThreadMessageW, SetWindowsHookExW,
        TranslateMessage, UnhookWindowsHookEx, EVENT_OBJECT_FOCUS, EVENT_SYSTEM_FOREGROUND, HHOOK,
        KBDLLHOOKSTRUCT, LLKHF_EXTENDED, MSG, MSLLHOOKSTRUCT, WH_KEYBOARD_LL, WH_MOUSE_LL,
        WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WM_APP, WM_KEYDOWN, WM_KEYUP,
        WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_RBUTTONDOWN, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    /// Kancanın son çağrıldığı an (`GetTickCount`); nöbetçi bunu sistemin son girişiyle karşılaştırır.
    static LAST_HOOK_TICK: AtomicU32 = AtomicU32::new(0);
    /// Kanca iş parçacığının kimliği (yeniden kurulum iletisi buna gönderilir).
    static HOOK_THREAD_ID: AtomicU32 = AtomicU32::new(0);
    const WM_MEETIN_REINSTALL_HOOKS: u32 = WM_APP + 0x31;

    #[inline]
    fn mark_hook_alive() {
        LAST_HOOK_TICK.store(unsafe { GetTickCount() }, Ordering::Relaxed);
    }

    unsafe fn install_input_hooks() -> (Option<HHOOK>, Option<HHOOK>) {
        let kb = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_proc), None, 0).ok();
        let mouse = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), None, 0).ok();
        if kb.is_none() {
            crate::logging::event(
                crate::logging::Level::Error,
                "hook.keyboard_install_failed",
                &[],
            );
        }
        if mouse.is_none() {
            crate::logging::event(
                crate::logging::Level::Error,
                "hook.mouse_install_failed",
                &[],
            );
        }
        mark_hook_alive();
        (kb, mouse)
    }

    unsafe fn remove_input_hooks(hooks: (Option<HHOOK>, Option<HHOOK>)) {
        for h in [hooks.0, hooks.1].into_iter().flatten() {
            let _ = UnhookWindowsHookEx(h);
        }
    }

    /// Kanca nöbetçisi (`watchdog`): giriş olduğu halde kanca çağrılmıyorsa yeniden kurdurur.
    fn run_hook_watchdog() {
        let own_elevated = crate::windows::startup::is_current_process_elevated();
        let mut detector = super::watchdog::StallDetector::new();
        let mut last_snapshot = unsafe { GetTickCount() };
        loop {
            thread::sleep(std::time::Duration::from_secs(2));
            let mut info = LASTINPUTINFO {
                cbSize: size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };
            if !unsafe { GetLastInputInfo(&mut info) }.as_bool() {
                continue;
            }
            let last_hook = LAST_HOOK_TICK.load(Ordering::Relaxed);
            let now = unsafe { GetTickCount() };
            let gap = info.dwTime.wrapping_sub(last_hook) as i32;
            // Yönetici yetkili pencereye giden girişi Windows kancamıza hiç göstermez (UIPI);
            // o durum düşme sayılmaz. Yetki denetimi yalnız şüphe varken yapılır.
            // Kilit ekranı, UAC ve Ctrl+Alt+Del güvenli masaüstündedir; oradaki giriş de
            // kancaya hiç gelmez (R4.6: günlükte 5 dakikalık yanlış "düşme" kayıtları).
            let observable = gap <= super::watchdog::STALL_GAP_MS as i32
                || (input_desktop_is_default()
                    && (own_elevated || !crate::windows::mascot::foreground_is_elevated()));
            if detector.observe(info.dwTime, last_hook, now, observable) {
                let tid = HOOK_THREAD_ID.load(Ordering::Relaxed);
                let posted = tid != 0
                    && unsafe {
                        PostThreadMessageW(tid, WM_MEETIN_REINSTALL_HOOKS, WPARAM(0), LPARAM(0))
                    }
                    .is_ok();
                // Günlüğe program adı yazılmaz (yalnız sayı ve mantıksal değer, logging.rs).
                crate::logging::event(
                    crate::logging::Level::Warn,
                    "hook.stalled",
                    &[
                        ("unseen_ms", crate::logging::Field::Num(i64::from(gap))),
                        ("reinstall_posted", crate::logging::Field::Bool(posted)),
                        (
                            "foreground_elevated",
                            crate::logging::Field::Bool(
                                crate::windows::mascot::foreground_is_elevated(),
                            ),
                        ),
                    ],
                );
            }
            // Zorla kapatılan oturumlarda kapanış istatistiği kaybolmasın: düzenli özet (R4.6)
            if now.wrapping_sub(last_snapshot) >= STATS_SNAPSHOT_MS {
                last_snapshot = now;
                log_stats_snapshot("hook.health");
            }
        }
    }

    pub fn run_hook_loop() {
        unsafe {
            HOOK_THREAD_ID.store(GetCurrentThreadId(), Ordering::Relaxed);
            let mut input_hooks = install_input_hooks();
            let _ = thread::Builder::new()
                .name("meetin-hook-watchdog".to_string())
                .spawn(run_hook_watchdog);

            // Odak ve ön plan değişimleri (bu iş parçacığının mesaj döngüsünde teslim edilir)
            let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
            let focus_hook = SetWinEventHook(
                EVENT_OBJECT_FOCUS,
                EVENT_OBJECT_FOCUS,
                None,
                Some(focus_event_proc),
                0,
                0,
                flags,
            );
            let fg_hook = SetWinEventHook(
                EVENT_SYSTEM_FOREGROUND,
                EVENT_SYSTEM_FOREGROUND,
                None,
                Some(focus_event_proc),
                0,
                0,
                flags,
            );
            request_focus_check();

            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                if msg.hwnd.0.is_null() && msg.message == WM_MEETIN_REINSTALL_HOOKS {
                    remove_input_hooks(input_hooks);
                    input_hooks = install_input_hooks();
                    REINSTALLS.fetch_add(1, Ordering::Relaxed);
                    crate::logging::event(
                        crate::logging::Level::Info,
                        "hook.reinstalled",
                        &[("ok", crate::logging::Field::Bool(input_hooks.0.is_some()))],
                    );
                    continue;
                }
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }

            remove_input_hooks(input_hooks);
            for h in [focus_hook, fg_hook] {
                if !h.is_invalid() {
                    let _ = UnhookWinEvent(h);
                }
            }
        }
    }

    /// Odak sorgusunu geçersiz kılar ve `meetin-focus` iş parçacığına iş yollar.
    fn request_focus_check() {
        if let Some(shared) = HOOK_SHARED.get() {
            shared.focus.invalidate();
            let _ = shared.focus_tx.send(());
        }
    }

    unsafe extern "system" fn focus_event_proc(
        _hook: HWINEVENTHOOK,
        _event: u32,
        _hwnd: HWND,
        _id_object: i32,
        _id_child: i32,
        _thread: u32,
        _time: u32,
    ) {
        request_focus_check();
    }

    /// Odaklanan denetimin parola kutusu olup olmadığını sorgulayan döngü.
    /// UIA nesnesi bir kez oluşturulur; birikmiş istekler tek sorguda birleştirilir.
    pub fn run_focus_loop(rx: mpsc::Receiver<()>) {
        while rx.recv().is_ok() {
            while rx.try_recv().is_ok() {}
            let Some(shared) = HOOK_SHARED.get() else {
                continue;
            };
            // Ön plandaki işlemin adını kancadan önce önbelleğe al: kanca geri çağrısında
            // OpenProcess/QueryFullProcessImageNameW çalışmasın (R1.6, < 1 ms hedefi).
            let _ = active_window_info();
            let generation = shared.focus.current_generation();
            // Meetin'in kendi arayüzünde parola alanı yok; açılışta meşgul olan kendi
            // penceremize UIA ile sorulursa yanlış "süre doldu" kaydı düşerdi (R4.6).
            if foreground_is_own_process() {
                apply_focus_result(shared, generation, FocusState::Normal);
                continue;
            }
            // Sorgu süre sınırlı (R4.6). Önceden yanıt vermeyen bir programda bu iş parçacığı
            // takılıyor, sonraki odak değişimleri hiç işlenmiyor, durum `Unknown`'da kalıyor
            // ve kanca her tuşu geçiriyordu: genişletme her yerde duruyordu.
            // Süre dolarsa durum bu odak için `Unknown` kalır (güvenli: tuşa dokunulmaz);
            // geç yanıt gelir ve odak değişmemişse o uygulanır. Odak değişince yeni sorgu
            // yeni iş parçacığında yapılır.
            let late: super::probe::LateReply<bool> = Box::new(move |v| {
                if let Some(shared) = HOOK_SHARED.get() {
                    apply_focus_result(shared, generation, FocusState::from_query(v));
                }
            });
            match probe_password(FOCUS_PROBE_TIMEOUT, Some(late)) {
                super::probe::ProbeOutcome::Answered(v) => {
                    apply_focus_result(shared, generation, FocusState::from_query(v));
                }
                super::probe::ProbeOutcome::TimedOut => {
                    // Takılı iş parçacığı sınırında geç yanıt da gelmez: eski kural, bilinmiyorsa
                    // parola değil (`from_query(None)`).
                    if password_probe().abandoned_alive() >= super::probe::MAX_ABANDONED {
                        apply_focus_result(shared, generation, FocusState::Normal);
                    }
                }
            }
        }
    }

    /// Ön plandaki pencere Meetin'in kendisine mi ait?
    fn foreground_is_own_process() -> bool {
        // SAFETY: yalnız tanıtıcı ve PID okunur; pencereye ileti gönderilmez.
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return false;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            pid == std::process::id()
        }
    }

    /// Odak sorgusu sonucunu yazar; parola kutusuysa bellekteki arabelleği temizler.
    fn apply_focus_result(shared: &HookShared, generation: u64, result: FocusState) {
        if shared.focus.resolve(generation, result) && result == FocusState::Password {
            if let Ok(mut st) = shared.state.lock() {
                st.buffer.clear();
                st.last_expansion = None;
                st.active_suggestions.clear();
                st.active_suggest_typed.clear();
            }
            let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                items: Vec::new(),
                check_password: false,
            });
        }
    }

    /// Parola sorgusunun bekleme sınırları (R4.6).
    const FOCUS_PROBE_TIMEOUT: Duration = Duration::from_millis(500);
    const EXPAND_PROBE_TIMEOUT: Duration = Duration::from_millis(400);
    /// UIA'nın kendi zaman sınırları: takılan iş parçacığı kendiliğinden toparlansın.
    const UIA_CONNECTION_TIMEOUT_MS: u32 = 1_000;
    const UIA_TRANSACTION_TIMEOUT_MS: u32 = 2_000;
    /// Sağlık özetinin günlüğe yazılma aralığı.
    const STATS_SNAPSHOT_MS: u32 = 30 * 60 * 1_000;
    /// Süre aşımı kaydının en sık yazılma aralığı.
    const PROBE_LOG_INTERVAL_MS: u32 = 60_000;

    static PASSWORD_PROBE: OnceLock<super::probe::TimedProbe<bool>> = OnceLock::new();
    static LAST_PROBE_LOG: AtomicU32 = AtomicU32::new(0);
    static REINSTALLS: AtomicU64 = AtomicU64::new(0);
    static UNKNOWN_FOCUS_SKIPS: AtomicU64 = AtomicU64::new(0);

    fn password_probe() -> &'static super::probe::TimedProbe<bool> {
        PASSWORD_PROBE.get_or_init(|| {
            super::probe::TimedProbe::new("meetin-uia", || {
                // Her sorgu iş parçacığı kendi COM ve UIA nesnesini kurar.
                let uia: Option<IUIAutomation> = unsafe {
                    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                    CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()
                };
                if let Some(u2) = uia.as_ref().and_then(|u| u.cast::<IUIAutomation2>().ok()) {
                    // SAFETY: geçerli UIA nesnesi; yalnız zaman sınırı ayarlanır.
                    unsafe {
                        let _ = u2.SetConnectionTimeout(UIA_CONNECTION_TIMEOUT_MS);
                        let _ = u2.SetTransactionTimeout(UIA_TRANSACTION_TIMEOUT_MS);
                    }
                }
                Box::new(move || uia.as_ref().and_then(query_is_password))
            })
        })
    }

    /// Odaktaki denetim parola kutusu mu? Süre dolduğunda en çok dakikada bir günlüğe
    /// yazılır; `late` verilirse geç gelen yanıt ona iletilir.
    fn probe_password(
        timeout: Duration,
        late: Option<super::probe::LateReply<bool>>,
    ) -> super::probe::ProbeOutcome<bool> {
        let probe = password_probe();
        let outcome = probe.query_with_late(timeout, late);
        match outcome {
            super::probe::ProbeOutcome::Answered(_) => {}
            super::probe::ProbeOutcome::TimedOut => {
                let now = unsafe { GetTickCount() };
                let last = LAST_PROBE_LOG.load(Ordering::Relaxed);
                if last == 0 || now.wrapping_sub(last) >= PROBE_LOG_INTERVAL_MS {
                    LAST_PROBE_LOG.store(now.max(1), Ordering::Relaxed);
                    crate::logging::event(
                        crate::logging::Level::Warn,
                        "uia.timeout",
                        &[
                            ("total", crate::logging::Field::Num(probe.timeouts() as i64)),
                            (
                                "stuck_threads",
                                crate::logging::Field::Num(i64::from(probe.abandoned_alive())),
                            ),
                        ],
                    );
                }
            }
        }
        outcome
    }

    /// Giriş, kullanıcının normal masaüstünde mi? Kilit ekranı, UAC ve Ctrl+Alt+Del
    /// güvenli masaüstündedir: oraya açılamaz ya da adı "Default" değildir.
    fn input_desktop_is_default() -> bool {
        // SAFETY: tanıtıcı yalnız burada açılır ve kapatılır; ad tamponu yeterli boyutta.
        unsafe {
            let Ok(desk) = OpenInputDesktop(DESKTOP_CONTROL_FLAGS(0), false, DESKTOP_READOBJECTS)
            else {
                return false;
            };
            let mut name = [0u16; 64];
            let mut needed = 0u32;
            let ok = GetUserObjectInformationW(
                windows::Win32::Foundation::HANDLE(desk.0),
                UOI_NAME,
                Some(name.as_mut_ptr().cast()),
                (name.len() * 2) as u32,
                Some(&mut needed),
            )
            .is_ok();
            let _ = CloseDesktop(desk);
            if !ok {
                return true;
            }
            let len = name.iter().position(|&c| c == 0).unwrap_or(name.len());
            String::from_utf16_lossy(&name[..len]).eq_ignore_ascii_case("Default")
        }
    }

    /// Sağlık özetini günlüğe yazar (yalnız sayılar).
    fn log_stats_snapshot(event: &'static str) {
        let hs = stats();
        crate::logging::event(
            crate::logging::Level::Info,
            event,
            &[
                ("calls", crate::logging::Field::Num(hs.calls as i64)),
                (
                    "slow_over_1ms",
                    crate::logging::Field::Num(hs.slow_calls as i64),
                ),
                ("max_us", crate::logging::Field::Num(hs.max_micros as i64)),
                (
                    "uia_timeouts",
                    crate::logging::Field::Num(hs.uia_timeouts as i64),
                ),
                (
                    "uia_stuck",
                    crate::logging::Field::Num(i64::from(hs.uia_stuck)),
                ),
                (
                    "unknown_focus_skips",
                    crate::logging::Field::Num(hs.unknown_focus_skips as i64),
                ),
                (
                    "reinstalls",
                    crate::logging::Field::Num(hs.reinstalls as i64),
                ),
            ],
        );
    }

    fn query_is_password(uia: &IUIAutomation) -> Option<bool> {
        unsafe {
            let elem = uia.GetFocusedElement().ok()?;
            let val = elem
                .GetCurrentPropertyValue(UIA_IsPasswordPropertyId)
                .ok()?;
            bool::try_from(&val).ok()
        }
    }

    /// Etkin pencerenin işlem adını ve başlığını döndürür.
    pub(super) fn active_window_info() -> (isize, ActiveContext) {
        unsafe {
            let hwnd = GetForegroundWindow();
            let raw = hwnd.0 as isize;
            if raw == 0 {
                return (0, ActiveContext::default());
            }

            let mut title_buf = [0u16; 256];
            // InternalGetWindowText pencereye ileti göndermez; GetWindowTextW, pencere
            // Meetin'in kendi arayüzüne aitse onun yanıtını beklerdi (R1.6 ölçümü: 31 ms).
            let title_len = InternalGetWindowText(hwnd, &mut title_buf);
            let window_title = if title_len > 0 {
                Some(String::from_utf16_lossy(&title_buf[..title_len as usize]))
            } else {
                None
            };

            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            // İşlem adı PID'e göre önbellekten (R1.6): OpenProcess + QueryFullProcessImageNameW
            // yalnız ön plandaki işlem değişince çalışır. Başlık her seferinde okunur (ucuz,
            // başka süreçte ileti göndermez) çünkü sekme değişince değişir (§3.5).
            if let Some(name) = PROCESS_NAME_CACHE.lookup(pid) {
                return (
                    raw,
                    ActiveContext {
                        process_name: name,
                        window_title,
                    },
                );
            }
            let process_name = if pid != 0 {
                if let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                    let mut path_buf = [0u16; 512];
                    let mut len = path_buf.len() as u32;
                    let ok = QueryFullProcessImageNameW(
                        handle,
                        PROCESS_NAME_WIN32,
                        PWSTR(path_buf.as_mut_ptr()),
                        &mut len,
                    );
                    let _ = CloseHandle(handle);
                    if ok.is_ok() && len > 0 {
                        let full = String::from_utf16_lossy(&path_buf[..len as usize]);
                        full.rsplit(['\\', '/']).next().map(|s| s.to_string())
                    } else {
                        None
                    }
                } else {
                    None
                }
            } else {
                None
            };

            PROCESS_NAME_CACHE.store(pid, process_name.clone());
            (
                raw,
                ActiveContext {
                    process_name,
                    window_title,
                },
            )
        }
    }

    static PROCESS_NAME_CACHE: super::proc_cache::ProcessNameCache =
        super::proc_cache::ProcessNameCache::new();

    /// Kanca geri çağrısı süre istatistiği (yalnız sayılar; tuş bilgisi yok).
    static CALLS: AtomicU64 = AtomicU64::new(0);
    static SLOW_CALLS: AtomicU64 = AtomicU64::new(0);
    static MAX_MICROS: AtomicU64 = AtomicU64::new(0);

    pub fn stats() -> super::HookStats {
        let (uia_timeouts, uia_stuck) = PASSWORD_PROBE
            .get()
            .map(|p| (p.timeouts(), p.abandoned_alive()))
            .unwrap_or((0, 0));
        super::HookStats {
            calls: CALLS.load(Ordering::Relaxed),
            slow_calls: SLOW_CALLS.load(Ordering::Relaxed),
            max_micros: MAX_MICROS.load(Ordering::Relaxed),
            uia_timeouts,
            uia_stuck,
            unknown_focus_skips: UNKNOWN_FOCUS_SKIPS.load(Ordering::Relaxed),
            reinstalls: REINSTALLS.load(Ordering::Relaxed),
        }
    }

    /// Kanca geri çağrısı: asıl işi yapar ve süresini ölçer (hedef < 1 ms, §10).
    unsafe extern "system" fn keyboard_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        // Yalnız Meetin'in kendi işi ölçülür; zincirdeki diğer programların kancaları
        // (CallNextHookEx) ölçüme girmez.
        let start = Instant::now();
        mark_hook_alive();
        let result = keyboard_proc_inner(code, wparam, lparam);
        let micros = start.elapsed().as_micros() as u64;
        CALLS.fetch_add(1, Ordering::Relaxed);
        if micros > 1_000 {
            SLOW_CALLS.fetch_add(1, Ordering::Relaxed);
        }
        MAX_MICROS.fetch_max(micros, Ordering::Relaxed);
        if result == PASS {
            CallNextHookEx(None, code, wparam, lparam)
        } else {
            result
        }
    }

    /// `keyboard_proc_inner` sonucu: tuş değiştirilmeden zincire iletilecek.
    const PASS: LRESULT = LRESULT(isize::MIN);

    /// Odaklanılan denetimin parola kutusu olup olmadığını UI Automation ile kontrol eder (§7.4).
    /// Sorgu ayrı, süre sınırlı iş parçacığında yapılır (R4.6): yanıt vermeyen bir program
    /// genişletme iş parçacığını kilitleyemez. Bilinmiyorsa (başarısız ya da süre doldu)
    /// parola sayılmaz; odak sorgusundaki `from_query(None)` kuralıyla aynı.
    pub fn is_focused_control_password() -> bool {
        probe_password(EXPAND_PROBE_TIMEOUT, None)
            == super::probe::ProbeOutcome::Answered(Some(true))
    }

    #[inline]
    unsafe fn is_key_down(vk: u16) -> bool {
        (GetAsyncKeyState(vk as i32) as u16 & 0x8000) != 0
    }

    /// Klavye düzeninden bağımsız, ölü tuşları bozmadan (`uFlags = 0x4`) karakter çözer.
    unsafe fn vk_to_char(vk: u32, scan: u32, hwnd: HWND) -> Option<char> {
        match vk as u16 {
            v if v == VK_SPACE.0 => return Some(' '),
            v if v == VK_RETURN.0 => return Some('\n'),
            v if v == VK_TAB.0 => return Some('\t'),
            _ => {}
        }

        let mut kb_state = [0u8; 256];
        // Kanca iş parçacığının odaklanılmış penceresi olmadığı için değiştirici tuşları
        // doğrudan GetAsyncKeyState / GetKeyState üzerinden dolduruyoruz.
        if is_key_down(VK_SHIFT.0) || is_key_down(VK_LSHIFT.0) || is_key_down(VK_RSHIFT.0) {
            kb_state[VK_SHIFT.0 as usize] = 0x80;
        }
        if is_key_down(VK_CONTROL.0) {
            kb_state[VK_CONTROL.0 as usize] = 0x80;
        }
        if is_key_down(VK_MENU.0) {
            kb_state[VK_MENU.0 as usize] = 0x80;
        }
        if (GetKeyState(VK_CAPITAL.0 as i32) & 0x0001) != 0 {
            kb_state[VK_CAPITAL.0 as usize] = 0x01;
        }

        let thread_id = GetWindowThreadProcessId(hwnd, None);
        let hkl = GetKeyboardLayout(thread_id);
        let mut out = [0u16; 8];
        // 0x4 = Windows 10 1607+ bayrağı: klavye durumunu (ölü tuşları) DEĞİŞTİRMEZ
        let written = ToUnicodeEx(vk, scan, &kb_state, &mut out, 0x4, hkl);
        if written == 1 {
            char::from_u32(out[0] as u32)
        } else {
            None
        }
    }

    unsafe extern "system" fn mouse_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        mark_hook_alive();
        if code >= 0 {
            let msg = wparam.0 as u32;
            let ms = &*(lparam.0 as *const MSLLHOOKSTRUCT);
            if ms.dwExtraInfo == INJECTED_EXTRA_INFO {
                return CallNextHookEx(None, code, wparam, lparam);
            }

            if let Some(shared) = HOOK_SHARED.get() {
                if msg == WM_LBUTTONDOWN || msg == WM_RBUTTONDOWN || msg == WM_MBUTTONDOWN {
                    if let Ok(mut st) = shared.state.try_lock() {
                        st.buffer.clear();
                        st.last_expansion = None;
                        if !st.active_suggestions.is_empty() {
                            st.active_suggestions.clear();
                            st.active_suggest_typed.clear();
                            let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                                items: Vec::new(),
                                check_password: false,
                            });
                        }
                        if msg == WM_LBUTTONDOWN {
                            st.mouse_down_pos = Some((ms.pt.x, ms.pt.y));
                        }
                    }
                    let _ = shared
                        .tx
                        .send(WorkerJob::UserActivity(Some((ms.pt.x, ms.pt.y))));
                } else if msg == WM_LBUTTONUP {
                    let mut is_selection_gesture = false;
                    let now = Instant::now();
                    if let Ok(mut st) = shared.state.try_lock() {
                        if let Some((dx0, dy0)) = st.mouse_down_pos.take() {
                            let drag_dist =
                                (((ms.pt.x - dx0).pow(2) + (ms.pt.y - dy0).pow(2)) as f64).sqrt();
                            if drag_dist > 8.0 {
                                is_selection_gesture = true;
                            }
                        }
                        if !is_selection_gesture {
                            if let Some((prev_t, px, py)) = st.last_click_up {
                                let dt = now.duration_since(prev_t).as_millis();
                                let dist =
                                    (((ms.pt.x - px).pow(2) + (ms.pt.y - py).pow(2)) as f64).sqrt();
                                if dt <= 450 && dist <= 6.0 {
                                    is_selection_gesture = true;
                                }
                            }
                        }
                        st.last_click_up = Some((now, ms.pt.x, ms.pt.y));
                    }

                    if is_selection_gesture && !shared.gate.is_active() {
                        let (_, ctx) = active_window_info();
                        let hidden = shared
                            .excluded
                            .try_read()
                            .map(|ex| is_bubble_hidden_process(ctx.process_name.as_deref(), &ex))
                            .unwrap_or(false);
                        if !hidden {
                            let _ =
                                shared
                                    .tx
                                    .send(WorkerJob::SelectionCandidate(SelectionCandidate {
                                        x: ms.pt.x,
                                        y: ms.pt.y,
                                        process_name: ctx.process_name,
                                    }));
                        }
                    }
                }
            }
        }
        CallNextHookEx(None, code, wparam, lparam)
    }

    unsafe fn keyboard_proc_inner(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if code < 0 {
            return PASS;
        }

        let msg = wparam.0 as u32;
        let Some(shared) = HOOK_SHARED.get() else {
            return PASS;
        };

        let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);

        // Kendi enjekte ettiğimiz metin tuşlarını doğrudan geçir
        if kb.dwExtraInfo == INJECTED_EXTRA_INFO {
            return PASS;
        }

        // Genişletme sürüyorsa kullanıcının tuşlarını (basma ve bırakma) sıraya al;
        // worker bitince aynı sırayla yeniden gönderir (§1.3). Yeniden gönderilenler
        // REPLAYED_EXTRA_INFO taşır ve aşağıda normal yazı gibi işlenir.
        let queued = QueuedKey {
            vk: kb.vkCode as u16,
            scan: kb.scanCode as u16,
            up: msg == WM_KEYUP || msg == WM_SYSKEYUP,
            extended: kb.flags.0 & LLKHF_EXTENDED.0 != 0,
        };
        let held = if kb.dwExtraInfo == REPLAYED_EXTRA_INFO {
            shared.gate.admit_replayed(queued)
        } else {
            shared.gate.admit(queued, Instant::now())
        };
        if held {
            return LRESULT(1);
        }

        if msg != WM_KEYDOWN && msg != WM_SYSKEYDOWN {
            return PASS;
        }

        if shared.paused.load(Ordering::Relaxed) {
            return PASS;
        }

        // Kullanıcı yazmaya devam ediyorsa açık seçim balonunu gizle (§4.1)
        let _ = shared.tx.send(WorkerJob::UserActivity(None));

        // Parola kutusu ya da henüz sorgulanmamış odak: tuşa hiç dokunma (§7.4 [K]).
        // Arabelleğe alınmaz, tetik yutulmaz, öneri gösterilmez.
        let focus_state = shared.focus.state();
        if focus_state.passes_through() {
            if focus_state == FocusState::Unknown {
                UNKNOWN_FOCUS_SKIPS.fetch_add(1, Ordering::Relaxed);
            }
            if let Ok(mut st) = shared.state.try_lock() {
                st.buffer.clear();
                st.last_expansion = None;
            }
            return PASS;
        }

        let (hwnd_raw, ctx) = active_window_info();

        // Dışlanan programlarda tam geçiş (§7.4)
        if let Ok(excl) = shared.excluded.try_read() {
            if is_process_excluded(ctx.process_name.as_deref(), &excl) {
                if let Ok(mut st) = shared.state.try_lock() {
                    st.buffer.clear();
                    st.last_hwnd = hwnd_raw;
                }
                return PASS;
            }
        }

        let vk = kb.vkCode as u16;

        // Ctrl, Alt (AltGr hariç) veya Win basılıysa kısayol kombinasyonudur -> arabelleği temizle
        let shift_down =
            is_key_down(VK_SHIFT.0) || is_key_down(VK_LSHIFT.0) || is_key_down(VK_RSHIFT.0);
        let ctrl_down = is_key_down(VK_CONTROL.0);
        let alt_down = is_key_down(VK_MENU.0);
        let win_down = is_key_down(VK_LWIN.0) || is_key_down(VK_RWIN.0);

        // Shift+F3: herhangi bir düzenlenebilir uygulamada seçili metnin büyük/küçük harfini döndür
        if vk == VK_F3.0
            && shift_down
            && !ctrl_down
            && !alt_down
            && !win_down
            && shared.shift_f3_enabled.load(Ordering::Relaxed)
        {
            if let Ok(mut st) = shared.state.try_lock() {
                st.buffer.clear();
                st.last_expansion = None;
            }
            shared.gate.begin(Instant::now());
            let _ = shared.tx.send(WorkerJob::CycleSelectionCase);
            return LRESULT(1);
        }

        // Türkçe klavyede AltGr = Ctrl+Alt kombinasyonuyla gelir; ikisi birlikteyken karakter üretebilir (@, €, ~ vb.)
        let is_altgr = ctrl_down && alt_down;
        if win_down || ((ctrl_down || alt_down) && !is_altgr) {
            if let Ok(mut st) = shared.state.try_lock() {
                st.buffer.clear();
                st.last_expansion = None;
            }
            return PASS;
        }

        // Yön ve temizleme tuşları
        if matches!(
            vk,
            v if v == VK_LEFT.0
                || v == VK_RIGHT.0
                || v == VK_UP.0
                || v == VK_DOWN.0
                || v == VK_HOME.0
                || v == VK_END.0
                || v == VK_PRIOR.0
                || v == VK_NEXT.0
                || v == VK_ESCAPE.0
                || v == VK_DELETE.0
        ) {
            if let Ok(mut st) = shared.state.try_lock() {
                st.buffer.clear();
                st.last_expansion = None;
                if !st.active_suggestions.is_empty() {
                    st.active_suggestions.clear();
                    st.active_suggest_typed.clear();
                    let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                        items: Vec::new(),
                        check_password: false,
                    });
                }
            }
            return PASS;
        }

        if vk == VK_BACK.0 {
            let mut undo_swallow = false;
            if let Ok(mut st) = shared.state.try_lock() {
                if st.last_hwnd != hwnd_raw {
                    st.buffer.clear();
                    st.last_expansion = None;
                    st.last_hwnd = hwnd_raw;
                    if !st.active_suggestions.is_empty() {
                        st.active_suggestions.clear();
                        st.active_suggest_typed.clear();
                        let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                            items: Vec::new(),
                            check_password: false,
                        });
                    }
                } else if let Some(last) = st.last_expansion.take() {
                    if last.hwnd == hwnd_raw {
                        shared.gate.begin(Instant::now());
                        let _ = shared.tx.send(WorkerJob::UndoExpansion {
                            delete_len: last.delete_len,
                            original_abbr: last.original_abbr,
                        });
                        undo_swallow = true;
                    }
                } else {
                    st.buffer.backspace();
                    if shared.suggest_enabled.load(Ordering::Relaxed) {
                        let snapshot = st.buffer.as_string();
                        let items = shared
                            .matcher
                            .try_read()
                            .ok()
                            .map(|m| m.suggest_prefix(&snapshot, &ctx, 3))
                            .unwrap_or_default();
                        let was_empty = st.active_suggestions.is_empty();
                        if items.is_empty() {
                            if !was_empty {
                                st.active_suggestions.clear();
                                st.active_suggest_typed.clear();
                                let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                                    items: Vec::new(),
                                    check_password: false,
                                });
                            }
                        } else {
                            let tlen = items[0].typed_len;
                            let chars: Vec<char> = snapshot.chars().collect();
                            let start = chars.len().saturating_sub(tlen);
                            st.active_suggest_typed = chars[start..].iter().collect();
                            st.active_suggest_hwnd = hwnd_raw;
                            st.active_suggest_process = ctx.process_name.clone();
                            st.active_suggestions = items.clone();
                            let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                                items,
                                check_password: true,
                            });
                        }
                    }
                }
            }
            if undo_swallow {
                return LRESULT(1);
            }
            return PASS;
        }

        let hwnd = HWND(hwnd_raw as *mut _);
        let Some(ch) = vk_to_char(kb.vkCode, kb.scanCode, hwnd) else {
            return PASS;
        };

        // Kontrol karakterlerini (Enter ve Tab hariç) yok say
        if ch.is_control() && ch != '\n' && ch != '\t' {
            return PASS;
        }

        let mut swallow = false;
        if let Ok(mut st) = shared.state.try_lock() {
            st.last_expansion = None;
            if st.last_hwnd != hwnd_raw {
                st.buffer.clear();
                st.last_hwnd = hwnd_raw;
                if !st.active_suggestions.is_empty() {
                    st.active_suggestions.clear();
                    st.active_suggest_typed.clear();
                    let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                        items: Vec::new(),
                        check_password: false,
                    });
                }
            }

            let triggered = shared
                .trigger_config
                .try_read()
                .map(|tc| tc.matches(ch))
                .unwrap_or_else(|_| is_trigger_char(ch));

            if triggered {
                let snapshot = st.buffer.as_string();
                let matched = shared
                    .matcher
                    .try_read()
                    .ok()
                    .and_then(|m| m.try_match(&snapshot, ch, &ctx));

                if let Some(m) = matched {
                    st.buffer.clear();
                    if !st.active_suggestions.is_empty() {
                        st.active_suggestions.clear();
                        st.active_suggest_typed.clear();
                        let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                            items: Vec::new(),
                            check_password: false,
                        });
                    }
                    shared.gate.begin(Instant::now());
                    let _ = shared.tx.send(WorkerJob::Expand {
                        matched: m,
                        hwnd: hwnd_raw,
                        process_name: ctx.process_name,
                    });
                    swallow = true;
                } else if ch == '\t'
                    && !st.active_suggestions.is_empty()
                    && st.active_suggest_hwnd == hwnd_raw
                {
                    let top_id = st.active_suggestions[0].phrase_id;
                    let typed_slice = st.active_suggest_typed.clone();
                    let accepted = shared
                        .matcher
                        .try_read()
                        .ok()
                        .and_then(|m| m.build_match_for_id(top_id, &typed_slice, '\0'));
                    if let Some(m) = accepted {
                        st.buffer.clear();
                        st.active_suggestions.clear();
                        st.active_suggest_typed.clear();
                        let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                            items: Vec::new(),
                            check_password: false,
                        });
                        shared.gate.begin(Instant::now());
                        let _ = shared.tx.send(WorkerJob::Expand {
                            matched: m,
                            hwnd: hwnd_raw,
                            process_name: ctx.process_name,
                        });
                        swallow = true;
                    } else {
                        st.buffer.push(ch);
                    }
                } else {
                    if !st.active_suggestions.is_empty() {
                        st.active_suggestions.clear();
                        st.active_suggest_typed.clear();
                        let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                            items: Vec::new(),
                            check_password: false,
                        });
                    }
                    // Tetik karakterini (boşluk, noktalama vb.) arabellekte tut ki kullanıcı
                    // geri silip düzelttiğinde kısaltma bağlamı kaybolmasın (§3.1)
                    st.buffer.push(ch);
                }
            } else {
                st.buffer.push(ch);
                if shared.suggest_enabled.load(Ordering::Relaxed) {
                    let snapshot = st.buffer.as_string();
                    let items = shared
                        .matcher
                        .try_read()
                        .ok()
                        .map(|m| m.suggest_prefix(&snapshot, &ctx, 3))
                        .unwrap_or_default();
                    let was_empty = st.active_suggestions.is_empty();
                    if items.is_empty() {
                        if !was_empty {
                            st.active_suggestions.clear();
                            st.active_suggest_typed.clear();
                            let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                                items: Vec::new(),
                                check_password: false,
                            });
                        }
                    } else {
                        let tlen = items[0].typed_len;
                        let chars: Vec<char> = snapshot.chars().collect();
                        let start = chars.len().saturating_sub(tlen);
                        st.active_suggest_typed = chars[start..].iter().collect();
                        st.active_suggest_hwnd = hwnd_raw;
                        st.active_suggest_process = ctx.process_name.clone();
                        st.active_suggestions = items.clone();
                        let _ = shared.tx.send(WorkerJob::SuggestionsChanged {
                            items,
                            check_password: true,
                        });
                    }
                }
            }
        }

        if swallow {
            LRESULT(1)
        } else {
            PASS
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn excluded_process_matching_is_case_insensitive() {
        let excl = vec!["keepassxc.exe".to_string(), "mstsc.exe".to_string()];
        assert!(is_process_excluded(Some("KeePassXC.EXE"), &excl));
        assert!(is_process_excluded(Some("mstsc.exe"), &excl));
        assert!(!is_process_excluded(Some("notepad.exe"), &excl));
        assert!(!is_process_excluded(None, &excl));
    }

    #[test]
    fn trigger_config_respects_toggles() {
        let mut tc = TriggerConfig::default();
        assert!(tc.matches(' '));
        assert!(tc.matches('\n'));
        assert!(tc.matches('\t'));
        assert!(tc.matches('.'));

        tc.tab = false;
        tc.punctuation = false;
        assert!(tc.matches(' '));
        assert!(tc.matches('\n'));
        assert!(!tc.matches('\t'));
        assert!(!tc.matches('.'));
        assert!(!tc.matches(','));
    }
}
