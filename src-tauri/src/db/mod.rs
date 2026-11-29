//! SQLite depolama katmanı (§7.1, §7.2, §7.3).
//!
//! Tüm yazmalar işlem (transaction) içinde yapılır, silme işlemleri `deleted_at`
//! ile çöp kutusuna taşır.

pub mod backup;
pub mod schema;

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use chrono::{Local, NaiveDate};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::matcher::case::CaseMode;
use crate::matcher::{AppRule, AppRuleKind, PhraseEntry};

#[derive(Debug, Error)]
pub enum DbError {
    #[error("Veritabanı hatası: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Dosya sistemi hatası: {0}")]
    Io(#[from] std::io::Error),
    #[error("Kilit alınamadı")]
    LockPoisoned,
    #[error("Kayıt bulunamadı: {0}")]
    NotFound(i64),
    #[error("Geçersiz veri: {0}")]
    InvalidInput(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhraseRecord {
    pub id: i64,
    pub folder_id: Option<i64>,
    #[serde(default)]
    pub folder_ids: Vec<i64>,
    pub abbr: String,
    pub content: String,
    pub content_html: Option<String>,
    pub description: String,
    pub case_mode: CaseMode,
    pub shortcut: Option<String>,
    pub enabled: bool,
    pub use_count: i64,
    pub last_used_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewPhrase {
    pub abbr: String,
    pub content: String,
    pub content_html: Option<String>,
    #[serde(default)]
    pub description: String,
    pub folder_id: Option<i64>,
    #[serde(default)]
    pub folder_ids: Vec<i64>,
    #[serde(default)]
    pub case_mode: CaseMode,
    pub shortcut: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
}

/// Her klasörün tam yolu (`Liderler/Dışişleri`), dışa aktarma için (R4.11). Bozuk ağaçta
/// (döngü) yol, döngüye girmeden önceki kısımla sınırlanır.
pub fn folder_path_map(folders: &[FolderRecord]) -> std::collections::HashMap<i64, String> {
    use std::collections::HashMap;
    let by_id: HashMap<i64, &FolderRecord> = folders.iter().map(|f| (f.id, f)).collect();
    folders
        .iter()
        .map(|f| {
            let mut parts = vec![f.name.as_str()];
            let mut seen = vec![f.id];
            let mut cursor = f.parent_id;
            while let Some(pid) = cursor {
                if seen.contains(&pid) {
                    break;
                }
                let Some(p) = by_id.get(&pid) else {
                    break;
                };
                parts.push(p.name.as_str());
                seen.push(pid);
                cursor = p.parent_id;
            }
            parts.reverse();
            (f.id, parts.join("/"))
        })
        .collect()
}

/// Tek ifadenin harf uyumu (toplu değişiklik ve geri alma, R4.8).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct CaseModeChange {
    pub id: i64,
    pub case_mode: CaseMode,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdatePhrase {
    pub id: i64,
    pub abbr: String,
    pub content: String,
    pub content_html: Option<String>,
    #[serde(default)]
    pub description: String,
    pub folder_id: Option<i64>,
    #[serde(default)]
    pub folder_ids: Vec<i64>,
    #[serde(default)]
    pub case_mode: CaseMode,
    pub shortcut: Option<String>,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub tags: Vec<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FolderRecord {
    pub id: i64,
    pub parent_id: Option<i64>,
    pub name: String,
    pub color: Option<String>,
    pub sort_order: i64,
    /// Klasör kısaltması (R4.12); yazınca klasördeki ifadelerin hepsi yazılır.
    #[serde(default)]
    pub abbr: Option<String>,
}

/// Kısaltma çakışma denetiminde kaydın kendisi atlanır.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum AbbrOwner {
    New,
    Phrase(i64),
    Folder(i64),
}

/// Klasör kısaltması ayarları (R4.12, Ayarlar'dan düzenlenir).
pub const FOLDER_ABBR_SEPARATOR_KEY: &str = "folder_abbr_separator";
pub const FOLDER_ABBR_SUBFOLDERS_KEY: &str = "folder_abbr_include_subfolders";

/// Klasör kısaltmasında ifadeler arasına konan ayraç.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FolderAbbrSeparator {
    /// Her ifade yeni satırda (varsayılan).
    NewLine,
    /// İfadeler arasında bir boş satır.
    BlankLine,
    /// Yan yana, aralarında boşluk.
    Space,
}

impl FolderAbbrSeparator {
    pub fn parse(raw: Option<&str>) -> Self {
        match raw {
            Some("blank_line") => Self::BlankLine,
            Some("space") => Self::Space,
            _ => Self::NewLine,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::NewLine => "new_line",
            Self::BlankLine => "blank_line",
            Self::Space => "space",
        }
    }

    fn text(self) -> &'static str {
        match self {
            Self::NewLine => "\n",
            Self::BlankLine => "\n\n",
            Self::Space => " ",
        }
    }

    fn html(self) -> &'static str {
        match self {
            Self::NewLine => "<br>",
            Self::BlankLine => "<br><br>",
            Self::Space => " ",
        }
    }
}

/// Düz metni HTML'e çevirir (klasör kısaltmasında biçimli ifadelerle birleşirken).
fn plain_to_html(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\n' => out.push_str("<br>"),
            '\r' => {}
            other => out.push(other),
        }
    }
    out
}

/// Klasör silmenin geri alınabilmesi için silinenlerin kaydı (R4.12). Yalnız bellekte tutulur.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FolderDeleteSnapshot {
    /// Üstten alta sıralı silinen klasörler.
    pub folders: Vec<FolderRecord>,
    /// `phrase_folders` bağları (ifade, klasör).
    pub links: Vec<(i64, i64)>,
    /// Eski tekil `phrases.folder_id` değerleri (ifade, klasör).
    pub primary: Vec<(i64, i64)>,
    /// Bu silmeyle çöpe giden ifadeler.
    pub trashed: Vec<i64>,
    /// Çöp kutusundaki klasör kaydı (`folder_trash.id`).
    #[serde(default)]
    pub trash_id: i64,
}

/// Çöp kutusunda listelenen silinmiş klasör (R4.12).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FolderTrashItem {
    pub id: i64,
    pub name: String,
    pub deleted_at: String,
    /// Alt klasörler dahil klasör sayısı.
    pub folder_count: usize,
    /// Bu silmeyle çöpe giden ifade sayısı.
    pub phrase_count: usize,
}

/// Klasör rengi: hazır renk (`c1`…`c16`, temaya göre ayarlanır) ya da kullanıcının
/// oluşturduğu `#rrggbb` (R4.14).
pub fn is_valid_folder_color(c: &str) -> bool {
    if let Some(n) = c.strip_prefix('c') {
        return n.parse::<u8>().is_ok_and(|n| (1..=16).contains(&n)) && !n.starts_with('0');
    }
    c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|ch| ch.is_ascii_hexdigit())
}

const FOLDER_COLS: &str = "id, parent_id, name, color, sort_order, abbr";

fn folder_from_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<FolderRecord> {
    Ok(FolderRecord {
        id: r.get(0)?,
        parent_id: r.get(1)?,
        name: r.get(2)?,
        color: r.get(3)?,
        sort_order: r.get(4)?,
        abbr: r.get(5)?,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhraseVersionRecord {
    pub id: i64,
    pub phrase_id: i64,
    pub abbr: String,
    pub content: String,
    pub content_html: Option<String>,
    pub description: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClipboardHistoryRecord {
    pub id: i64,
    pub content: String,
    pub content_html: Option<String>,
    pub copied_at: String,
    pub source_process: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopPhraseStat {
    pub id: i64,
    pub abbr: String,
    pub use_count: i64,
    pub last_used_at: Option<String>,
}

/// İstatistik sütunlarının dönemi (R3.0g).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UsageRange {
    Day,
    Week,
    Month,
}

/// Bir dönemin başlangıç günü (YYYY-AA-GG) ve o dönemdeki genişletme sayısı.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UsageBucket {
    pub start: String,
    pub count: i64,
}

/// Günlük sayıları döneme toplar; eskiden yeniye sabit sayıda dönem (14 gün / 12 hafta / 12 ay).
pub fn bucketize_usage(
    range: UsageRange,
    today: NaiveDate,
    daily: &[(NaiveDate, i64)],
) -> Vec<UsageBucket> {
    use chrono::{Datelike, Duration};
    let start_of = |d: NaiveDate| -> NaiveDate {
        match range {
            UsageRange::Day => d,
            UsageRange::Week => d - Duration::days(i64::from(d.weekday().num_days_from_monday())),
            UsageRange::Month => d.with_day(1).unwrap_or(d),
        }
    };
    let current = start_of(today);
    let mut starts: Vec<NaiveDate> = Vec::new();
    match range {
        UsageRange::Day => {
            for i in (0..14).rev() {
                starts.push(current - Duration::days(i));
            }
        }
        UsageRange::Week => {
            for i in (0..12).rev() {
                starts.push(current - Duration::weeks(i));
            }
        }
        UsageRange::Month => {
            for i in (0..12).rev() {
                let months = current.year() * 12 + current.month0() as i32 - i;
                if let Some(d) = NaiveDate::from_ymd_opt(
                    months.div_euclid(12),
                    months.rem_euclid(12) as u32 + 1,
                    1,
                ) {
                    starts.push(d);
                }
            }
        }
    }
    starts
        .iter()
        .map(|&start| UsageBucket {
            start: start.format("%Y-%m-%d").to_string(),
            count: daily
                .iter()
                .filter(|(d, _)| start_of(*d) == start)
                .map(|(_, n)| n)
                .sum(),
        })
        .collect()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsageStats {
    pub today_count: i64,
    pub week_count: i64,
    pub total_count: i64,
    pub saved_chars: i64,
    pub saved_minutes: f64,
    pub active_phrases: i64,
    pub top_phrases: Vec<TopPhraseStat>,
}

/// Portable bayrak dosyaları: şartnamedeki `portable.flag` ve v1.1–1.3'ün `local-data.flag`'i.
pub const PORTABLE_FLAGS: [&str; 2] = ["portable.flag", "local-data.flag"];

/// EXE klasöründe portable bayrağı var mı?
pub fn has_portable_flag(exe_dir: &Path) -> bool {
    PORTABLE_FLAGS.iter().any(|f| exe_dir.join(f).exists())
}

/// Çalışan EXE'nin klasörü.
pub fn exe_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."))
}

/// Klasörü oluşturur ve içine gerçekten yazılabildiğini dener (salt okunur USB, izin yok).
pub fn ensure_writable_dir(dir: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let probe = dir.join(".meetin-yazma-denemesi");
    std::fs::write(&probe, b"ok")?;
    std::fs::remove_file(&probe)
}

/// Portable sürümün yedek klasörü: EXE'nin yanındaki `data\backups` (Saul kararı, R1.5).
pub fn portable_backups_dir(exe_dir: &Path) -> PathBuf {
    exe_dir.join("data").join("backups")
}

/// Portable başka bir bilgisayarda ilk kez açıldı: kullanıcı klasöründe veritabanı yoksa ve
/// portable klasörde yedek varsa en yenisini geri yükleme adayı olarak döndürür.
pub fn portable_restore_candidate(
    data_dir: &Path,
    backups_dir: &Path,
) -> Option<backup::BackupFileInfo> {
    if data_dir.join("meetin.db").exists() {
        return None;
    }
    backup::list_backups(backups_dir).ok()?.into_iter().next()
}

/// Veritabanının tutarlı bir kopyasını alır (kaynak salt okunur açılır, `VACUUM INTO`).
pub fn copy_database(src: &Path, dst: &Path) -> Result<(), DbError> {
    if let Some(parent) = dst.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let conn = Connection::open_with_flags(src, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let escaped = dst.to_string_lossy().replace('\'', "''");
    conn.execute_batch(&format!("VACUUM INTO '{escaped}';"))?;
    Ok(())
}

/// Veri dizinini belirler (§7.2, Saul kararı R1.5): kurulumlu ve portable sürüm verisini
/// `%APPDATA%\Meetin\` içinde tutar; güncellemede ya da klasör silinince veri kaybolmaz.
/// Portable sürümün yedekleri ayrıca EXE yanındaki `data\backups` klasörüne yazılır.
/// `%APPDATA%` yoksa (çok nadir) EXE yanındaki `data` kullanılır.
pub fn resolve_data_dir(exe_dir: &Path, appdata_dir: Option<&Path>) -> PathBuf {
    if let Some(appdata) = appdata_dir {
        return appdata.join("Meetin");
    }
    exe_dir.join("data")
}

/// Çalışma zamanında gerçek veri dizinini çözer.
pub fn runtime_data_dir() -> PathBuf {
    let appdata = std::env::var_os("APPDATA").map(PathBuf::from);
    resolve_data_dir(&exe_dir(), appdata.as_deref())
}

pub struct Storage {
    conn: Mutex<Connection>,
    db_path: PathBuf,
    /// Yedek klasörü; verilmezse veritabanının yanındaki `backups`.
    backups_dir: Option<PathBuf>,
}

impl Storage {
    pub fn open(db_path: &Path) -> Result<Self, DbError> {
        if let Some(parent) = db_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        match Connection::open(db_path) {
            Ok(mut conn) => match schema::run_migrations(&mut conn) {
                Ok(_) => Ok(Self {
                    conn: Mutex::new(conn),
                    db_path: db_path.to_path_buf(),
                    backups_dir: None,
                }),
                Err(err) if db_path.exists() => {
                    let ro = Connection::open_with_flags(
                        db_path,
                        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY
                            | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
                    )
                    .map_err(|_| err)?;
                    Ok(Self {
                        conn: Mutex::new(ro),
                        db_path: db_path.to_path_buf(),
                        backups_dir: None,
                    })
                }
                Err(err) => Err(err),
            },
            Err(err) if db_path.exists() => {
                let ro = Connection::open_with_flags(
                    db_path,
                    rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY
                        | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
                )
                .map_err(|_| err)?;
                Ok(Self {
                    conn: Mutex::new(ro),
                    db_path: db_path.to_path_buf(),
                    backups_dir: None,
                })
            }
            Err(err) => Err(err.into()),
        }
    }

    pub fn db_path(&self) -> &Path {
        &self.db_path
    }

    pub fn backups_dir(&self) -> PathBuf {
        self.backups_dir.clone().unwrap_or_else(|| {
            self.db_path
                .parent()
                .unwrap_or_else(|| Path::new("."))
                .join("backups")
        })
    }

    /// Yedeklerin yazılacağı klasörü belirler (portable: EXE yanındaki `data\backups`).
    pub fn with_backups_dir(mut self, dir: Option<PathBuf>) -> Self {
        self.backups_dir = dir;
        self
    }

    pub fn ensure_daily_backup_today(&self) -> Result<Option<PathBuf>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let today = Local::now().date_naive();
        backup::ensure_daily_backup(
            &conn,
            &self.backups_dir(),
            today,
            backup::DEFAULT_MAX_BACKUPS,
        )
    }

    pub fn create_backup_now(&self) -> Result<backup::BackupFileInfo, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        backup::create_timestamped_backup(
            &conn,
            &self.backups_dir(),
            "",
            backup::DEFAULT_MAX_BACKUPS,
        )
    }

    /// Kapanış yedeği: son saatte yedek alındıysa atlanır (`None`).
    pub fn create_exit_backup(&self) -> Result<Option<backup::BackupFileInfo>, DbError> {
        if !backup::exit_backup_due(backup::newest_backup_age(&self.backups_dir())) {
            return Ok(None);
        }
        self.create_backup_now().map(Some)
    }

    pub fn list_backups(&self) -> Result<Vec<backup::BackupFileInfo>, DbError> {
        backup::list_backups(&self.backups_dir())
    }

    /// Yedek dosyasından geri yükler; öncesinde mevcut veritabanının emniyet yedeğini alır (§7.3, M6.5).
    pub fn restore_from_backup(&self, filename: &str) -> Result<backup::BackupFileInfo, DbError> {
        if filename.contains('/')
            || filename.contains('\\')
            || filename.contains("..")
            || !filename.ends_with(".db")
        {
            return Err(DbError::InvalidInput(
                "Geçersiz yedek dosya adı".to_string(),
            ));
        }
        let backups_dir = self.backups_dir();
        let src_path = backups_dir.join(filename);
        if !src_path.is_file() {
            return Err(DbError::InvalidInput(
                "Yedek dosyası bulunamadı".to_string(),
            ));
        }

        // Seçilen yedeğin geçerli bir Meetin veritabanı olduğunu doğrula
        {
            let probe = Connection::open(&src_path)?;
            let _: i64 = probe.query_row("SELECT COUNT(*) FROM phrases", [], |r| r.get(0))?;
        }

        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        // Mevcut veritabanını bozmadan önce emniyet yedeği al
        let safety_copy = backup::create_timestamped_backup(
            &conn,
            &backups_dir,
            "pre-restore-",
            backup::DEFAULT_MAX_BACKUPS,
        )?;
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");

        // Windows dosya kilidini bırakmak için geçici bellek bağlantısına geç
        *conn = Connection::open_in_memory()?;

        for suffix in ["-wal", "-shm"] {
            let side = PathBuf::from(format!("{}{}", self.db_path.to_string_lossy(), suffix));
            if side.exists() {
                let _ = std::fs::remove_file(side);
            }
        }
        std::fs::copy(&src_path, &self.db_path)?;

        let mut reopened = Connection::open(&self.db_path)?;
        schema::run_migrations(&mut reopened)?;
        *conn = reopened;

        Ok(safety_copy)
    }

    pub fn create_backup_for_date(
        &self,
        backups_dir: &Path,
        date: NaiveDate,
        max_backups: usize,
    ) -> Result<PathBuf, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        backup::create_backup(&conn, backups_dir, date, max_backups)
    }

    fn normalized_folder_ids(folder_id: Option<i64>, folder_ids: &[i64]) -> Vec<i64> {
        let mut out = Vec::new();
        for &fid in folder_ids {
            if !out.contains(&fid) {
                out.push(fid);
            }
        }
        if out.is_empty() {
            if let Some(fid) = folder_id {
                out.push(fid);
            }
        }
        out
    }

    fn sync_phrase_folders_tx(
        tx: &rusqlite::Transaction<'_>,
        phrase_id: i64,
        folder_ids: &[i64],
    ) -> Result<(), DbError> {
        tx.execute(
            "DELETE FROM phrase_folders WHERE phrase_id = ?1",
            params![phrase_id],
        )?;
        for &fid in folder_ids {
            tx.execute(
                "INSERT OR IGNORE INTO phrase_folders (phrase_id, folder_id) VALUES (?1, ?2)",
                params![phrase_id, fid],
            )?;
        }
        Ok(())
    }

    fn load_phrase_folders(
        conn: &Connection,
        phrase_id: i64,
        fallback_folder_id: Option<i64>,
    ) -> Result<Vec<i64>, DbError> {
        let mut stmt = conn.prepare(
            "SELECT folder_id FROM phrase_folders WHERE phrase_id = ?1 ORDER BY folder_id",
        )?;
        let rows = stmt.query_map(params![phrase_id], |r| r.get::<_, i64>(0))?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        if out.is_empty() {
            if let Some(fid) = fallback_folder_id {
                out.push(fid);
            }
        }
        Ok(out)
    }

    fn ensure_unique_abbr_tx(
        tx: &rusqlite::Transaction<'_>,
        abbr: &str,
        exclude: AbbrOwner,
    ) -> Result<(), DbError> {
        let fold: bool = tx
            .query_row(
                "SELECT value FROM settings WHERE key = 'fold_dotted_i'",
                [],
                |r| r.get::<_, String>(0),
            )
            .optional()?
            .map(|v| v == "true")
            .unwrap_or(false);
        let target_norm = crate::matcher::case::normalize_abbr(abbr, fold);
        let mut stmt = tx.prepare("SELECT id, abbr FROM phrases WHERE deleted_at IS NULL")?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for row in rows {
            let (id, existing_abbr) = row?;
            if exclude == AbbrOwner::Phrase(id) {
                continue;
            }
            if crate::matcher::case::normalize_abbr(&existing_abbr, fold) == target_norm {
                return Err(DbError::InvalidInput(format!(
                    "Bu kısaltma zaten mevcut: {existing_abbr}"
                )));
            }
        }
        // Klasör kısaltmaları da aynı ad alanındadır (R4.12)
        let mut stmt = tx.prepare("SELECT id, abbr FROM folders WHERE abbr IS NOT NULL")?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
        for row in rows {
            let (id, existing_abbr) = row?;
            if exclude == AbbrOwner::Folder(id) {
                continue;
            }
            if crate::matcher::case::normalize_abbr(&existing_abbr, fold) == target_norm {
                return Err(DbError::InvalidInput(format!(
                    "Bu kısaltma bir klasörde kullanılıyor: {existing_abbr}"
                )));
            }
        }
        Ok(())
    }

    /// Yeni ifade ekler (transaction içinde).
    pub fn create_phrase(&self, input: &NewPhrase) -> Result<PhraseRecord, DbError> {
        let abbr = input.abbr.trim();
        if abbr.is_empty() {
            return Err(DbError::InvalidInput("Kısaltma boş olamaz".to_string()));
        }

        let folder_ids = Self::normalized_folder_ids(input.folder_id, &input.folder_ids);
        let primary_folder = folder_ids.first().copied();

        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;

        Self::ensure_unique_abbr_tx(&tx, abbr, AbbrOwner::New)?;

        tx.execute(
            "INSERT INTO phrases (folder_id, abbr, content, content_html, description, case_mode, shortcut)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                primary_folder,
                abbr,
                input.content,
                input.content_html,
                input.description,
                input.case_mode.as_str(),
                input.shortcut,
            ],
        )?;
        let id = tx.last_insert_rowid();

        Self::sync_phrase_folders_tx(&tx, id, &folder_ids)?;
        Self::sync_tags_tx(&tx, id, &input.tags)?;
        tx.commit()?;

        drop(conn);
        self.get_phrase(id)?.ok_or(DbError::NotFound(id))
    }

    /// Mevcut ifadeyi günceller ve önceki sürümü `phrase_versions` tablosuna kaydeder.
    pub fn update_phrase(&self, input: &UpdatePhrase) -> Result<PhraseRecord, DbError> {
        let abbr = input.abbr.trim();
        if abbr.is_empty() {
            return Err(DbError::InvalidInput("Kısaltma boş olamaz".to_string()));
        }

        let folder_ids = Self::normalized_folder_ids(input.folder_id, &input.folder_ids);
        let primary_folder = folder_ids.first().copied();

        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;

        // Önceki hâli sürüm geçmişine ekle
        let prev: Option<(String, String, Option<String>, String)> = tx
            .query_row(
                "SELECT abbr, content, content_html, description FROM phrases WHERE id = ?1",
                params![input.id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?;

        let Some((prev_abbr, prev_content, prev_html, prev_desc)) = prev else {
            return Err(DbError::NotFound(input.id));
        };

        Self::ensure_unique_abbr_tx(&tx, abbr, AbbrOwner::Phrase(input.id))?;

        if prev_abbr != abbr
            || prev_content != input.content
            || prev_html != input.content_html
            || prev_desc != input.description
        {
            tx.execute(
                "INSERT INTO phrase_versions (phrase_id, abbr, content, content_html, description)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![input.id, prev_abbr, prev_content, prev_html, prev_desc],
            )?;
        }

        tx.execute(
            "UPDATE phrases
             SET folder_id = ?1,
                 abbr = ?2,
                 content = ?3,
                 content_html = ?4,
                 description = ?5,
                 case_mode = ?6,
                 shortcut = ?7,
                 enabled = ?8,
                 updated_at = datetime('now')
             WHERE id = ?9",
            params![
                primary_folder,
                abbr,
                input.content,
                input.content_html,
                input.description,
                input.case_mode.as_str(),
                input.shortcut,
                if input.enabled { 1 } else { 0 },
                input.id,
            ],
        )?;

        Self::sync_phrase_folders_tx(&tx, input.id, &folder_ids)?;
        Self::sync_tags_tx(&tx, input.id, &input.tags)?;
        tx.commit()?;

        drop(conn);
        self.get_phrase(input.id)?
            .ok_or(DbError::NotFound(input.id))
    }

    /// Birden çok ifadenin harf uyumunu tek işlemde değiştirir (R4.8). Önceki modları
    /// döndürür; "Geri al" aynı fonksiyonla bunları geri yazar. Biri bulunamazsa hiçbiri
    /// değişmez. Harf uyumu sürüm geçmişinde tutulmadığı için oraya kayıt düşülmez.
    pub fn set_case_modes(
        &self,
        changes: &[CaseModeChange],
    ) -> Result<Vec<CaseModeChange>, DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let mut previous = Vec::with_capacity(changes.len());
        for change in changes {
            let prev: Option<String> = tx
                .query_row(
                    "SELECT case_mode FROM phrases WHERE id = ?1",
                    params![change.id],
                    |r| r.get(0),
                )
                .optional()?;
            let Some(prev) = prev else {
                return Err(DbError::NotFound(change.id));
            };
            let prev = CaseMode::parse(&prev);
            if prev != change.case_mode {
                tx.execute(
                    "UPDATE phrases SET case_mode = ?1, updated_at = datetime('now') WHERE id = ?2",
                    params![change.case_mode.as_str(), change.id],
                )?;
            }
            previous.push(CaseModeChange {
                id: change.id,
                case_mode: prev,
            });
        }
        tx.commit()?;
        Ok(previous)
    }

    /// İfadeyi sürükle-bırak ile klasöre taşır veya `copy = true` ise hedef klasöre de ekler.
    pub fn move_or_copy_phrase_folder(
        &self,
        phrase_id: i64,
        target_folder_id: Option<i64>,
        source_folder_id: Option<i64>,
        copy: bool,
    ) -> Result<PhraseRecord, DbError> {
        {
            let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
            let tx = conn.transaction()?;

            let exists: Option<i64> = tx
                .query_row(
                    "SELECT id FROM phrases WHERE id = ?1",
                    params![phrase_id],
                    |r| r.get(0),
                )
                .optional()?;
            if exists.is_none() {
                return Err(DbError::NotFound(phrase_id));
            }

            match target_folder_id {
                None => {
                    if !copy {
                        tx.execute(
                            "DELETE FROM phrase_folders WHERE phrase_id = ?1",
                            params![phrase_id],
                        )?;
                        tx.execute(
                            "UPDATE phrases SET folder_id = NULL, updated_at = datetime('now') WHERE id = ?1",
                            params![phrase_id],
                        )?;
                    }
                }
                Some(tid) => {
                    if !copy {
                        if let Some(sid) = source_folder_id {
                            if sid != tid {
                                tx.execute(
                                    "DELETE FROM phrase_folders WHERE phrase_id = ?1 AND folder_id = ?2",
                                    params![phrase_id, sid],
                                )?;
                            }
                        } else {
                            tx.execute(
                                "DELETE FROM phrase_folders WHERE phrase_id = ?1",
                                params![phrase_id],
                            )?;
                        }
                    }
                    tx.execute(
                        "INSERT OR IGNORE INTO phrase_folders (phrase_id, folder_id) VALUES (?1, ?2)",
                        params![phrase_id, tid],
                    )?;
                    let first_folder: Option<i64> = tx
                        .query_row(
                            "SELECT folder_id FROM phrase_folders WHERE phrase_id = ?1 ORDER BY folder_id LIMIT 1",
                            params![phrase_id],
                            |r| r.get(0),
                        )
                        .optional()?;
                    tx.execute(
                        "UPDATE phrases SET folder_id = ?1, updated_at = datetime('now') WHERE id = ?2",
                        params![first_folder, phrase_id],
                    )?;
                }
            }
            tx.commit()?;
        }

        self.get_phrase(phrase_id)?
            .ok_or(DbError::NotFound(phrase_id))
    }

    /// İfadeyi çöp kutusuna taşır (`deleted_at` alanı dolar, §7.1).
    pub fn soft_delete_phrase(&self, id: i64) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let affected = tx.execute(
            "UPDATE phrases SET deleted_at = datetime('now'), updated_at = datetime('now')
             WHERE id = ?1 AND deleted_at IS NULL",
            params![id],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(id));
        }
        tx.commit()?;
        Ok(())
    }

    /// Çöp kutusundaki ifadeyi geri yükler.
    pub fn restore_phrase(&self, id: i64) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let abbr: Option<String> = tx
            .query_row("SELECT abbr FROM phrases WHERE id = ?1", params![id], |r| {
                r.get(0)
            })
            .optional()?;
        let Some(abbr) = abbr else {
            return Err(DbError::NotFound(id));
        };
        Self::ensure_unique_abbr_tx(&tx, &abbr, AbbrOwner::Phrase(id))?;
        let affected = tx.execute(
            "UPDATE phrases SET deleted_at = NULL, updated_at = datetime('now')
             WHERE id = ?1",
            params![id],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(id));
        }
        tx.commit()?;
        Ok(())
    }

    /// İfade genişletildiğinde kullanım sayacını ve `usage_events` kaydını günceller.
    pub fn record_usage(&self, phrase_id: i64, process_name: Option<&str>) -> Result<(), DbError> {
        // Klasör kısaltması (R4.12, negatif kimlik) bir ifade değildir; sayılmaz
        if phrase_id <= 0 {
            return Ok(());
        }
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        tx.execute(
            "UPDATE phrases SET use_count = use_count + 1, last_used_at = datetime('now')
             WHERE id = ?1",
            params![phrase_id],
        )?;
        tx.execute(
            "INSERT INTO usage_events (phrase_id, process_name) VALUES (?1, ?2)",
            params![phrase_id, process_name],
        )?;
        tx.commit()?;
        Ok(())
    }

    /// İsimle klasör bulur veya oluşturur (CSV içe aktarma için).
    /// Klasörü adına ya da yoluna (`Liderler/Dışişleri`, R4.11) göre bulur; yoksa eksik
    /// parçaları iç içe oluşturur. İlk parça önce en üst düzeyde aranır.
    pub fn get_or_create_folder(&self, path: &str) -> Result<i64, DbError> {
        let segments: Vec<&str> = path
            .split('/')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .collect();
        if segments.is_empty() {
            return Err(DbError::InvalidInput("Klasör adı boş olamaz".to_string()));
        }
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let mut parent: Option<i64> = None;
        for (i, seg) in segments.iter().enumerate() {
            let existing: Option<i64> = if i == 0 {
                tx.query_row(
                    "SELECT id FROM folders WHERE name = ?1
                     ORDER BY (parent_id IS NOT NULL), id LIMIT 1",
                    params![seg],
                    |r| r.get(0),
                )
                .optional()?
            } else {
                tx.query_row(
                    "SELECT id FROM folders WHERE name = ?1 AND parent_id = ?2 LIMIT 1",
                    params![seg, parent],
                    |r| r.get(0),
                )
                .optional()?
            };
            let id = match existing {
                Some(id) => id,
                None => {
                    tx.execute(
                        "INSERT INTO folders (parent_id, name) VALUES (?1, ?2)",
                        params![parent, seg],
                    )?;
                    tx.last_insert_rowid()
                }
            };
            parent = Some(id);
        }
        tx.commit()?;
        parent.ok_or_else(|| DbError::InvalidInput("Klasör adı boş olamaz".to_string()))
    }

    pub fn list_folders(&self) -> Result<Vec<FolderRecord>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(&format!(
            "SELECT {FOLDER_COLS} FROM folders ORDER BY sort_order, name"
        ))?;
        let rows = stmt.query_map([], folder_from_row)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn get_phrase(&self, id: i64) -> Result<Option<PhraseRecord>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let rec = conn
            .query_row(
                "SELECT id, folder_id, abbr, content, content_html, description, case_mode,
                        shortcut, enabled, use_count, last_used_at, created_at, updated_at, deleted_at
                 FROM phrases WHERE id = ?1",
                params![id],
                |r| {
                    Ok(PhraseRecord {
                        id: r.get(0)?,
                        folder_id: r.get(1)?,
                        folder_ids: Vec::new(),
                        abbr: r.get(2)?,
                        content: r.get(3)?,
                        content_html: r.get(4)?,
                        description: r.get(5)?,
                        case_mode: CaseMode::parse(&r.get::<_, String>(6)?),
                        shortcut: r.get(7)?,
                        enabled: r.get::<_, i64>(8)? != 0,
                        use_count: r.get(9)?,
                        last_used_at: r.get(10)?,
                        created_at: r.get(11)?,
                        updated_at: r.get(12)?,
                        deleted_at: r.get(13)?,
                        tags: Vec::new(),
                    })
                },
            )
            .optional()?;

        if let Some(mut phrase) = rec {
            phrase.folder_ids = Self::load_phrase_folders(&conn, phrase.id, phrase.folder_id)?;
            phrase.tags = Self::load_tags(&conn, phrase.id)?;
            Ok(Some(phrase))
        } else {
            Ok(None)
        }
    }

    pub fn list_phrases(&self, include_deleted: bool) -> Result<Vec<PhraseRecord>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let sql = if include_deleted {
            "SELECT id, folder_id, abbr, content, content_html, description, case_mode,
                    shortcut, enabled, use_count, last_used_at, created_at, updated_at, deleted_at
             FROM phrases ORDER BY updated_at DESC, id DESC"
        } else {
            "SELECT id, folder_id, abbr, content, content_html, description, case_mode,
                    shortcut, enabled, use_count, last_used_at, created_at, updated_at, deleted_at
             FROM phrases WHERE deleted_at IS NULL ORDER BY updated_at DESC, id DESC"
        };

        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([], |r| {
            Ok(PhraseRecord {
                id: r.get(0)?,
                folder_id: r.get(1)?,
                folder_ids: Vec::new(),
                abbr: r.get(2)?,
                content: r.get(3)?,
                content_html: r.get(4)?,
                description: r.get(5)?,
                case_mode: CaseMode::parse(&r.get::<_, String>(6)?),
                shortcut: r.get(7)?,
                enabled: r.get::<_, i64>(8)? != 0,
                use_count: r.get(9)?,
                last_used_at: r.get(10)?,
                created_at: r.get(11)?,
                updated_at: r.get(12)?,
                deleted_at: r.get(13)?,
                tags: Vec::new(),
            })
        })?;

        let mut out = Vec::new();
        for row in rows {
            let mut phrase = row?;
            phrase.folder_ids = Self::load_phrase_folders(&conn, phrase.id, phrase.folder_id)?;
            phrase.tags = Self::load_tags(&conn, phrase.id)?;
            out.push(phrase);
        }
        Ok(out)
    }

    /// Eşleme motorunu beslemek için etkin (silinmemiş) ifadeleri ve program kurallarını döndürür.
    pub fn load_matcher_entries(&self) -> Result<Vec<PhraseEntry>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, abbr, content, content_html, case_mode, enabled
             FROM phrases
             WHERE deleted_at IS NULL AND enabled = 1",
        )?;

        let rows = stmt.query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, Option<String>>(3)?,
                CaseMode::parse(&r.get::<_, String>(4)?),
                r.get::<_, i64>(5)? != 0,
            ))
        })?;

        let mut entries = Vec::new();
        for row in rows {
            let (id, abbr, content, content_html, case_mode, enabled) = row?;
            let app_rules = Self::load_app_rules(&conn, id)?;
            entries.push(PhraseEntry {
                id,
                abbr,
                content,
                content_html,
                case_mode,
                app_rules,
                enabled,
            });
        }
        entries.extend(Self::folder_matcher_entries(&conn)?);
        Ok(entries)
    }

    /// Klasör kısaltmaları için eşleyici girişleri (R4.12). Kimlik `-klasör_id`'dir; kullanım
    /// sayacına yazılmaz. İçerik: klasördeki (ayara göre alt klasörler dahil) etkin ifadelerin
    /// içerikleri, eklenme sırasıyla, ayardaki ayraçla. Program kuralı yoktur, harf korunur.
    fn folder_matcher_entries(conn: &Connection) -> Result<Vec<PhraseEntry>, DbError> {
        let setting = |key: &str| -> Result<Option<String>, DbError> {
            Ok(conn
                .query_row(
                    "SELECT value FROM settings WHERE key = ?1",
                    params![key],
                    |r| r.get::<_, String>(0),
                )
                .optional()?)
        };
        let sep = FolderAbbrSeparator::parse(setting(FOLDER_ABBR_SEPARATOR_KEY)?.as_deref());
        let include_sub = setting(FOLDER_ABBR_SUBFOLDERS_KEY)?.as_deref() != Some("false");

        let folders: Vec<FolderRecord> = {
            let mut stmt = conn.prepare(&format!("SELECT {FOLDER_COLS} FROM folders"))?;
            let rows = stmt.query_map([], folder_from_row)?;
            rows.collect::<Result<_, _>>()?
        };
        if !folders.iter().any(|f| f.abbr.is_some()) {
            return Ok(Vec::new());
        }
        // (ifade, klasör) bağları: çoklu klasör + eski tekil alan
        let memberships: Vec<(i64, i64)> = {
            let mut stmt = conn.prepare(
                "SELECT pf.phrase_id, pf.folder_id FROM phrase_folders pf
                 UNION
                 SELECT id, folder_id FROM phrases WHERE folder_id IS NOT NULL",
            )?;
            let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))?;
            rows.collect::<Result<_, _>>()?
        };
        let phrases: Vec<(i64, String, Option<String>)> = {
            let mut stmt = conn.prepare(
                "SELECT id, content, content_html FROM phrases
                 WHERE deleted_at IS NULL AND enabled = 1
                 ORDER BY created_at, id",
            )?;
            let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?;
            rows.collect::<Result<_, _>>()?
        };

        let mut out = Vec::new();
        for folder in folders.iter().filter(|f| f.abbr.is_some()) {
            let mut scope = std::collections::HashSet::from([folder.id]);
            if include_sub {
                let mut grew = true;
                while grew {
                    grew = false;
                    for f in &folders {
                        if let Some(p) = f.parent_id {
                            if scope.contains(&p) && scope.insert(f.id) {
                                grew = true;
                            }
                        }
                    }
                }
            }
            let members: Vec<&(i64, String, Option<String>)> = phrases
                .iter()
                .filter(|(id, _, _)| {
                    memberships
                        .iter()
                        .any(|(p, f)| p == id && scope.contains(f))
                })
                .collect();
            if members.is_empty() {
                continue;
            }
            let content = members
                .iter()
                .map(|(_, c, _)| c.as_str())
                .collect::<Vec<_>>()
                .join(sep.text());
            let content_html = if members.iter().any(|(_, _, h)| h.is_some()) {
                Some(
                    members
                        .iter()
                        .map(|(_, c, h)| match h {
                            Some(h) => h.clone(),
                            None => plain_to_html(c),
                        })
                        .collect::<Vec<_>>()
                        .join(sep.html()),
                )
            } else {
                None
            };
            out.push(PhraseEntry {
                id: -folder.id,
                abbr: folder.abbr.clone().unwrap_or_default(),
                content,
                content_html,
                case_mode: CaseMode::KeepOriginal,
                app_rules: Vec::new(),
                enabled: true,
            });
        }
        Ok(out)
    }

    pub fn get_phrase_app_rules(&self, phrase_id: i64) -> Result<Vec<AppRule>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        Self::load_app_rules(&conn, phrase_id)
    }

    pub fn set_phrase_app_rules(&self, phrase_id: i64, rules: &[AppRule]) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM app_rules WHERE phrase_id = ?1",
            params![phrase_id],
        )?;
        for rule in rules {
            let kind_str = match rule.kind {
                AppRuleKind::Only => "only",
                AppRuleKind::Exclude => "exclude",
            };
            let proc_name = rule.process_name.trim();
            if proc_name.is_empty() {
                continue;
            }
            tx.execute(
                "INSERT INTO app_rules (phrase_id, kind, process_name, title_contains)
                 VALUES (?1, ?2, ?3, ?4)",
                params![phrase_id, kind_str, proc_name, rule.title_contains],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn get_setting(&self, key: &str) -> Result<Option<String>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let val = conn
            .query_row(
                "SELECT value FROM settings WHERE key = ?1",
                params![key],
                |r| r.get(0),
            )
            .optional()?;
        Ok(val)
    }

    /// Ayarı siler; silinecek kayıt varsa `true` döner.
    pub fn delete_setting(&self, key: &str) -> Result<bool, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let n = conn.execute("DELETE FROM settings WHERE key = ?1", params![key])?;
        Ok(n > 0)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn create_folder(
        &self,
        name: &str,
        parent_id: Option<i64>,
        color: Option<&str>,
    ) -> Result<FolderRecord, DbError> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(DbError::InvalidInput("Klasör adı boş olamaz".to_string()));
        }
        if let Some(c) = color.filter(|c| !is_valid_folder_color(c)) {
            return Err(DbError::InvalidInput(format!("Geçersiz klasör rengi: {c}")));
        }
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let next_order: i64 = tx.query_row(
            "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM folders",
            [],
            |r| r.get(0),
        )?;
        tx.execute(
            "INSERT INTO folders (parent_id, name, color, sort_order) VALUES (?1, ?2, ?3, ?4)",
            params![parent_id, trimmed, color, next_order],
        )?;
        let id = tx.last_insert_rowid();
        let record = tx.query_row(
            &format!("SELECT {FOLDER_COLS} FROM folders WHERE id = ?1"),
            params![id],
            folder_from_row,
        )?;
        tx.commit()?;
        Ok(record)
    }

    /// Klasörü alt klasörleriyle birlikte siler (R4.12, Saul kararı). Yalnız silinen ağaçtaki
    /// klasörlerde olan ifadeler çöpe gider; ağacın dışında başka bir klasörde de olan ifadenin
    /// yalnız bağı kopar. Silinen ağaç çöp kutusuna (`folder_trash`) yazılır; `restore_folder_from_trash` geri getirir.
    pub fn delete_folder(&self, id: i64) -> Result<FolderDeleteSnapshot, DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let all: Vec<FolderRecord> = {
            let mut stmt = tx.prepare(&format!("SELECT {FOLDER_COLS} FROM folders"))?;
            let rows = stmt.query_map([], folder_from_row)?;
            rows.collect::<Result<_, _>>()?
        };
        if !all.iter().any(|f| f.id == id) {
            return Err(DbError::NotFound(id));
        }
        // Üstten alta sıralı alt ağaç (geri yüklemede üst klasör önce eklenir)
        let mut folders: Vec<FolderRecord> = Vec::new();
        let mut queue = std::collections::VecDeque::from([id]);
        let mut seen = std::collections::HashSet::new();
        while let Some(cur) = queue.pop_front() {
            if !seen.insert(cur) {
                continue;
            }
            if let Some(f) = all.iter().find(|f| f.id == cur) {
                folders.push(f.clone());
            }
            for child in all.iter().filter(|f| f.parent_id == Some(cur)) {
                queue.push_back(child.id);
            }
        }
        let subtree: std::collections::HashSet<i64> = folders.iter().map(|f| f.id).collect();

        let all_links: Vec<(i64, i64)> = {
            let mut stmt = tx.prepare("SELECT phrase_id, folder_id FROM phrase_folders")?;
            let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))?;
            rows.collect::<Result<_, _>>()?
        };
        let all_primary: Vec<(i64, i64)> = {
            let mut stmt =
                tx.prepare("SELECT id, folder_id FROM phrases WHERE folder_id IS NOT NULL")?;
            let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))?;
            rows.collect::<Result<_, _>>()?
        };
        let links: Vec<(i64, i64)> = all_links
            .iter()
            .copied()
            .filter(|(_, f)| subtree.contains(f))
            .collect();
        let primary: Vec<(i64, i64)> = all_primary
            .iter()
            .copied()
            .filter(|(_, f)| subtree.contains(f))
            .collect();

        // Ağaçtaki ifadelerden, ağaç dışında bağı olmayanlar çöpe gider
        let mut touched: Vec<i64> = links
            .iter()
            .chain(primary.iter())
            .map(|&(p, _)| p)
            .collect();
        touched.sort_unstable();
        touched.dedup();
        let mut trashed = Vec::new();
        for p in touched {
            let outside = all_links
                .iter()
                .chain(all_primary.iter())
                .any(|&(lp, lf)| lp == p && !subtree.contains(&lf));
            let already_deleted: bool = tx.query_row(
                "SELECT deleted_at IS NOT NULL FROM phrases WHERE id = ?1",
                params![p],
                |r| r.get(0),
            )?;
            if !outside && !already_deleted {
                trashed.push(p);
            }
        }

        for &f in &subtree {
            tx.execute(
                "DELETE FROM phrase_folders WHERE folder_id = ?1",
                params![f],
            )?;
        }
        for &(p, _) in &primary {
            tx.execute(
                "UPDATE phrases SET folder_id = (
                    SELECT pf.folder_id FROM phrase_folders pf WHERE pf.phrase_id = phrases.id
                    ORDER BY pf.folder_id LIMIT 1
                 ), updated_at = datetime('now')
                 WHERE id = ?1",
                params![p],
            )?;
        }
        for &p in &trashed {
            tx.execute(
                "UPDATE phrases SET deleted_at = datetime('now'), updated_at = datetime('now')
                 WHERE id = ?1",
                params![p],
            )?;
        }
        for f in folders.iter().rev() {
            tx.execute("DELETE FROM folders WHERE id = ?1", params![f.id])?;
        }
        let mut snap = FolderDeleteSnapshot {
            folders,
            links,
            primary,
            trashed,
            trash_id: 0,
        };
        // Silinen klasör çöp kutusuna girer; oradan ifadeleriyle geri getirilir (Saul kararı)
        let json = serde_json::to_string(&snap)
            .map_err(|e| DbError::InvalidInput(format!("Klasör kaydı yazılamadı: {e}")))?;
        tx.execute(
            "INSERT INTO folder_trash (name, snapshot) VALUES (?1, ?2)",
            params![snap.folders[0].name, json],
        )?;
        snap.trash_id = tx.last_insert_rowid();
        tx.commit()?;
        Ok(snap)
    }

    /// Çöp kutusundaki klasörü geri getirir (R4.12; Geri al / Ctrl+Z da bunu kullanır): klasörler
    /// aynı kimliklerle, bağlar ve o silmeyle çöpe giden ifadeler. Arada kalıcı silinen ifadeler
    /// atlanır. Kimlik ya da kısaltma artık kullanılıyorsa hiçbir şey değişmez, hata döner.
    pub fn restore_folder_from_trash(&self, trash_id: i64) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let json: Option<String> = tx
            .query_row(
                "SELECT snapshot FROM folder_trash WHERE id = ?1",
                params![trash_id],
                |r| r.get(0),
            )
            .optional()?;
        let Some(json) = json else {
            return Err(DbError::InvalidInput(
                "Klasör çöp kutusunda yok (geri getirilmiş ya da silinmiş)".to_string(),
            ));
        };
        let snap: FolderDeleteSnapshot = serde_json::from_str(&json)
            .map_err(|e| DbError::InvalidInput(format!("Klasör kaydı okunamadı: {e}")))?;
        Self::restore_snapshot_tx(&tx, &snap)?;
        tx.execute("DELETE FROM folder_trash WHERE id = ?1", params![trash_id])?;
        tx.commit()?;
        Ok(())
    }

    fn restore_snapshot_tx(
        tx: &rusqlite::Transaction<'_>,
        snap: &FolderDeleteSnapshot,
    ) -> Result<(), DbError> {
        let restored: std::collections::HashSet<i64> = snap.folders.iter().map(|f| f.id).collect();
        for f in &snap.folders {
            let taken: Option<i64> = tx
                .query_row("SELECT id FROM folders WHERE id = ?1", params![f.id], |r| {
                    r.get(0)
                })
                .optional()?;
            if taken.is_some() {
                return Err(DbError::InvalidInput(
                    "Klasör zaten geri getirilmiş".to_string(),
                ));
            }
            if let Some(abbr) = f.abbr.as_deref() {
                Self::ensure_unique_abbr_tx(tx, abbr, AbbrOwner::New)?;
            }
            // Üst klasör geri getirilenlerden değilse ve artık yoksa en üste eklenir
            let parent = match f.parent_id {
                Some(p) if restored.contains(&p) => Some(p),
                Some(p) => tx
                    .query_row("SELECT id FROM folders WHERE id = ?1", params![p], |r| {
                        r.get::<_, i64>(0)
                    })
                    .optional()?,
                None => None,
            };
            tx.execute(
                "INSERT INTO folders (id, parent_id, name, color, sort_order, abbr)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![f.id, parent, f.name, f.color, f.sort_order, f.abbr],
            )?;
        }
        for &(p, f) in &snap.links {
            tx.execute(
                "INSERT OR IGNORE INTO phrase_folders (phrase_id, folder_id)
                 SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM phrases WHERE id = ?1)",
                params![p, f],
            )?;
        }
        for &(p, f) in &snap.primary {
            tx.execute(
                "UPDATE phrases SET folder_id = ?2, updated_at = datetime('now') WHERE id = ?1",
                params![p, f],
            )?;
        }
        for &p in &snap.trashed {
            tx.execute(
                "UPDATE phrases SET deleted_at = NULL, updated_at = datetime('now')
                 WHERE id = ?1 AND deleted_at IS NOT NULL",
                params![p],
            )?;
        }
        Ok(())
    }

    /// Çöp kutusundaki silinmiş klasörler, en yeni önce (R4.12).
    pub fn list_folder_trash(&self) -> Result<Vec<FolderTrashItem>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, name, deleted_at, snapshot FROM folder_trash ORDER BY deleted_at DESC, id DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
            ))
        })?;
        let mut out = Vec::new();
        for row in rows {
            let (id, name, deleted_at, json) = row?;
            let snap: FolderDeleteSnapshot = serde_json::from_str(&json)
                .map_err(|e| DbError::InvalidInput(format!("Klasör kaydı okunamadı: {e}")))?;
            out.push(FolderTrashItem {
                id,
                name,
                deleted_at,
                folder_count: snap.folders.len(),
                phrase_count: snap.trashed.len(),
            });
        }
        Ok(out)
    }

    /// Klasörü çöp kutusundan kalıcı siler (R4.12). O silmeyle çöpe giden ifadeler çöpte
    /// kalır; tek tek geri yüklenebilir ya da silinebilir.
    pub fn delete_folder_trash_entry(&self, trash_id: i64) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let affected = tx.execute("DELETE FROM folder_trash WHERE id = ?1", params![trash_id])?;
        if affected == 0 {
            return Err(DbError::NotFound(trash_id));
        }
        tx.commit()?;
        Ok(())
    }

    /// Klasör kısaltmasını ayarlar ya da (`None`/boş) kaldırır (R4.12). İfade ve klasör
    /// kısaltmaları tek ad alanıdır.
    pub fn set_folder_abbr(&self, id: i64, abbr: Option<&str>) -> Result<FolderRecord, DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let value = abbr.map(str::trim).filter(|a| !a.is_empty());
        if let Some(a) = value {
            if a.chars().any(char::is_whitespace) {
                return Err(DbError::InvalidInput(
                    "Kısaltmada boşluk olamaz".to_string(),
                ));
            }
            Self::ensure_unique_abbr_tx(&tx, a, AbbrOwner::Folder(id))?;
        }
        let affected = tx.execute(
            "UPDATE folders SET abbr = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![value, id],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(id));
        }
        let rec = tx.query_row(
            &format!("SELECT {FOLDER_COLS} FROM folders WHERE id = ?1"),
            params![id],
            folder_from_row,
        )?;
        tx.commit()?;
        Ok(rec)
    }

    /// Klasörü başka bir klasörün altına (ya da `None` ile en üste) taşır (R4.11).
    /// Klasör kendi altına ya da alt klasörlerinden birinin altına taşınamaz.
    pub fn move_folder(&self, id: i64, new_parent: Option<i64>) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let exists: Option<i64> = tx
            .query_row("SELECT id FROM folders WHERE id = ?1", params![id], |r| {
                r.get(0)
            })
            .optional()?;
        if exists.is_none() {
            return Err(DbError::NotFound(id));
        }
        // Hedefin atalarında taşınan klasör varsa döngü olur
        let mut cursor = new_parent;
        let mut steps = 0;
        while let Some(current) = cursor {
            if current == id {
                return Err(DbError::InvalidInput(
                    "Klasör kendi alt klasörüne taşınamaz".to_string(),
                ));
            }
            steps += 1;
            if steps > 1_000 {
                return Err(DbError::InvalidInput("Klasör ağacı bozuk".to_string()));
            }
            let parent: Option<Option<i64>> = tx
                .query_row(
                    "SELECT parent_id FROM folders WHERE id = ?1",
                    params![current],
                    |r| r.get(0),
                )
                .optional()?;
            let Some(parent) = parent else {
                return Err(DbError::NotFound(current));
            };
            cursor = parent;
        }
        tx.execute(
            "UPDATE folders SET parent_id = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![new_parent, id],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn update_folder(
        &self,
        id: i64,
        name: Option<&str>,
        color: Option<Option<&str>>,
    ) -> Result<FolderRecord, DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let existing: Option<(String, Option<String>)> = tx
            .query_row(
                "SELECT name, color FROM folders WHERE id = ?1",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        let Some((cur_name, cur_color)) = existing else {
            return Err(DbError::NotFound(id));
        };
        let next_name = match name {
            Some(n) => {
                let t = n.trim();
                if t.is_empty() {
                    return Err(DbError::InvalidInput("Klasör adı boş olamaz".to_string()));
                }
                t.to_string()
            }
            None => cur_name,
        };
        let next_color: Option<String> = match color {
            Some(Some(c)) if !c.trim().is_empty() => {
                let c = c.trim();
                if !is_valid_folder_color(c) {
                    return Err(DbError::InvalidInput(format!("Geçersiz klasör rengi: {c}")));
                }
                Some(c.to_string())
            }
            Some(_) => None,
            None => cur_color,
        };
        tx.execute(
            "UPDATE folders SET name = ?1, color = ?2, updated_at = datetime('now') WHERE id = ?3",
            params![next_name, next_color, id],
        )?;
        let updated = tx.query_row(
            &format!("SELECT {FOLDER_COLS} FROM folders WHERE id = ?1"),
            params![id],
            folder_from_row,
        )?;
        tx.commit()?;
        Ok(updated)
    }

    pub fn list_phrases_by_ids(&self, ids: &[i64]) -> Result<Vec<PhraseRecord>, DbError> {
        let mut out = Vec::new();
        for &id in ids {
            if let Some(rec) = self.get_phrase(id)? {
                if rec.deleted_at.is_none() {
                    out.push(rec);
                }
            }
        }
        Ok(out)
    }

    pub fn list_phrase_versions(
        &self,
        phrase_id: i64,
    ) -> Result<Vec<PhraseVersionRecord>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, phrase_id, abbr, content, content_html, description, created_at
             FROM phrase_versions
             WHERE phrase_id = ?1
             ORDER BY id DESC
             LIMIT 50",
        )?;
        let rows = stmt.query_map(params![phrase_id], |r| {
            Ok(PhraseVersionRecord {
                id: r.get(0)?,
                phrase_id: r.get(1)?,
                abbr: r.get(2)?,
                content: r.get(3)?,
                content_html: r.get(4)?,
                description: r.get(5)?,
                created_at: r.get(6)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn restore_phrase_version(
        &self,
        phrase_id: i64,
        version_id: i64,
    ) -> Result<PhraseRecord, DbError> {
        {
            let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
            let tx = conn.transaction()?;
            let target = tx
                .query_row(
                    "SELECT abbr, content, content_html, description
                     FROM phrase_versions
                     WHERE id = ?1 AND phrase_id = ?2",
                    params![version_id, phrase_id],
                    |r| {
                        Ok((
                            r.get::<_, String>(0)?,
                            r.get::<_, String>(1)?,
                            r.get::<_, Option<String>>(2)?,
                            r.get::<_, String>(3)?,
                        ))
                    },
                )
                .optional()?
                .ok_or(DbError::NotFound(version_id))?;

            let current = tx
                .query_row(
                    "SELECT abbr, content, content_html, description FROM phrases WHERE id = ?1",
                    params![phrase_id],
                    |r| {
                        Ok((
                            r.get::<_, String>(0)?,
                            r.get::<_, String>(1)?,
                            r.get::<_, Option<String>>(2)?,
                            r.get::<_, String>(3)?,
                        ))
                    },
                )
                .optional()?
                .ok_or(DbError::NotFound(phrase_id))?;

            tx.execute(
                "INSERT INTO phrase_versions (phrase_id, abbr, content, content_html, description)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![phrase_id, current.0, current.1, current.2, current.3],
            )?;

            tx.execute(
                "UPDATE phrases
                 SET abbr = ?1, content = ?2, content_html = ?3, description = ?4,
                     updated_at = datetime('now')
                 WHERE id = ?5",
                params![target.0, target.1, target.2, target.3, phrase_id],
            )?;
            tx.commit()?;
        }
        self.get_phrase(phrase_id)?
            .ok_or(DbError::NotFound(phrase_id))
    }

    pub fn hard_delete_phrase(&self, id: i64) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let affected = tx.execute("DELETE FROM phrases WHERE id = ?1", params![id])?;
        if affected == 0 {
            return Err(DbError::NotFound(id));
        }
        tx.commit()?;
        Ok(())
    }

    pub fn empty_trash(&self) -> Result<usize, DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let affected = tx.execute("DELETE FROM phrases WHERE deleted_at IS NOT NULL", [])?;
        tx.execute("DELETE FROM folder_trash", [])?;
        tx.commit()?;
        Ok(affected)
    }

    pub fn purge_expired_trash(&self, retention_days: i64) -> Result<usize, DbError> {
        let days = retention_days.max(1);
        let modifier = format!("-{} days", days);
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let affected = tx.execute(
            "DELETE FROM phrases
             WHERE deleted_at IS NOT NULL
               AND deleted_at <= datetime('now', ?1)",
            params![modifier],
        )?;
        tx.execute(
            "DELETE FROM folder_trash WHERE deleted_at <= datetime('now', ?1)",
            params![modifier],
        )?;
        tx.commit()?;
        Ok(affected)
    }

    pub fn push_clipboard_history(
        &self,
        content: &str,
        content_html: Option<&str>,
        source_process: Option<&str>,
        max_items: usize,
    ) -> Result<bool, DbError> {
        if content.trim().is_empty() {
            return Ok(false);
        }
        let limit = max_items.max(1) as i64;
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let last_content: Option<String> = tx
            .query_row(
                "SELECT content FROM clipboard_history ORDER BY id DESC LIMIT 1",
                [],
                |r| r.get(0),
            )
            .optional()?;
        if last_content.as_deref() == Some(content) {
            return Ok(false);
        }
        tx.execute(
            "INSERT INTO clipboard_history (content, content_html, source_process)
             VALUES (?1, ?2, ?3)",
            params![content, content_html, source_process],
        )?;
        tx.execute(
            "DELETE FROM clipboard_history
             WHERE id NOT IN (
                 SELECT id FROM clipboard_history ORDER BY id DESC LIMIT ?1
             )",
            params![limit],
        )?;
        tx.commit()?;
        Ok(true)
    }

    pub fn list_clipboard_history(
        &self,
        limit: usize,
    ) -> Result<Vec<ClipboardHistoryRecord>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let lim = limit.clamp(1, 500) as i64;
        let mut stmt = conn.prepare(
            "SELECT id, content, content_html, copied_at, source_process
             FROM clipboard_history
             ORDER BY id DESC
             LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![lim], |r| {
            Ok(ClipboardHistoryRecord {
                id: r.get(0)?,
                content: r.get(1)?,
                content_html: r.get(2)?,
                copied_at: r.get(3)?,
                source_process: r.get(4)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn clear_clipboard_history(&self) -> Result<usize, DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let affected = tx.execute("DELETE FROM clipboard_history", [])?;
        tx.commit()?;
        Ok(affected)
    }

    pub fn trim_clipboard_history(&self, limit: usize) -> Result<(), DbError> {
        let lim = limit.clamp(1, 500) as i64;
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM clipboard_history
             WHERE id NOT IN (SELECT id FROM clipboard_history ORDER BY id DESC LIMIT ?1)",
            params![lim],
        )?;
        tx.commit()?;
        Ok(())
    }

    /// İstatistik sütunları (R3.0g Leaf Tabs): son 14 gün, 12 hafta (Pazartesi başlar) ya da
    /// 12 ay için genişletme sayıları, yerel saate göre, boş dönemler 0. Yalnız sayı döner.
    pub fn get_usage_series(&self, range: UsageRange) -> Result<Vec<UsageBucket>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT date(used_at, 'localtime') AS d, COUNT(*) FROM usage_events
             WHERE used_at >= datetime('now', '-400 days')
             GROUP BY d",
        )?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?;
        let mut daily = Vec::new();
        for row in rows {
            let (d, n) = row?;
            if let Ok(date) = NaiveDate::parse_from_str(&d, "%Y-%m-%d") {
                daily.push((date, n));
            }
        }
        Ok(bucketize_usage(
            range,
            chrono::Local::now().date_naive(),
            &daily,
        ))
    }

    pub fn get_usage_stats(&self) -> Result<UsageStats, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let today_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM usage_events WHERE date(used_at) = date('now')",
            [],
            |r| r.get(0),
        )?;
        let week_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM usage_events WHERE used_at >= datetime('now', '-7 days')",
            [],
            |r| r.get(0),
        )?;
        let total_count: i64 =
            conn.query_row("SELECT COUNT(*) FROM usage_events", [], |r| r.get(0))?;
        let saved_chars: i64 = conn.query_row(
            "SELECT COALESCE(SUM(MAX(0, LENGTH(p.content) - LENGTH(p.abbr))), 0)
             FROM usage_events u
             INNER JOIN phrases p ON p.id = u.phrase_id",
            [],
            |r| r.get(0),
        )?;
        let active_phrases: i64 = conn.query_row(
            "SELECT COUNT(*) FROM phrases WHERE deleted_at IS NULL AND enabled = 1",
            [],
            |r| r.get(0),
        )?;
        let mut stmt = conn.prepare(
            "SELECT id, abbr, use_count, last_used_at
             FROM phrases
             WHERE deleted_at IS NULL AND use_count > 0
             ORDER BY use_count DESC, last_used_at DESC
             LIMIT 20",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(TopPhraseStat {
                id: r.get(0)?,
                abbr: r.get(1)?,
                use_count: r.get(2)?,
                last_used_at: r.get(3)?,
            })
        })?;
        let mut top_phrases = Vec::new();
        for row in rows {
            top_phrases.push(row?);
        }
        let saved_minutes = (saved_chars as f64) / 200.0;
        Ok(UsageStats {
            today_count,
            week_count,
            total_count,
            saved_chars,
            saved_minutes,
            active_phrases,
            top_phrases,
        })
    }

    fn load_tags(conn: &Connection, phrase_id: i64) -> Result<Vec<String>, DbError> {
        let mut stmt = conn.prepare(
            "SELECT t.name FROM tags t
             INNER JOIN phrase_tags pt ON pt.tag_id = t.id
             WHERE pt.phrase_id = ?1
             ORDER BY t.name",
        )?;
        let rows = stmt.query_map(params![phrase_id], |r| r.get(0))?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    fn load_app_rules(conn: &Connection, phrase_id: i64) -> Result<Vec<AppRule>, DbError> {
        let mut stmt = conn.prepare(
            "SELECT kind, process_name, title_contains FROM app_rules WHERE phrase_id = ?1",
        )?;
        let rows = stmt.query_map(params![phrase_id], |r| {
            let kind_str: String = r.get(0)?;
            let kind = if kind_str == "exclude" {
                AppRuleKind::Exclude
            } else {
                AppRuleKind::Only
            };
            Ok(AppRule {
                kind,
                process_name: r.get(1)?,
                title_contains: r.get(2)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    fn sync_tags_tx(
        tx: &rusqlite::Transaction<'_>,
        phrase_id: i64,
        tags: &[String],
    ) -> Result<(), DbError> {
        tx.execute(
            "DELETE FROM phrase_tags WHERE phrase_id = ?1",
            params![phrase_id],
        )?;
        for raw in tags {
            let tag = raw.trim();
            if tag.is_empty() {
                continue;
            }
            tx.execute(
                "INSERT OR IGNORE INTO tags (name) VALUES (?1)",
                params![tag],
            )?;
            let tag_id: i64 =
                tx.query_row("SELECT id FROM tags WHERE name = ?1", params![tag], |r| {
                    r.get(0)
                })?;
            tx.execute(
                "INSERT OR IGNORE INTO phrase_tags (phrase_id, tag_id) VALUES (?1, ?2)",
                params![phrase_id, tag_id],
            )?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn migrations_are_idempotent_and_crud_works() {
        let dir = TempDir::new().unwrap();
        let db_path = dir.path().join("meetin.db");

        // İlk açılış -> v1 şeması
        let storage = Storage::open(&db_path).unwrap();
        // İkinci açılış -> değişiklik olmadan geçer
        drop(storage);
        let storage = Storage::open(&db_path).unwrap();

        let created = storage
            .create_phrase(&NewPhrase {
                abbr: "MİPY".to_string(),
                content: "Metin ile Pratik Yazım".to_string(),
                content_html: None,
                description: "Örnek kısaltma".to_string(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec!["genel".to_string(), "ofis".to_string()],
            })
            .unwrap();

        assert_eq!(created.abbr, "MİPY");
        assert_eq!(created.tags, vec!["genel", "ofis"]);

        // Güncelleme
        let updated = storage
            .update_phrase(&UpdatePhrase {
                id: created.id,
                abbr: "MİPY".to_string(),
                content: "Metin ile Pratik Yazım v2".to_string(),
                content_html: None,
                description: "Güncellendi".to_string(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::KeepOriginal,
                shortcut: None,
                enabled: true,
                tags: vec!["genel".to_string()],
            })
            .unwrap();
        assert_eq!(updated.content, "Metin ile Pratik Yazım v2");
        assert_eq!(updated.case_mode, CaseMode::KeepOriginal);
        assert_eq!(updated.tags, vec!["genel"]);

        // Soft delete -> listeden düşer, include_deleted ile görünür
        storage.soft_delete_phrase(created.id).unwrap();
        assert_eq!(storage.list_phrases(false).unwrap().len(), 0);
        assert_eq!(storage.list_phrases(true).unwrap().len(), 1);

        // Restore
        storage.restore_phrase(created.id).unwrap();
        assert_eq!(storage.list_phrases(false).unwrap().len(), 1);
    }

    #[test]
    fn veri_her_zaman_kullanici_klasorunde() {
        let dir = TempDir::new().unwrap();
        let appdata = TempDir::new().unwrap();
        let expected = appdata.path().join("Meetin");

        assert_eq!(resolve_data_dir(dir.path(), Some(appdata.path())), expected);
        assert!(!has_portable_flag(dir.path()));

        // Portable bayrağı (yeni ve eski adıyla) veri yerini değiştirmez
        for flag in PORTABLE_FLAGS {
            std::fs::write(dir.path().join(flag), "").unwrap();
            assert!(has_portable_flag(dir.path()));
            assert_eq!(resolve_data_dir(dir.path(), Some(appdata.path())), expected);
            std::fs::remove_file(dir.path().join(flag)).unwrap();
        }

        // %APPDATA% yoksa EXE yanındaki data
        assert_eq!(resolve_data_dir(dir.path(), None), dir.path().join("data"));
    }

    #[test]
    fn portable_yedekleri_exe_yaninda() {
        let exe = TempDir::new().unwrap();
        let appdata = TempDir::new().unwrap();
        let db_path = appdata.path().join("Meetin").join("meetin.db");
        let backups = portable_backups_dir(exe.path());
        let storage = Storage::open(&db_path)
            .unwrap()
            .with_backups_dir(Some(backups.clone()));
        assert_eq!(storage.backups_dir(), backups);
        storage.create_backup_now().unwrap();
        assert_eq!(storage.list_backups().unwrap().len(), 1);
        assert!(!appdata.path().join("Meetin").join("backups").exists());
    }

    #[test]
    fn yeni_bilgisayarda_portable_yedekten_geri_yukleme() {
        let exe = TempDir::new().unwrap();
        let pc1 = TempDir::new().unwrap();
        let pc2 = TempDir::new().unwrap();
        let backups = portable_backups_dir(exe.path());

        // Yedek yoksa aday yok
        assert!(portable_restore_candidate(pc2.path(), &backups).is_none());

        // 1. bilgisayarda ifade eklenir, yedek portable klasöre yazılır
        let old = Storage::open(&pc1.path().join("meetin.db"))
            .unwrap()
            .with_backups_dir(Some(backups.clone()));
        old.create_phrase(&NewPhrase {
            abbr: "tsk".to_string(),
            content: "Teşekkürler".to_string(),
            content_html: None,
            description: String::new(),
            folder_id: None,
            folder_ids: vec![],
            case_mode: CaseMode::MatchTyped,
            shortcut: None,
            tags: vec![],
        })
        .unwrap();
        old.create_backup_now().unwrap();
        drop(old);

        // 2. bilgisayar: veri yok, yedek var -> geri yüklenir
        let cand = portable_restore_candidate(pc2.path(), &backups).unwrap();
        copy_database(Path::new(&cand.path), &pc2.path().join("meetin.db")).unwrap();
        let copied = Storage::open(&pc2.path().join("meetin.db")).unwrap();
        assert_eq!(copied.list_phrases(false).unwrap().len(), 1);

        // Veri oluştuktan sonra bir daha sorulmaz
        assert!(portable_restore_candidate(pc2.path(), &backups).is_none());
    }

    #[test]
    fn yazilamayan_klasor_hata_verir() {
        let dir = TempDir::new().unwrap();
        assert!(ensure_writable_dir(&dir.path().join("data")).is_ok());
        // Dosya olan bir yolun altına klasör açılamaz
        let file = dir.path().join("dosya");
        std::fs::write(&file, "").unwrap();
        assert!(ensure_writable_dir(&file.join("data")).is_err());
    }

    #[test]
    fn duplicate_abbr_is_rejected() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();

        storage
            .create_phrase(&NewPhrase {
                abbr: "selam".to_string(),
                content: "Merhaba dünya".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();

        let dup = storage.create_phrase(&NewPhrase {
            abbr: "SELAM".to_string(),
            content: "Farklı içerik".to_string(),
            content_html: None,
            description: String::new(),
            folder_id: None,
            folder_ids: vec![],
            case_mode: CaseMode::MatchTyped,
            shortcut: None,
            tags: vec![],
        });
        assert!(dup.is_err());

        // Türkçe i/İ ayrımı: mipy ile MİPY çakışır
        storage
            .create_phrase(&NewPhrase {
                abbr: "mipy".to_string(),
                content: "Deneme".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();
        let dup_tr = storage.create_phrase(&NewPhrase {
            abbr: "MİPY".to_string(),
            content: "Deneme 2".to_string(),
            content_html: None,
            description: String::new(),
            folder_id: None,
            folder_ids: vec![],
            case_mode: CaseMode::MatchTyped,
            shortcut: None,
            tags: vec![],
        });
        assert!(dup_tr.is_err());
    }

    #[test]
    fn phrase_can_belong_to_multiple_folders_via_copy_and_move() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let f1 = storage.create_folder("Birinci", None, None).unwrap();
        let f2 = storage.create_folder("İkinci", None, None).unwrap();

        let p = storage
            .create_phrase(&NewPhrase {
                abbr: "kl".to_string(),
                content: "Klasör testi".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: Some(f1.id),
                folder_ids: vec![f1.id],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();
        assert_eq!(p.folder_ids, vec![f1.id]);

        // Ctrl+sürükle (copy = true) ile f2'ye de eklenir
        let copied = storage
            .move_or_copy_phrase_folder(p.id, Some(f2.id), Some(f1.id), true)
            .unwrap();
        assert_eq!(copied.folder_ids, vec![f1.id, f2.id]);

        // Normal sürükle (copy = false) f1 -> f2 f1'i kaldırır, yalnızca f2 kalır
        let moved = storage
            .move_or_copy_phrase_folder(p.id, Some(f2.id), Some(f1.id), false)
            .unwrap();
        assert_eq!(moved.folder_ids, vec![f2.id]);
    }

    #[test]
    fn folder_create_and_delete_detaches_phrases() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let folder = storage.create_folder("İmzalar", None, None).unwrap();
        assert_eq!(storage.list_folders().unwrap().len(), 1);

        let phrase = storage
            .create_phrase(&NewPhrase {
                abbr: "imz".to_string(),
                content: "Saygılarımla".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: Some(folder.id),
                folder_ids: vec![folder.id],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();
        assert_eq!(phrase.folder_id, Some(folder.id));

        storage.delete_folder(folder.id).unwrap();
        assert_eq!(storage.list_folders().unwrap().len(), 0);
        let detached = storage.get_phrase(phrase.id).unwrap().unwrap();
        assert_eq!(detached.folder_id, None);
    }

    #[test]
    fn folder_rename_and_color_update_works() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let f = storage.create_folder("Eski Ad", None, None).unwrap();
        let updated = storage
            .update_folder(f.id, Some("Yeni Ad"), Some(Some("c3")))
            .unwrap();
        assert_eq!(updated.name, "Yeni Ad");
        assert_eq!(updated.color.as_deref(), Some("c3"));
        let cleared = storage.update_folder(f.id, None, Some(None)).unwrap();
        assert_eq!(cleared.name, "Yeni Ad");
        assert_eq!(cleared.color, None);
    }

    #[test]
    fn phrase_version_history_and_restore_works() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let created = storage
            .create_phrase(&NewPhrase {
                abbr: "selam".to_string(),
                content: "İlk metin".to_string(),
                content_html: None,
                description: "v1".to_string(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();

        storage
            .update_phrase(&UpdatePhrase {
                id: created.id,
                abbr: "selam".to_string(),
                content: "İkinci metin".to_string(),
                content_html: None,
                description: "v2".to_string(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                enabled: true,
                tags: vec![],
            })
            .unwrap();

        let versions = storage.list_phrase_versions(created.id).unwrap();
        assert_eq!(versions.len(), 1);
        assert_eq!(versions[0].content, "İlk metin");

        let restored = storage
            .restore_phrase_version(created.id, versions[0].id)
            .unwrap();
        assert_eq!(restored.content, "İlk metin");
        assert_eq!(storage.list_phrase_versions(created.id).unwrap().len(), 2);
    }

    #[test]
    fn klasor_yolu_disa_aktarilir_ve_ice_aktarmada_kurulur() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let leaf = storage
            .get_or_create_folder(" Liderler / Dışişleri bakanları ")
            .unwrap();
        // Aynı yol yeniden istenince yeni klasör açılmaz; tek ad eski gibi çalışır
        assert_eq!(
            storage
                .get_or_create_folder("Liderler/Dışişleri bakanları")
                .unwrap(),
            leaf
        );
        let root = storage.get_or_create_folder("Liderler").unwrap();
        let folders = storage.list_folders().unwrap();
        assert_eq!(folders.len(), 2);
        let paths = folder_path_map(&folders);
        assert_eq!(paths[&leaf], "Liderler/Dışişleri bakanları");
        assert_eq!(paths[&root], "Liderler");
        assert!(storage.get_or_create_folder(" / ").is_err());
    }

    #[test]
    fn klasor_tasima_dongu_engeli_ve_silmede_alt_klasorler_gider() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let a = storage.create_folder("Liderler", None, None).unwrap();
        let b = storage
            .create_folder("Dışişleri", Some(a.id), None)
            .unwrap();
        let c = storage.create_folder("BM", Some(b.id), None).unwrap();
        let parent_of = |id: i64| {
            storage
                .list_folders()
                .unwrap()
                .into_iter()
                .find(|f| f.id == id)
                .unwrap()
                .parent_id
        };

        // Kendi altına ya da torununun altına taşınamaz
        assert!(storage.move_folder(a.id, Some(a.id)).is_err());
        assert!(storage.move_folder(a.id, Some(c.id)).is_err());
        assert_eq!(parent_of(a.id), None);

        // Geçerli taşıma: BM en üste, sonra geri Dışişleri altına
        storage.move_folder(c.id, None).unwrap();
        assert_eq!(parent_of(c.id), None);
        storage.move_folder(c.id, Some(b.id)).unwrap();
        assert_eq!(parent_of(c.id), Some(b.id));

        // R4.12: ortadaki silinince alt klasörü de silinir, üstü kalır
        storage.delete_folder(b.id).unwrap();
        let ids: Vec<i64> = storage
            .list_folders()
            .unwrap()
            .iter()
            .map(|f| f.id)
            .collect();
        assert_eq!(ids, vec![a.id]);
    }

    fn upd_from(p: &PhraseRecord) -> UpdatePhrase {
        UpdatePhrase {
            id: p.id,
            abbr: p.abbr.clone(),
            content: p.content.clone(),
            content_html: p.content_html.clone(),
            description: p.description.clone(),
            folder_id: p.folder_id,
            folder_ids: p.folder_ids.clone(),
            case_mode: p.case_mode,
            shortcut: p.shortcut.clone(),
            enabled: p.enabled,
            tags: p.tags.clone(),
        }
    }

    fn phrase_in(storage: &Storage, abbr: &str, content: &str, folders: &[i64]) -> PhraseRecord {
        storage
            .create_phrase(&NewPhrase {
                abbr: abbr.to_string(),
                content: content.to_string(),
                content_html: None,
                description: String::new(),
                folder_id: folders.first().copied(),
                folder_ids: folders.to_vec(),
                case_mode: CaseMode::KeepOriginal,
                shortcut: None,
                tags: vec![],
            })
            .unwrap()
    }

    #[test]
    fn klasor_silme_agaci_cope_atar_ve_geri_alinir() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let a = storage.create_folder("Liderler", None, Some("c3")).unwrap();
        let b = storage
            .create_folder("Dışişleri", Some(a.id), None)
            .unwrap();
        let other = storage.create_folder("Ekonomi", None, None).unwrap();
        storage.set_folder_abbr(b.id, Some("dışk")).unwrap();
        let p1 = phrase_in(&storage, "p1", "bir", &[a.id]);
        let p2 = phrase_in(&storage, "p2", "iki", &[b.id]);
        let p3 = phrase_in(&storage, "p3", "üç", &[a.id, b.id]); // ağacın içinde iki klasör
        let p4 = phrase_in(&storage, "p4", "dört", &[b.id, other.id]); // ağaç dışında da var
        let live = |s: &Storage| -> Vec<i64> {
            let mut v: Vec<i64> = s
                .list_phrases(false)
                .unwrap()
                .iter()
                .map(|p| p.id)
                .collect();
            v.sort_unstable();
            v
        };

        let snap = storage.delete_folder(a.id).unwrap();
        assert_eq!(
            snap.folders.iter().map(|f| f.id).collect::<Vec<_>>(),
            vec![a.id, b.id]
        );
        let mut trashed = snap.trashed.clone();
        trashed.sort_unstable();
        assert_eq!(trashed, vec![p1.id, p2.id, p3.id]);
        assert_eq!(live(&storage), vec![p4.id]);
        let p4_now = storage.get_phrase(p4.id).unwrap().unwrap();
        assert_eq!(p4_now.folder_ids, vec![other.id]);
        assert_eq!(p4_now.folder_id, Some(other.id));
        assert_eq!(storage.list_folders().unwrap().len(), 1);

        // Geri al: aynı kimlikler, renk, kısaltma, bağlar, çöptekiler
        storage.restore_folder_from_trash(snap.trash_id).unwrap();
        let folders = storage.list_folders().unwrap();
        let rb = folders.iter().find(|f| f.id == b.id).unwrap();
        assert_eq!(rb.parent_id, Some(a.id));
        assert_eq!(rb.abbr.as_deref(), Some("dışk"));
        assert_eq!(
            folders
                .iter()
                .find(|f| f.id == a.id)
                .unwrap()
                .color
                .as_deref(),
            Some("c3")
        );
        assert_eq!(live(&storage), vec![p1.id, p2.id, p3.id, p4.id]);
        let mut p3_folders = storage.get_phrase(p3.id).unwrap().unwrap().folder_ids;
        p3_folders.sort_unstable();
        assert_eq!(p3_folders, vec![a.id, b.id]);
        let mut p4_folders = storage.get_phrase(p4.id).unwrap().unwrap().folder_ids;
        p4_folders.sort_unstable();
        let mut want = vec![b.id, other.id];
        want.sort_unstable();
        assert_eq!(p4_folders, want);

        // İkinci kez geri alma bir şey değiştirmez, hata döner
        assert!(storage.restore_folder_from_trash(snap.trash_id).is_err());
        assert_eq!(storage.list_folders().unwrap().len(), 3);
    }

    #[test]
    fn silinen_klasor_cop_kutusunda_kalir_ve_yeniden_acilista_geri_gelir() {
        let dir = TempDir::new().unwrap();
        let db = dir.path().join("meetin.db");
        let (a_id, p_id, trash_id) = {
            let storage = Storage::open(&db).unwrap();
            let a = storage.create_folder("Liderler", None, None).unwrap();
            storage
                .create_folder("Dışişleri", Some(a.id), None)
                .unwrap();
            let p = phrase_in(&storage, "p1", "bir", &[a.id]);
            let snap = storage.delete_folder(a.id).unwrap();
            let items = storage.list_folder_trash().unwrap();
            assert_eq!(items.len(), 1);
            assert_eq!(items[0].name, "Liderler");
            assert_eq!((items[0].folder_count, items[0].phrase_count), (2, 1));
            assert_eq!(items[0].id, snap.trash_id);
            (a.id, p.id, snap.trash_id)
        };
        // Uygulama kapanıp açıldıktan sonra da çöp kutusundan geri gelir
        let storage = Storage::open(&db).unwrap();
        storage.restore_folder_from_trash(trash_id).unwrap();
        assert!(storage.list_folder_trash().unwrap().is_empty());
        assert_eq!(storage.list_folders().unwrap().len(), 2);
        let p = storage.get_phrase(p_id).unwrap().unwrap();
        assert!(p.deleted_at.is_none());
        assert_eq!(p.folder_ids, vec![a_id]);

        // Kalıcı silme: klasör kaydı gider, ifade çöpte kalır
        let snap = storage.delete_folder(a_id).unwrap();
        storage.delete_folder_trash_entry(snap.trash_id).unwrap();
        assert!(storage.list_folder_trash().unwrap().is_empty());
        assert!(storage.restore_folder_from_trash(snap.trash_id).is_err());
        assert!(storage
            .get_phrase(p_id)
            .unwrap()
            .unwrap()
            .deleted_at
            .is_some());

        // Çöpü boşaltmak klasör kayıtlarını da siler
        let b = storage.create_folder("B", None, None).unwrap();
        storage.delete_folder(b.id).unwrap();
        storage.empty_trash().unwrap();
        assert!(storage.list_folder_trash().unwrap().is_empty());
    }

    #[test]
    fn kullanim_dizisi_gun_hafta_ay_donemlerine_toplanir() {
        let d = |y, m, dd| NaiveDate::from_ymd_opt(y, m, dd).unwrap();
        let today = d(2026, 11, 29); // Pazar
        let daily = vec![
            (d(2026, 11, 29), 3),
            (d(2026, 11, 24), 2), // aynı hafta (Pazartesi 23 Kasım)
            (d(2026, 11, 16), 1), // önceki hafta
            (d(2026, 10, 5), 4),  // önceki ay
            (d(2025, 1, 1), 9),   // pencerenin dışında
        ];
        let days = bucketize_usage(UsageRange::Day, today, &daily);
        assert_eq!(days.len(), 14);
        assert_eq!(
            days.last().unwrap(),
            &UsageBucket {
                start: "2026-11-29".into(),
                count: 3
            }
        );
        assert_eq!(days[0].start, "2026-11-16");
        assert_eq!(days[0].count, 1);
        assert_eq!(days.iter().map(|b| b.count).sum::<i64>(), 6);

        let weeks = bucketize_usage(UsageRange::Week, today, &daily);
        assert_eq!(weeks.len(), 12);
        assert_eq!(
            weeks[11],
            UsageBucket {
                start: "2026-11-23".into(),
                count: 5
            }
        );
        assert_eq!(
            weeks[10],
            UsageBucket {
                start: "2026-11-16".into(),
                count: 1
            }
        );

        let months = bucketize_usage(UsageRange::Month, today, &daily);
        assert_eq!(months.len(), 12);
        assert_eq!(months[0].start, "2025-12-01");
        assert_eq!(
            months[11],
            UsageBucket {
                start: "2026-11-01".into(),
                count: 6
            }
        );
        assert_eq!(
            months[10],
            UsageBucket {
                start: "2026-10-01".into(),
                count: 4
            }
        );
    }

    #[test]
    fn kullanim_dizisi_veritabanindan_okunur() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let p = phrase_in(&storage, "a", "b", &[]);
        storage.record_usage(p.id, None).unwrap();
        storage.record_usage(p.id, None).unwrap();
        let days = storage.get_usage_series(UsageRange::Day).unwrap();
        assert_eq!(days.last().unwrap().count, 2);
    }

    #[test]
    fn klasor_rengi_hazir_ya_da_ozel_hex() {
        for ok in ["c1", "c8", "c16", "#1a2B3c"] {
            assert!(is_valid_folder_color(ok), "{ok}");
        }
        for bad in ["c0", "c17", "c01", "#12345", "#12345g", "red", "url(x)"] {
            assert!(!is_valid_folder_color(bad), "{bad}");
        }
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let f = storage.create_folder("A", None, None).unwrap();
        assert_eq!(
            storage
                .update_folder(f.id, None, Some(Some("#ff8800")))
                .unwrap()
                .color
                .as_deref(),
            Some("#ff8800")
        );
        assert!(storage
            .update_folder(f.id, None, Some(Some("javascript")))
            .is_err());
    }

    #[test]
    fn klasor_silme_once_copteki_ifadeyi_geri_getirmez() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let a = storage.create_folder("A", None, None).unwrap();
        let p = phrase_in(&storage, "eski", "x", &[a.id]);
        storage.soft_delete_phrase(p.id).unwrap();
        let snap = storage.delete_folder(a.id).unwrap();
        assert!(snap.trashed.is_empty());
        storage.restore_folder_from_trash(snap.trash_id).unwrap();
        assert!(storage.list_phrases(false).unwrap().is_empty());
    }

    #[test]
    fn klasor_kisaltmasi_ifadelerle_ayni_ad_alaninda() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let a = storage.create_folder("A", None, None).unwrap();
        let b = storage.create_folder("B", None, None).unwrap();
        phrase_in(&storage, "slm", "selam", &[]);
        assert!(storage.set_folder_abbr(a.id, Some("SLM")).is_err());
        assert!(storage.set_folder_abbr(a.id, Some("iki kelime")).is_err());
        assert_eq!(
            storage
                .set_folder_abbr(a.id, Some(" klsr "))
                .unwrap()
                .abbr
                .as_deref(),
            Some("klsr")
        );
        // Kendi kısaltmasını yeniden kaydetmek çakışma değildir
        storage.set_folder_abbr(a.id, Some("klsr")).unwrap();
        assert!(storage.set_folder_abbr(b.id, Some("KLSR")).is_err());
        let err = storage
            .create_phrase(&NewPhrase {
                abbr: "klsr".to_string(),
                content: "x".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::KeepOriginal,
                shortcut: None,
                tags: vec![],
            })
            .unwrap_err();
        assert!(err.to_string().contains("klasör"));
        assert_eq!(
            storage.set_folder_abbr(a.id, Some("  ")).unwrap().abbr,
            None
        );
    }

    #[test]
    fn klasor_kisaltmasi_icerigi_ayara_gore_birlesir() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let a = storage.create_folder("A", None, None).unwrap();
        let b = storage.create_folder("B", Some(a.id), None).unwrap();
        let p1 = phrase_in(&storage, "p1", "bir", &[a.id]);
        phrase_in(&storage, "p2", "iki", &[b.id]);
        phrase_in(&storage, "p3", "üç", &[a.id, b.id]); // bir kez yazılır
        let off = phrase_in(&storage, "p4", "kapalı", &[a.id]);
        let mut upd = upd_from(&off);
        upd.enabled = false;
        storage.update_phrase(&upd).unwrap();
        storage.set_folder_abbr(a.id, Some("hepsi")).unwrap();
        let folder_entry = |s: &Storage| {
            s.load_matcher_entries()
                .unwrap()
                .into_iter()
                .find(|e| e.id == -a.id)
                .unwrap()
        };

        let e = folder_entry(&storage);
        assert_eq!(e.abbr, "hepsi");
        assert_eq!(
            e.content,
            "bir
iki
üç"
        );
        assert_eq!(e.content_html, None);
        assert!(e.app_rules.is_empty());

        storage
            .set_setting(FOLDER_ABBR_SEPARATOR_KEY, "blank_line")
            .unwrap();
        storage
            .set_setting(FOLDER_ABBR_SUBFOLDERS_KEY, "false")
            .unwrap();
        assert_eq!(
            folder_entry(&storage).content,
            "bir

üç"
        );
        storage
            .set_setting(FOLDER_ABBR_SEPARATOR_KEY, "space")
            .unwrap();
        assert_eq!(folder_entry(&storage).content, "bir üç");

        // Biçimli ifade varsa diğerleri HTML'e çevrilip birleşir
        let mut rich = upd_from(&p1);
        rich.content_html = Some("<b>bir</b>".to_string());
        storage.update_phrase(&rich).unwrap();
        storage
            .set_setting(FOLDER_ABBR_SEPARATOR_KEY, "new_line")
            .unwrap();
        assert_eq!(
            folder_entry(&storage).content_html.as_deref(),
            Some("<b>bir</b><br>üç")
        );

        // Boş klasörün girişi olmaz; kullanım sayacına yazılmaz
        let empty = storage.create_folder("Boş", None, None).unwrap();
        storage.set_folder_abbr(empty.id, Some("bos")).unwrap();
        assert!(!storage
            .load_matcher_entries()
            .unwrap()
            .iter()
            .any(|e| e.id == -empty.id));
        storage.record_usage(-a.id, Some("x.exe")).unwrap();
        assert_eq!(storage.get_usage_stats().unwrap().total_count, 0);
    }

    #[test]
    fn toplu_harf_uyumu_degisir_ve_geri_alinir() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let mk = |abbr: &str, mode: CaseMode| {
            storage
                .create_phrase(&NewPhrase {
                    abbr: abbr.to_string(),
                    content: "metin".to_string(),
                    content_html: None,
                    description: String::new(),
                    folder_id: None,
                    folder_ids: vec![],
                    case_mode: mode,
                    shortcut: None,
                    tags: vec![],
                })
                .unwrap()
        };
        let a = mk("ta", CaseMode::MatchTyped);
        let b = mk("tb", CaseMode::ExactMatch);
        let mode_of = |id: i64| storage.get_phrase(id).unwrap().unwrap().case_mode;

        let previous = storage
            .set_case_modes(&[
                CaseModeChange {
                    id: a.id,
                    case_mode: CaseMode::KeepOriginal,
                },
                CaseModeChange {
                    id: b.id,
                    case_mode: CaseMode::KeepOriginal,
                },
            ])
            .unwrap();
        assert_eq!(mode_of(a.id), CaseMode::KeepOriginal);
        assert_eq!(mode_of(b.id), CaseMode::KeepOriginal);
        assert_eq!(
            previous,
            vec![
                CaseModeChange {
                    id: a.id,
                    case_mode: CaseMode::MatchTyped
                },
                CaseModeChange {
                    id: b.id,
                    case_mode: CaseMode::ExactMatch
                },
            ]
        );
        // Harf uyumu sürüm geçmişine yazılmaz
        assert!(storage.list_phrase_versions(a.id).unwrap().is_empty());

        // Geri al: önceki modlar aynı fonksiyonla geri yazılır
        storage.set_case_modes(&previous).unwrap();
        assert_eq!(mode_of(a.id), CaseMode::MatchTyped);
        assert_eq!(mode_of(b.id), CaseMode::ExactMatch);

        // Biri yoksa hiçbiri değişmez
        let err = storage.set_case_modes(&[
            CaseModeChange {
                id: a.id,
                case_mode: CaseMode::ExactMatch,
            },
            CaseModeChange {
                id: 99_999,
                case_mode: CaseMode::ExactMatch,
            },
        ]);
        assert!(err.is_err());
        assert_eq!(mode_of(a.id), CaseMode::MatchTyped);
    }

    #[test]
    fn trash_hard_delete_empty_and_purge_works() {
        let dir = TempDir::new().unwrap();
        let db_path = dir.path().join("meetin.db");
        let storage = Storage::open(&db_path).unwrap();
        let p1 = storage
            .create_phrase(&NewPhrase {
                abbr: "a1".to_string(),
                content: "bir".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();
        let p2 = storage
            .create_phrase(&NewPhrase {
                abbr: "a2".to_string(),
                content: "iki".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();

        storage.soft_delete_phrase(p1.id).unwrap();
        storage.soft_delete_phrase(p2.id).unwrap();

        // p1'in silinme tarihini 35 gün geriye çek
        {
            let conn = storage.conn.lock().unwrap();
            conn.execute(
                "UPDATE phrases SET deleted_at = datetime('now', '-35 days') WHERE id = ?1",
                params![p1.id],
            )
            .unwrap();
        }
        assert_eq!(storage.purge_expired_trash(30).unwrap(), 1);
        assert_eq!(storage.list_phrases(true).unwrap().len(), 1);

        assert_eq!(storage.empty_trash().unwrap(), 1);
        assert_eq!(storage.list_phrases(true).unwrap().len(), 0);
    }

    #[test]
    fn clipboard_history_dedup_and_trim_works() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();

        assert!(storage
            .push_clipboard_history("birinci", None, Some("notepad.exe"), 3)
            .unwrap());
        // Ardışık aynı içerik tekrar eklenmez
        assert!(!storage
            .push_clipboard_history("birinci", None, Some("notepad.exe"), 3)
            .unwrap());
        storage
            .push_clipboard_history("ikinci", None, None, 3)
            .unwrap();
        storage
            .push_clipboard_history("üçüncü", None, None, 3)
            .unwrap();
        storage
            .push_clipboard_history("dördüncü", None, None, 3)
            .unwrap();

        let items = storage.list_clipboard_history(10).unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].content, "dördüncü");
        assert_eq!(items[2].content, "ikinci");

        assert_eq!(storage.clear_clipboard_history().unwrap(), 3);
        assert!(storage.list_clipboard_history(10).unwrap().is_empty());
    }

    #[test]
    fn usage_stats_computes_counts_and_top_phrases() {
        let dir = TempDir::new().unwrap();
        let storage = Storage::open(&dir.path().join("meetin.db")).unwrap();
        let p = storage
            .create_phrase(&NewPhrase {
                abbr: "mr".to_string(),
                content: "Merhaba dünya".to_string(),
                content_html: None,
                description: String::new(),
                folder_id: None,
                folder_ids: vec![],
                case_mode: CaseMode::MatchTyped,
                shortcut: None,
                tags: vec![],
            })
            .unwrap();
        storage.record_usage(p.id, Some("Code.exe")).unwrap();
        storage.record_usage(p.id, Some("Code.exe")).unwrap();

        let stats = storage.get_usage_stats().unwrap();
        assert_eq!(stats.today_count, 2);
        assert_eq!(stats.week_count, 2);
        assert_eq!(stats.total_count, 2);
        assert_eq!(stats.active_phrases, 1);
        assert!(stats.saved_chars > 0);
        assert_eq!(stats.top_phrases.len(), 1);
        assert_eq!(stats.top_phrases[0].abbr, "mr");
        assert_eq!(stats.top_phrases[0].use_count, 2);
    }

    #[test]
    fn opens_readonly_database_gracefully() {
        let dir = TempDir::new().unwrap();
        let db_path = dir.path().join("meetin.db");
        {
            let storage = Storage::open(&db_path).unwrap();
            storage
                .create_phrase(&NewPhrase {
                    abbr: "ro".to_string(),
                    content: "Salt okunur ifade".to_string(),
                    content_html: None,
                    description: String::new(),
                    folder_id: None,
                    folder_ids: vec![],
                    case_mode: CaseMode::MatchTyped,
                    shortcut: None,
                    tags: vec![],
                })
                .unwrap();
            let conn = storage.conn.lock().unwrap();
            let _ = conn
                .execute_batch("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE;");
        }

        let mut perms = std::fs::metadata(&db_path).unwrap().permissions();
        perms.set_readonly(true);
        std::fs::set_permissions(&db_path, perms).unwrap();

        let ro_storage = Storage::open(&db_path).unwrap();
        let list = ro_storage.list_phrases(false).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].abbr, "ro");
        drop(ro_storage);

        let mut reset_perms = std::fs::metadata(&db_path).unwrap().permissions();
        #[allow(clippy::permissions_set_readonly_false)]
        reset_perms.set_readonly(false);
        let _ = std::fs::set_permissions(&db_path, reset_perms);
    }
}
