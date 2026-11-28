//! Süre sınırlı sorgu iş parçacığı (R4.6).
//!
//! "Odaktaki denetim parola kutusu mu" sorusu UI Automation ile başka bir sürece sorulur.
//! Yanıt vermeyen bir programda bu çağrı uzun süre ya da hiç dönmeyebilir. Önceden sorgu,
//! genişletmeyi yapan iş parçacığında doğrudan yapılıyordu: takılınca o iş parçacığı da
//! takılıyor ve Meetin yeniden başlatılana kadar hiçbir kısaltma genişlemiyordu.
//!
//! Burada sorgu ayrı bir iş parçacığında çalışır; çağıran en çok `timeout` kadar bekler.
//! Süre dolarsa iş parçacığı bırakılır (takılı kalan çağrı dönünce kendiliğinden biter) ve
//! sonraki sorgu yeni bir iş parçacığında yapılır. Bırakılıp hâlâ takılı olan iş parçacığı
//! sayısı sınırlıdır; sınıra ulaşılırsa yeni iş parçacığı açılmaz, sorgu hemen "süre doldu"
//! döner. Bu modül Windows çağrısı içermez; sorgunun kendisi dışarıdan verilir.
//!
//! İş parçacığının kurulumu (COM, UIA nesnesi) sorgu süresine sayılmaz: soğuk açılışta
//! yavaş olabilir ve yanlış "süre doldu" kaydı üretirdi. Kurulum için ayrı, daha uzun
//! bir sınır (`INIT_TIMEOUT`) vardır. Süresi dolan sorgunun geç gelen yanıtı istenirse
//! bir geri çağrıyla iletilir (ör. yavaş açılan parola kutusu sonradan tanınsın).

use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError, Sender, SyncSender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

/// Takılı kalmasına izin verilen en fazla bırakılmış iş parçacığı.
pub const MAX_ABANDONED: u32 = 4;

/// Yeni iş parçacığının kurulumu için en uzun bekleme.
pub const INIT_TIMEOUT: Duration = Duration::from_secs(3);

/// Süresi dolan sorgunun geç yanıtını alan geri çağrı.
pub type LateReply<T> = Box<dyn FnOnce(Option<T>) + Send + 'static>;

/// Bir sorgunun sonucu.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProbeOutcome<T> {
    /// Sorgu süresinde döndü (`None`: sorgu başarısız oldu).
    Answered(Option<T>),
    /// Süre doldu ya da takılı iş parçacığı sınırına ulaşıldı.
    TimedOut,
}

type Reply<T> = SyncSender<Option<T>>;
/// İş parçacığı başına bir kez çağrılır ve o iş parçacığının sorgu işlevini kurar
/// (ör. COM başlatma ve UIA nesnesi oluşturma).
type Factory<T> = Arc<dyn Fn() -> Box<dyn FnMut() -> Option<T>> + Send + Sync>;

struct Worker<T> {
    tx: Sender<Reply<T>>,
    /// Kurulum bitince bir kez sinyal verir; `None`: kurulum tamam.
    ready: Option<mpsc::Receiver<()>>,
}

pub struct TimedProbe<T: Send + 'static> {
    name: &'static str,
    factory: Factory<T>,
    worker: Mutex<Option<Worker<T>>>,
    /// Bırakılmış ve hâlâ çalışan (takılı) iş parçacığı sayısı.
    abandoned_alive: Arc<AtomicU32>,
    timeouts: AtomicU64,
}

impl<T: Send + 'static> TimedProbe<T> {
    pub fn new<F>(name: &'static str, factory: F) -> Self
    where
        F: Fn() -> Box<dyn FnMut() -> Option<T>> + Send + Sync + 'static,
    {
        Self {
            name,
            factory: Arc::new(factory),
            worker: Mutex::new(None),
            abandoned_alive: Arc::new(AtomicU32::new(0)),
            timeouts: AtomicU64::new(0),
        }
    }

    /// Toplam süre aşımı sayısı (teşhis günlüğü için).
    pub fn timeouts(&self) -> u64 {
        self.timeouts.load(Ordering::Relaxed)
    }

    /// Bırakılmış ve hâlâ takılı iş parçacığı sayısı.
    pub fn abandoned_alive(&self) -> u32 {
        self.abandoned_alive.load(Ordering::Relaxed)
    }

    fn spawn(&self) -> Option<Worker<T>> {
        let (tx, rx) = mpsc::channel::<Reply<T>>();
        let (ready_tx, ready_rx) = mpsc::sync_channel::<()>(1);
        let factory = Arc::clone(&self.factory);
        thread::Builder::new()
            .name(self.name.to_string())
            .spawn(move || {
                let mut query = factory();
                let _ = ready_tx.send(());
                // Gönderen düşünce (iş parçacığı bırakıldı ya da yenisi kuruldu) döngü biter.
                while let Ok(reply) = rx.recv() {
                    let _ = reply.send(query());
                }
            })
            .ok()?;
        Some(Worker {
            tx,
            ready: Some(ready_rx),
        })
    }

    /// Sorguyu çalıştırır, en çok `timeout` bekler (yeni iş parçacığının kurulumu hariç).
    pub fn query(&self, timeout: Duration) -> ProbeOutcome<T> {
        self.query_with_late(timeout, None)
    }

    /// `query` gibi; süre dolarsa ve takılı çağrı sonradan dönerse yanıtı `late`'e verir.
    pub fn query_with_late(
        &self,
        timeout: Duration,
        late: Option<LateReply<T>>,
    ) -> ProbeOutcome<T> {
        let mut worker = match self.worker.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        for _ in 0..2 {
            if worker.is_none() {
                if self.abandoned_alive.load(Ordering::Relaxed) >= MAX_ABANDONED {
                    self.timeouts.fetch_add(1, Ordering::Relaxed);
                    return ProbeOutcome::TimedOut;
                }
                *worker = self.spawn();
            }
            let Some(w) = worker.as_mut() else {
                return ProbeOutcome::Answered(None);
            };
            if let Some(ready) = w.ready.as_ref() {
                match ready.recv_timeout(INIT_TIMEOUT) {
                    Ok(()) => w.ready = None,
                    Err(RecvTimeoutError::Disconnected) => {
                        // Kurulum sırasında düştü (ör. panik); bir kez yenisiyle dene.
                        *worker = None;
                        continue;
                    }
                    Err(RecvTimeoutError::Timeout) => {
                        // Kurulum takıldı: iş parçacığını bırak, kurulum bitince kendisi biter.
                        let ready = w.ready.take();
                        *worker = None;
                        self.timeouts.fetch_add(1, Ordering::Relaxed);
                        self.track_abandoned(move || {
                            if let Some(r) = ready {
                                let _ = r.recv();
                            }
                        });
                        return ProbeOutcome::TimedOut;
                    }
                }
            }
            let (reply_tx, reply_rx) = mpsc::sync_channel(1);
            if w.tx.send(reply_tx).is_err() {
                // İş parçacığı bitmiş (ör. panik); bir kez yenisiyle dene.
                *worker = None;
                continue;
            }
            return match reply_rx.recv_timeout(timeout) {
                Ok(v) => ProbeOutcome::Answered(v),
                Err(RecvTimeoutError::Disconnected) => {
                    *worker = None;
                    ProbeOutcome::Answered(None)
                }
                Err(RecvTimeoutError::Timeout) => {
                    // Takılan iş parçacığını bırak: göndereni düşürünce, çağrı dönerse biter.
                    *worker = None;
                    self.timeouts.fetch_add(1, Ordering::Relaxed);
                    self.track_abandoned(move || {
                        // Takılı çağrı dönünce yanıt gelir ya da kanal kapanır.
                        if let (Ok(v), Some(late)) = (reply_rx.recv(), late) {
                            late(v);
                        }
                    });
                    ProbeOutcome::TimedOut
                }
            };
        }
        ProbeOutcome::Answered(None)
    }

    /// Bırakılan iş parçacığını `wait` dönene kadar izler, sonra sayacı düşürür.
    fn track_abandoned<W: FnOnce() + Send + 'static>(&self, wait: W) {
        let alive = Arc::clone(&self.abandoned_alive);
        alive.fetch_add(1, Ordering::Relaxed);
        let spawned = thread::Builder::new()
            .name(format!("{}-abandoned", self.name))
            .spawn(move || {
                wait();
                alive.fetch_sub(1, Ordering::Relaxed);
            });
        if spawned.is_err() {
            // İzleyici açılamadıysa sayaç kalıcı artmasın.
            self.abandoned_alive.fetch_sub(1, Ordering::Relaxed);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicBool;
    use std::time::Instant;

    fn probe_with(hang: Arc<AtomicBool>, answer: bool) -> TimedProbe<bool> {
        TimedProbe::new("test-probe", move || {
            let hang = Arc::clone(&hang);
            Box::new(move || {
                while hang.load(Ordering::Relaxed) {
                    thread::sleep(Duration::from_millis(5));
                }
                Some(answer)
            })
        })
    }

    #[test]
    fn hizli_sorgu_yanitini_dondurur() {
        let p = probe_with(Arc::new(AtomicBool::new(false)), true);
        assert_eq!(
            p.query(Duration::from_millis(500)),
            ProbeOutcome::Answered(Some(true))
        );
        assert_eq!(p.timeouts(), 0);
    }

    #[test]
    fn takilan_sorgu_sure_dolunca_doner_ve_yeni_is_parcacigi_acilir() {
        let hang = Arc::new(AtomicBool::new(true));
        let p = probe_with(Arc::clone(&hang), false);
        let start = Instant::now();
        assert_eq!(p.query(Duration::from_millis(60)), ProbeOutcome::TimedOut);
        assert!(start.elapsed() < Duration::from_millis(500));
        assert_eq!(p.timeouts(), 1);
        assert_eq!(p.abandoned_alive(), 1);

        // Takılma sürerken yeni sorgu yeni iş parçacığında da takılır, ama çağıran beklemez.
        assert_eq!(p.query(Duration::from_millis(30)), ProbeOutcome::TimedOut);
        assert_eq!(p.abandoned_alive(), 2);

        // Takılma çözülünce bırakılanlar biter, yeni sorgu yanıt alır.
        hang.store(false, Ordering::Relaxed);
        assert_eq!(
            p.query(Duration::from_millis(500)),
            ProbeOutcome::Answered(Some(false))
        );
        let deadline = Instant::now() + Duration::from_secs(2);
        while p.abandoned_alive() > 0 && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(5));
        }
        assert_eq!(p.abandoned_alive(), 0);
    }

    #[test]
    fn takili_is_parcacigi_siniri_asilmaz() {
        let hang = Arc::new(AtomicBool::new(true));
        let p = probe_with(Arc::clone(&hang), true);
        for _ in 0..MAX_ABANDONED {
            assert_eq!(p.query(Duration::from_millis(10)), ProbeOutcome::TimedOut);
        }
        assert_eq!(p.abandoned_alive(), MAX_ABANDONED);
        // Sınırda yeni iş parçacığı açılmaz, sorgu beklemeden döner.
        let start = Instant::now();
        assert_eq!(p.query(Duration::from_secs(5)), ProbeOutcome::TimedOut);
        assert!(start.elapsed() < Duration::from_millis(100));
        assert_eq!(p.abandoned_alive(), MAX_ABANDONED);
        hang.store(false, Ordering::Relaxed);
    }

    #[test]
    fn yavas_kurulum_sorgu_suresine_sayilmaz() {
        let p: TimedProbe<bool> = TimedProbe::new("test-slow-init", || {
            thread::sleep(Duration::from_millis(200));
            Box::new(|| Some(true))
        });
        // Sorgu süresi kurulumdan kısa, ama kurulum ayrı beklenir.
        assert_eq!(
            p.query(Duration::from_millis(50)),
            ProbeOutcome::Answered(Some(true))
        );
        assert_eq!(p.timeouts(), 0);
    }

    #[test]
    fn gec_yanit_geri_cagriya_iletilir() {
        let hang = Arc::new(AtomicBool::new(true));
        let p = probe_with(Arc::clone(&hang), true);
        let (tx, rx) = mpsc::channel();
        let late: LateReply<bool> = Box::new(move |v| {
            let _ = tx.send(v);
        });
        assert_eq!(
            p.query_with_late(Duration::from_millis(30), Some(late)),
            ProbeOutcome::TimedOut
        );
        hang.store(false, Ordering::Relaxed);
        assert_eq!(rx.recv_timeout(Duration::from_secs(2)), Ok(Some(true)));
    }

    #[test]
    fn biten_is_parcacigi_yerine_yenisi_kurulur() {
        let p: TimedProbe<bool> = TimedProbe::new("test-panic", || {
            let mut n = 0;
            Box::new(move || {
                n += 1;
                if n == 1 {
                    panic!("ilk sorgu düşer");
                }
                Some(true)
            })
        });
        // İlk sorgu iş parçacığını düşürür: yanıt yok.
        assert_eq!(
            p.query(Duration::from_millis(500)),
            ProbeOutcome::Answered(None)
        );
        // Yeni iş parçacığının ilk sorgusu da düşer (fabrika her iş parçacığında baştan kurar).
        assert_eq!(
            p.query(Duration::from_millis(500)),
            ProbeOutcome::Answered(None)
        );
    }
}
