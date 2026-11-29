import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";
import { formatFolderTrashMeta, formatRelativeDate } from "./studioHelpers";
import { Icon } from "../design/Icon";
import { COPIED_ICON_MS } from "./microMotion";
import { VarPreview } from "./VarPreview";
import type { ClipboardHistoryRecord, FolderTrashItem, PhraseRecord, UsageStats } from "./types";

type SetMessage = Dispatch<SetStateAction<string | null>>;

interface ClipboardListProps {
  items: ClipboardHistoryRecord[];
  /** "İfadeye çevir": Tüm İfadeler'e geçip panodaki metinle yeni taslak açar */
  onConvert: (content: string, html: string | null) => void;
  setError: SetMessage;
  setNotice: SetMessage;
}

/** Pano geçmişi görünümü: ifadeye çevirme ve harf dönüşümüyle kopyalama. */
export function ClipboardList({ items, onConvert, setError, setNotice }: ClipboardListProps) {
  const [caseMenuId, setCaseMenuId] = useState<number | null>(null);
  /** Az önce kopyalanan satır: kopyala simgesi kısa süre tike döner (R3.0g) */
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  // Açık harf menüsü dışarı tıklama ya da Esc ile kapanır
  useEffect(() => {
    if (caseMenuId === null) return;
    const close = () => setCaseMenuId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [caseMenuId]);

  async function handleClipboardTransformCopy(
    id: number,
    content: string,
    mode: "original" | "upper" | "lower" | "title",
    label: string,
  ) {
    setError(null);
    try {
      await invoke<string>("transform_clipboard_text", {
        text: content,
        mode,
        pasteNow: false,
      });
      setNotice(t("studio.copiedNotice", { mode: label }));
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      setCopiedId(id);
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopiedId(null);
      }, COPIED_ICON_MS);
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <p className="muted small">{t("studio.clipboardEmpty")}</p>
      </div>
    );
  }
  return (
    <>
      {items.map((item) => (
        <div key={item.id} className="phrase-list-row clip-row">
          <div className="row-top-line">
            <span className="muted small">{formatRelativeDate(item.copied_at)}</span>
            {item.source_process && <span className="tag-chip">{item.source_process}</span>}
            {/* Düğmeler satırın üzerine gelince ya da odaklanınca görünür (R4.4) */}
            <div className="clip-actions">
              <button
                type="button"
                className="btn btn-xs"
                onClick={() =>
                  void handleClipboardTransformCopy(
                    item.id,
                    item.content,
                    "original",
                    t("studio.copyOriginal"),
                  )
                }
              >
                <span className={`copy-morph ${copiedId === item.id ? "is-done" : ""}`}>
                  <Icon name="copy" size={12} />
                  <Icon name="check" size={12} />
                </span>
                {t("studio.copyOriginal")}
              </button>
              <div className="dropdown-wrap clip-case-wrap">
                <button
                  type="button"
                  className="btn btn-xs"
                  aria-haspopup="menu"
                  aria-expanded={caseMenuId === item.id}
                  title={t("studio.copyCaseMenu")}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCaseMenuId((id) => (id === item.id ? null : item.id));
                  }}
                >
                  Aa ▾
                </button>
                {caseMenuId === item.id && (
                  <div className="dropdown-menu clip-case-menu" role="menu">
                    {(
                      [
                        ["upper", "studio.copyUpper"],
                        ["lower", "studio.copyLower"],
                        ["title", "studio.copyTitle"],
                      ] as const
                    ).map(([mode, key]) => (
                      <button
                        key={mode}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setCaseMenuId(null);
                          void handleClipboardTransformCopy(item.id, item.content, mode, t(key));
                        }}
                      >
                        {t(key)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => onConvert(item.content, item.content_html)}
              >
                {t("studio.convertToPhrase")}
              </button>
            </div>
          </div>
          <div className="row-preview-line clip-preview">{item.content}</div>
        </div>
      ))}
    </>
  );
}

/** Kullanım istatistikleri görünümü: bugün, toplam ve en çok kullanılanlar. */
export function StatsList({ stats }: { stats: UsageStats | null }) {
  return (
    <div className="stats-compact-list">
      <div className="stats-mini-grid">
        <div className="usage-stat-card">
          <strong>{stats?.today_count ?? 0}</strong>
          <span className="muted small">{t("studio.statsToday")}</span>
        </div>
        <div className="usage-stat-card">
          <strong>{stats?.total_count ?? 0}</strong>
          <span className="muted small">{t("studio.statsTotal")}</span>
        </div>
      </div>
      <div className="sidebar-section-head" style={{ marginTop: 8 }}>
        <span>{t("studio.statsTopTitle")}</span>
      </div>
      {stats?.top_phrases.map((tp) => (
        <div key={tp.id} className="phrase-list-row">
          <div className="row-top-line">
            <span className="abbr-chip">{tp.abbr}</span>
            <span className="row-date">
              {tp.use_count} × · {formatRelativeDate(tp.last_used_at)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

interface TrashListProps {
  phrases: PhraseRecord[];
  folders: FolderTrashItem[];
  /** Arama kutusu: klasör satırları da ada göre süzülür */
  query: string;
  loadAll: () => Promise<void>;
  setError: SetMessage;
  setNotice: SetMessage;
}

/** Çöp kutusu görünümü: geri yükleme ve kalıcı silme. */
export function TrashList({ phrases, folders, query, loadAll, setError, setNotice }: TrashListProps) {
  async function handleRestorePhrase(id: number) {
    setError(null);
    try {
      await invoke("restore_phrase", { id });
      await loadAll();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  async function handleHardDelete(id: number) {
    setError(null);
    try {
      await invoke("hard_delete_phrase", { id });
      await loadAll();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  async function handleRestoreFolder(trashId: number) {
    setError(null);
    try {
      await invoke("restore_folder_from_trash", { trashId });
      await loadAll();
      setNotice(t("studio.folderTrashRestored"));
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  async function handleDeleteFolderEntry(trashId: number) {
    setError(null);
    try {
      await invoke("delete_folder_trash_entry", { trashId });
      await loadAll();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  const needle = query.trim().toLocaleLowerCase("tr-TR");
  const shownFolders = needle
    ? folders.filter((f) => f.name.toLocaleLowerCase("tr-TR").includes(needle))
    : folders;

  if (phrases.length === 0 && shownFolders.length === 0) {
    return (
      <div className="empty-state">
        <p className="muted small">{t("studio.trashEmpty")}</p>
      </div>
    );
  }
  return (
    <>
      {shownFolders.map((f) => (
        <div key={`folder-${f.id}`} className="phrase-list-row trash-folder-row">
          <div className="row-top-line">
            <span className="trash-folder-icon" aria-hidden="true">
              <Icon name="folder" />
            </span>
            <strong className="row-title">{f.name}</strong>
          </div>
          <div className="row-preview-line muted small">{formatFolderTrashMeta(f)}</div>
          <div className="row-actions" style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              title={t("studio.folderTrashRestoreTip")}
              aria-label={t("studio.folderTrashRestoreTip")}
              onClick={() => void handleRestoreFolder(f.id)}
            >
              {t("studio.restore")}
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              title={t("studio.folderTrashDeleteTip")}
              aria-label={t("studio.folderTrashDeleteTip")}
              onClick={() => void handleDeleteFolderEntry(f.id)}
            >
              {t("studio.hardDelete")}
            </button>
          </div>
        </div>
      ))}
      {phrases.map((p) => (
        <div key={p.id} className="phrase-list-row">
          <div className="row-top-line">
            <span className="abbr-chip">{p.abbr}</span>
            <strong className="row-title">
              {p.description || <VarPreview text={p.content} />}
            </strong>
          </div>
          <div className="row-preview-line">
            <VarPreview text={p.content} />
          </div>
          <div className="row-actions" style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void handleRestorePhrase(p.id)}
            >
              {t("studio.restore")}
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => void handleHardDelete(p.id)}
            >
              {t("studio.hardDelete")}
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
