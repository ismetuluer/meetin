//! Hedef programa metin yazma motoru (§3.4, M1.6, M1.7, M4.2, M4.3, M4.5).
//!
//! - Kısa düz metin (≤ 200 karakter): `SendInput` + `KEYEVENTF_UNICODE` (pano hiç kullanılmaz).
//! - Uzun veya biçimli metin: pano yedeklenir → CF_HTML + RTF + CF_UNICODETEXT yapıştırılır → pano geri yüklenir.
//! - `{imleç}` varsa genişletmeden sonra gereken sayıda `←` tuşu gönderilir.
//! - Windows Terminal (`wt.exe`, `windowsterminal.exe`) için `Ctrl+Shift+V` kullanılır.

pub mod clipboard;
pub mod clipformats;
pub mod rich;

use thiserror::Error;

use crate::matcher::MatchResult;

use self::clipboard::PasteShortcut;

/// Kısa düz metin eşiği (§3.4).
pub const SHORT_TEXT_THRESHOLD: usize = 200;

/// Windows 11 WinUI 3 / TSF tabanlı uygulamalarda kısa metinlerde dahi
/// pano koruyarak yapıştırma kullanılan istisna listesi (§3.4).
pub const CLIPBOARD_PREFERRED_PROCESSES: &[&str] = &["notepad.exe"];

/// `Ctrl+Shift+V` ile yapıştırma isteyen terminal işlemleri (§3.4).
pub const CTRL_SHIFT_V_PROCESSES: &[&str] = &["windowsterminal.exe", "wt.exe"];

/// Pano okunmadığında metnin tuş olaylarıyla yazılıp yazılamayacağı (R4.6).
pub fn typing_fallback_allowed(process_name: Option<&str>) -> bool {
    !process_name.is_some_and(|p| {
        CLIPBOARD_PREFERRED_PROCESSES
            .iter()
            .any(|&c| c.eq_ignore_ascii_case(p))
    })
}

/// Hedef program için pano yapıştırma yöntemi seçilip seçilmeyeceğini belirler.
pub fn should_use_clipboard(text_char_len: usize, process_name: Option<&str>) -> bool {
    if text_char_len > SHORT_TEXT_THRESHOLD {
        return true;
    }
    if let Some(proc_name) = process_name {
        if CLIPBOARD_PREFERRED_PROCESSES
            .iter()
            .any(|&p| p.eq_ignore_ascii_case(proc_name))
        {
            return true;
        }
    }
    false
}

/// Hedef programa uygun yapıştırma kısayolunu döndürür.
pub fn paste_shortcut_for_process(process_name: Option<&str>) -> PasteShortcut {
    if let Some(proc_name) = process_name {
        if CTRL_SHIFT_V_PROCESSES
            .iter()
            .any(|&p| p.eq_ignore_ascii_case(proc_name))
        {
            return PasteShortcut::CtrlShiftV;
        }
    }
    PasteShortcut::CtrlV
}

#[derive(Debug, Error)]
pub enum InjectError {
    #[error("Pano şu an başka bir program tarafından kullanılıyor")]
    ClipboardBusy,
    #[error("Windows API hatası: {0}")]
    Win32(String),
    /// Yapıştırma tuşuna rağmen hedef program panoyu okumadı (R4.6); metin yazılmadı.
    #[error("Hedef program panoyu okumadı")]
    PasteNotRead,
}

impl InjectError {
    /// Hatayı günlüğe yazar. Yalnız hata türü ve Windows'un kendi iletisi yazılır; genişletilen
    /// metin ya da tuş vuruşu asla yazılmaz.
    pub fn log(&self, op: &'static str) {
        use crate::logging::{event, Field, Level};
        match self {
            InjectError::ClipboardBusy => event(
                Level::Warn,
                "inject.failed",
                &[
                    ("op", Field::Code(op)),
                    ("kind", Field::Code("clipboard_busy")),
                ],
            ),
            InjectError::Win32(msg) => event(
                Level::Warn,
                "inject.failed",
                &[
                    ("op", Field::Code(op)),
                    ("kind", Field::Code("win32")),
                    ("detail", Field::Sys(msg.clone())),
                ],
            ),
            InjectError::PasteNotRead => event(
                Level::Warn,
                "inject.failed",
                &[
                    ("op", Field::Code(op)),
                    ("kind", Field::Code("paste_not_read")),
                ],
            ),
        }
    }
}

/// `Result` hatasını günlüğe yazıp aynen geri verir.
pub fn logged<T>(res: Result<T, InjectError>, op: &'static str) -> Result<T, InjectError> {
    if let Err(e) = &res {
        e.log(op);
    }
    res
}

/// Saf ve test edilebilir enjeksiyon adımı.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InjectStep {
    Backspace,
    Enter,
    Tab,
    LeftArrow,
    UnicodeUnit(u16),
}

/// Kısa düz metin genişletmesi için gönderilecek olay dizisini üretir (saf fonksiyon).
pub fn build_short_text_sequence(
    abbr_char_len: usize,
    expanded: &str,
    trigger: char,
) -> Vec<InjectStep> {
    let mut steps = build_text_steps_without_trigger(abbr_char_len, expanded);

    // Tetik tuşunu sona ekle (§3.1)
    match trigger {
        '\n' | '\r' => steps.push(InjectStep::Enter),
        '\t' => steps.push(InjectStep::Tab),
        other => {
            let mut buf = [0u16; 2];
            for unit in other.encode_utf16(&mut buf) {
                steps.push(InjectStep::UnicodeUnit(*unit));
            }
        }
    }

    steps
}

fn build_text_steps_without_trigger(abbr_char_len: usize, text: &str) -> Vec<InjectStep> {
    let mut steps = Vec::with_capacity(abbr_char_len + text.len() + 2);
    for _ in 0..abbr_char_len {
        steps.push(InjectStep::Backspace);
    }
    for ch in text.chars() {
        match ch {
            '\n' => steps.push(InjectStep::Enter),
            '\r' => {}
            '\t' => steps.push(InjectStep::Tab),
            other => {
                let mut buf = [0u16; 2];
                for unit in other.encode_utf16(&mut buf) {
                    steps.push(InjectStep::UnicodeUnit(*unit));
                }
            }
        }
    }
    steps
}

/// `{imleç}` konumu için gereken sayıda `LeftArrow` adımını üretir (saf fonksiyon).
pub fn build_cursor_left_steps(left_count: usize) -> Vec<InjectStep> {
    vec![InjectStep::LeftArrow; left_count]
}

/// Yapıştırma sonrasında metni seçili bırakmak için gereken `Shift+Left` sayısını hesaplar.
/// `\r\n` satır sonlarını tek hareket sayar ve aşırı uzun seçimleri 2000 ile sınırlar.
pub fn build_reselect_left_count(text: &str) -> usize {
    let normalized = text.replace("\r\n", "\n");
    normalized.chars().count().min(2000)
}

/// Fiziksel `Shift` tuşları basılıyken `Ctrl+C`/`Ctrl+V` enjeksiyonlarının
/// `Ctrl+Shift+...` olmaması için geçici key-up olayı gönderir.
/// Genişletme sırasında kapıda bekletilen kullanıcı tuşlarını aynı sırayla yeniden gönderir
/// (§1.3). `REPLAYED_EXTRA_INFO` imzası taşırlar: kanca onları normal yazı gibi işler ama
/// yeniden kuyruğa almaz. Tuş kodu gönderilir, metin değil; klavye düzeni ve ölü tuşlar korunur.
pub fn replay_keys(keys: &[crate::hook::gate::QueuedKey]) {
    #[cfg(windows)]
    {
        use crate::hook::REPLAYED_EXTRA_INFO;
        use std::mem::size_of;
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
            KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, VIRTUAL_KEY,
        };
        if keys.is_empty() {
            return;
        }
        let inputs: Vec<INPUT> = keys
            .iter()
            .map(|k| {
                let mut flags = KEYBD_EVENT_FLAGS(0);
                if k.up {
                    flags |= KEYEVENTF_KEYUP;
                }
                if k.extended {
                    flags |= KEYEVENTF_EXTENDEDKEY;
                }
                INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: VIRTUAL_KEY(k.vk),
                            wScan: k.scan,
                            dwFlags: flags,
                            time: 0,
                            dwExtraInfo: REPLAYED_EXTRA_INFO,
                        },
                    },
                }
            })
            .collect();
        unsafe {
            let _ = SendInput(&inputs, size_of::<INPUT>() as i32);
        }
    }
    #[cfg(not(windows))]
    let _ = keys;
}

pub fn release_shift_keys() -> Result<(), InjectError> {
    #[cfg(windows)]
    {
        use crate::hook::INJECTED_EXTRA_INFO;
        use std::mem::size_of;
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
            MAPVK_VK_TO_VSC, VK_LSHIFT, VK_RSHIFT, VK_SHIFT,
        };
        let keys = [VK_SHIFT, VK_LSHIFT, VK_RSHIFT];
        let inputs: Vec<INPUT> = keys
            .iter()
            .map(|&vk| {
                let scan = unsafe { MapVirtualKeyW(vk.0 as u32, MAPVK_VK_TO_VSC) as u16 };
                INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: vk,
                            wScan: scan,
                            dwFlags: KEYEVENTF_KEYUP,
                            time: 0,
                            dwExtraInfo: INJECTED_EXTRA_INFO,
                        },
                    },
                }
            })
            .collect();
        unsafe {
            let _ = SendInput(&inputs, size_of::<INPUT>() as i32);
        }
    }
    Ok(())
}

/// Yapıştırılan metnin sonundan geriye doğru `char_count` karakteri `Shift+Left` ile yeniden seçer.
pub fn send_reselect_left(char_count: usize) -> Result<(), InjectError> {
    if char_count == 0 {
        return Ok(());
    }
    #[cfg(windows)]
    {
        use crate::hook::INJECTED_EXTRA_INFO;
        use std::mem::size_of;
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT,
            KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC, VK_LEFT, VK_SHIFT,
        };

        let scan_shift = unsafe { MapVirtualKeyW(VK_SHIFT.0 as u32, MAPVK_VK_TO_VSC) as u16 };
        let scan_left = unsafe { MapVirtualKeyW(VK_LEFT.0 as u32, MAPVK_VK_TO_VSC) as u16 };

        let mut inputs = Vec::with_capacity(char_count * 2 + 2);
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VK_SHIFT,
                    wScan: scan_shift,
                    dwFlags: Default::default(),
                    time: 0,
                    dwExtraInfo: INJECTED_EXTRA_INFO,
                },
            },
        });
        for _ in 0..char_count {
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_LEFT,
                        wScan: scan_left,
                        dwFlags: KEYEVENTF_EXTENDEDKEY,
                        time: 0,
                        dwExtraInfo: INJECTED_EXTRA_INFO,
                    },
                },
            });
            inputs.push(INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_LEFT,
                        wScan: scan_left,
                        dwFlags: KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: INJECTED_EXTRA_INFO,
                    },
                },
            });
        }
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VK_SHIFT,
                    wScan: scan_shift,
                    dwFlags: KEYEVENTF_KEYUP,
                    time: 0,
                    dwExtraInfo: INJECTED_EXTRA_INFO,
                },
            },
        });

        let sent = unsafe { SendInput(&inputs, size_of::<INPUT>() as i32) };
        if sent as usize != inputs.len() {
            return Err(InjectError::Win32(format!(
                "Yeniden seçim SendInput eksik: {sent}/{}",
                inputs.len()
            )));
        }
    }
    let _ = char_count;
    Ok(())
}

/// Değişkenleri ve `{imleç}` konumu çözümlenmiş ifadeyi (düz veya biçimli) hedef pencereye yazar.
pub fn inject_resolved(
    abbr_char_len: usize,
    plain: &str,
    html: Option<&str>,
    trigger: Option<char>,
    cursor_left_steps: usize,
    process_name: Option<&str>,
) -> Result<(), InjectError> {
    let shortcut = paste_shortcut_for_process(process_name);
    let char_len = plain.chars().count();
    let has_html = html.map(|h| !h.trim().is_empty()).unwrap_or(false);

    if has_html || should_use_clipboard(char_len, process_name) {
        if abbr_char_len > 0 {
            for _ in 0..abbr_char_len {
                send_steps(&[InjectStep::Backspace])?;
                std::thread::sleep(std::time::Duration::from_millis(2));
            }
            std::thread::sleep(std::time::Duration::from_millis(12));
        }

        if let Some(trig) = trigger {
            if trig != '\n' && trig != '\r' && trig != '\t' && !has_html {
                let mut full = plain.to_string();
                full.push(trig);
                paste_or_type(&full, None, shortcut, process_name)?;
            } else {
                paste_or_type(plain, html, shortcut, process_name)?;
                send_single_trigger(trig)?;
            }
        } else {
            paste_or_type(plain, html, shortcut, process_name)?;
        }
    } else {
        if abbr_char_len > 0 {
            let backspaces = vec![InjectStep::Backspace; abbr_char_len];
            send_steps(&backspaces)?;
            std::thread::sleep(std::time::Duration::from_millis(5));
        }

        let text_steps = match trigger {
            Some(trig) => build_short_text_sequence(0, plain, trig),
            None => build_text_steps_without_trigger(0, plain),
        };
        send_steps(&text_steps)?;
    }

    if cursor_left_steps > 0 {
        // Tetik eklendiyse imlecin tetikten de önce durması için +1 değil, metin içi konum korunur
        // (tetik varsa sona 1 karakter daha eklenmiş olduğu için 1 adım daha sola git).
        let extra = if trigger.is_some() { 1 } else { 0 };
        let arrows = build_cursor_left_steps(cursor_left_steps + extra);
        send_steps(&arrows)?;
    }

    Ok(())
}

/// Panodan yapıştırır; hedef panoyu okumadıysa (R4.6) aynı metni tuş olaylarıyla yazar.
/// Böylece kısaltma silinip yerine hiçbir şey gelmemesi ve ardından Backspace ile "geri al"ın
/// yazılmamış metin kadar karakteri (önceki satırdan) silmesi önlenir.
/// Tuş olaylarını karıştıran programlarda (`CLIPBOARD_PREFERRED_PROCESSES`) yedek yazma
/// yapılmaz; hata döner ve geri alma kaydı tutulmaz.
fn paste_or_type(
    text: &str,
    html: Option<&str>,
    shortcut: PasteShortcut,
    process_name: Option<&str>,
) -> Result<(), InjectError> {
    match clipboard::paste_rich_preserving_clipboard(text, html, shortcut) {
        Err(InjectError::PasteNotRead) if typing_fallback_allowed(process_name) => {
            crate::logging::event(
                crate::logging::Level::Warn,
                "inject.paste_typed_fallback",
                &[],
            );
            send_steps(&build_text_steps_without_trigger(0, text))
        }
        other => other,
    }
}

/// Geriye dönük uyumlu düz metin genişletme sarmalayıcısı.
pub fn inject_expansion(
    matched: &MatchResult,
    process_name: Option<&str>,
) -> Result<(), InjectError> {
    inject_resolved(
        matched.abbr_char_len,
        &matched.expanded_text,
        matched.content_html.as_deref(),
        Some(matched.trigger),
        0,
        process_name,
    )
}

/// Arama/alan adasından seçilen ifadeyi Backspace göndermeden doğrudan etkin pencereye yazar.
pub fn inject_plain_text_direct(text: &str, process_name: Option<&str>) -> Result<(), InjectError> {
    if text.chars().count() == 0 {
        return Ok(());
    }
    inject_resolved(0, text, None, None, 0, process_name)
}

/// Genişletme hemen ardından Backspace ile geri alınırsa metni silip orijinal kısaltmayı geri yazar (§3.1, M4.3).
pub fn inject_undo(chars_to_delete: usize, restore_abbr: &str) -> Result<(), InjectError> {
    for _ in 0..chars_to_delete {
        send_steps(&[InjectStep::Backspace])?;
        std::thread::sleep(std::time::Duration::from_millis(2));
    }
    if !restore_abbr.is_empty() {
        let steps = build_text_steps_without_trigger(0, restore_abbr);
        send_steps(&steps)?;
    }
    Ok(())
}

/// Yalnızca tek bir tetik tuşunu gönderir (ör. parola kutusunda yutulan tuşu iletmek için).
pub fn send_single_trigger(trigger: char) -> Result<(), InjectError> {
    let steps = build_short_text_sequence(0, "", trigger);
    send_steps(&steps)
}

#[cfg(windows)]
fn send_steps(steps: &[InjectStep]) -> Result<(), InjectError> {
    use crate::hook::INJECTED_EXTRA_INFO;
    use std::mem::size_of;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE,
        VIRTUAL_KEY, VK_BACK, VK_LEFT, VK_RETURN, VK_TAB,
    };

    if steps.is_empty() {
        return Ok(());
    }

    let mut inputs = Vec::with_capacity(steps.len() * 2);

    for step in steps {
        match *step {
            InjectStep::Backspace => {
                push_vk(&mut inputs, VK_BACK, INJECTED_EXTRA_INFO);
            }
            InjectStep::Enter => {
                push_vk(&mut inputs, VK_RETURN, INJECTED_EXTRA_INFO);
            }
            InjectStep::Tab => {
                push_vk(&mut inputs, VK_TAB, INJECTED_EXTRA_INFO);
            }
            InjectStep::LeftArrow => {
                push_vk(&mut inputs, VK_LEFT, INJECTED_EXTRA_INFO);
            }
            InjectStep::UnicodeUnit(unit) => {
                inputs.push(INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: VIRTUAL_KEY(0),
                            wScan: unit,
                            dwFlags: KEYEVENTF_UNICODE,
                            time: 0,
                            dwExtraInfo: INJECTED_EXTRA_INFO,
                        },
                    },
                });
                inputs.push(INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: VIRTUAL_KEY(0),
                            wScan: unit,
                            dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                            time: 0,
                            dwExtraInfo: INJECTED_EXTRA_INFO,
                        },
                    },
                });
            }
        }
    }

    let sent = unsafe { SendInput(&inputs, size_of::<INPUT>() as i32) };
    if sent as usize != inputs.len() {
        return Err(InjectError::Win32(format!(
            "SendInput eksik gönderdi: {sent}/{}",
            inputs.len()
        )));
    }
    Ok(())
}

#[cfg(windows)]
fn push_vk(
    inputs: &mut Vec<windows::Win32::UI::Input::KeyboardAndMouse::INPUT>,
    vk: windows::Win32::UI::Input::KeyboardAndMouse::VIRTUAL_KEY,
    extra: usize,
) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        MapVirtualKeyW, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
        MAPVK_VK_TO_VSC,
    };
    let scan = unsafe { MapVirtualKeyW(vk.0 as u32, MAPVK_VK_TO_VSC) as u16 };
    inputs.push(INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: scan,
                dwFlags: Default::default(),
                time: 0,
                dwExtraInfo: extra,
            },
        },
    });
    inputs.push(INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: scan,
                dwFlags: KEYEVENTF_KEYUP,
                time: 0,
                dwExtraInfo: extra,
            },
        },
    });
}

#[cfg(not(windows))]
fn send_steps(_steps: &[InjectStep]) -> Result<(), InjectError> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_exact_sequence_for_turkish_text_and_trigger() {
        let seq = build_short_text_sequence(4, "İğşü", ' ');
        // 4 Backspace + 4 Unicode harf + 1 boşluk = 9 adım
        assert_eq!(seq.len(), 9);
        assert_eq!(&seq[0..4], &[InjectStep::Backspace; 4]);
        assert_eq!(seq[4], InjectStep::UnicodeUnit('İ' as u16));
        assert_eq!(seq[5], InjectStep::UnicodeUnit('ğ' as u16));
        assert_eq!(seq[6], InjectStep::UnicodeUnit('ş' as u16));
        assert_eq!(seq[7], InjectStep::UnicodeUnit('ü' as u16));
        assert_eq!(seq[8], InjectStep::UnicodeUnit(' ' as u16));
    }

    #[test]
    fn handles_newlines_tabs_and_surrogate_pair_emoji() {
        let seq = build_short_text_sequence(2, "a\nb\t🐑", '\n');
        // 2 Backspace + 'a' + Enter + 'b' + Tab + 2 UTF-16 surrogate + Enter = 9
        assert_eq!(seq.len(), 9);
        assert_eq!(seq[3], InjectStep::Enter);
        assert_eq!(seq[5], InjectStep::Tab);
        assert_eq!(seq[8], InjectStep::Enter);
    }

    #[test]
    fn notepad_uses_clipboard_strategy_even_for_short_text() {
        assert!(!typing_fallback_allowed(Some("Notepad.exe")));
        assert!(typing_fallback_allowed(Some("Delphi7App.exe")));
        assert!(typing_fallback_allowed(None));
        assert!(should_use_clipboard(20, Some("Notepad.exe")));
        assert!(should_use_clipboard(20, Some("notepad.exe")));
        assert!(!should_use_clipboard(20, Some("WINWORD.EXE")));
        assert!(should_use_clipboard(250, Some("WINWORD.EXE")));
    }

    #[test]
    fn selects_ctrl_shift_v_for_windows_terminal_and_builds_left_arrows() {
        assert_eq!(
            paste_shortcut_for_process(Some("WindowsTerminal.exe")),
            PasteShortcut::CtrlShiftV
        );
        assert_eq!(
            paste_shortcut_for_process(Some("wt.exe")),
            PasteShortcut::CtrlShiftV
        );
        assert_eq!(
            paste_shortcut_for_process(Some("WINWORD.EXE")),
            PasteShortcut::CtrlV
        );
        assert_eq!(build_cursor_left_steps(3), vec![InjectStep::LeftArrow; 3]);
        assert_eq!(build_reselect_left_count("abc\r\ndef"), 7);
    }
}
