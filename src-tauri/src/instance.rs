//! Oturum kilidi (R4.3): Meetin zaten açıkken ikinci kez başlatılan süreç, tek örnek
//! eklentisi onu kapatmadan önce kayıt günlüğüne "app.start" ve yanlış bir
//! "önceki oturum düzgün kapanmadı" uyarısı yazıyordu. Günlük açılmadan önce adlandırılmış
//! bir Windows mutex'i alınır; alınamıyorsa bu süreç ikinci örnektir ve günlüğe dokunmaz.
//! Kilit süreç kapanınca işletim sistemi tarafından bırakılır (çökmede de).

/// Kurulu ve portable Meetin aynı tek örnek kimliğini (com.meetin.app) paylaşır.
pub const SESSION_MUTEX_NAME: &str = "Local\\com.meetin.app.session";

/// Süreç boyunca tutulan kilit; düşünce kapatılır.
pub struct SessionGuard {
    #[cfg(windows)]
    handle: ::windows::Win32::Foundation::HANDLE,
}

#[cfg(windows)]
impl Drop for SessionGuard {
    fn drop(&mut self) {
        // SAFETY: tanıtıcı `acquire` içinde CreateMutexW'den alındı ve yalnız burada kapanır.
        unsafe {
            let _ = ::windows::Win32::Foundation::CloseHandle(self.handle);
        }
    }
}

/// Kilidi almayı dener. `Some`: bu süreç ilk örnek. `None`: başka bir Meetin açık.
/// Kilit oluşturulamazsa (beklenmeyen sistem hatası) ilk örnek sayılır; günlük kaybolmasın.
pub fn acquire(name: &str) -> Option<SessionGuard> {
    #[cfg(windows)]
    {
        use ::windows::core::PCWSTR;
        use ::windows::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS};
        use ::windows::Win32::System::Threading::CreateMutexW;

        let wide: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
        // SAFETY: `wide` NUL ile biter ve çağrı süresince yaşar.
        let created = unsafe { CreateMutexW(None, false, PCWSTR(wide.as_ptr())) };
        match created {
            Ok(handle) => {
                // SAFETY: CreateMutexW'den hemen sonra okunur; araya başka API çağrısı girmez.
                let already = unsafe { GetLastError() } == ERROR_ALREADY_EXISTS;
                if already {
                    // SAFETY: bu süreçte açılan tanıtıcı; sahibi değiliz, kapatmak güvenli.
                    unsafe {
                        let _ = CloseHandle(handle);
                    }
                    None
                } else {
                    Some(SessionGuard { handle })
                }
            }
            Err(_) => Some(SessionGuard {
                handle: ::windows::Win32::Foundation::HANDLE::default(),
            }),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = name;
        Some(SessionGuard {})
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn second_acquire_with_same_name_is_refused_until_first_drops() {
        let name = format!("Local\\com.meetin.app.test.{}", std::process::id());
        let first = acquire(&name);
        assert!(first.is_some(), "ilk örnek kilidi almalı");
        assert!(acquire(&name).is_none(), "ikinci örnek kilidi alamamalı");
        drop(first);
        assert!(
            acquire(&name).is_some(),
            "ilk örnek kapanınca kilit boşalmalı"
        );
    }
}
