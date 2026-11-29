import { useEffect, useRef, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";
import type { ExportRequest } from "./ExportDialog";
import { descendantFolderIds, folderOptionsInTreeOrder, phraseInFolders } from "./folderTree";
import {
  CASE_MODE_SYMBOLS,
  exportFileBase,
  customColorSwatches,
  FOLDER_COLORS,
  folderColorStyle,
  normalizeHexColor,
  pickerSeedColor,
  type ContextMenuState,
  type SidebarView,
} from "./studioHelpers";
import type { CaseMode, FolderRecord, PhraseRecord } from "./types";

const CASE_MODES = Object.keys(CASE_MODE_SYMBOLS) as CaseMode[];

interface FolderColorPaletteProps {
  folder: FolderRecord;
  /** Özel renk örnekleri (hatırlananlar + klasörlerde kullanılanlar) */
  swatches: string[];
  /** color: hazır ad, `#rrggbb` ya da boş (renksiz); custom: seçiciden yeni üretildi */
  onApply: (color: string, custom: boolean) => void;
}

/** Klasör renk satırı: renksiz kutu, hazır renkler, özel renkler ve yeni renk oluşturan "+" kutusu. */
function FolderColorPalette({ folder, swatches, onApply }: FolderColorPaletteProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const onApplyRef = useRef(onApply);
  useEffect(() => {
    onApplyRef.current = onApply;
  }, [onApply]);

  // React'in onChange'i her sürüklemede tetiklenir; renk yalnız seçici kapanıp onaylanınca uygulanır.
  useEffect(() => {
    const input = pickerRef.current;
    if (!input) return;
    const commit = () => {
      const hex = normalizeHexColor(input.value);
      if (hex) onApplyRef.current(hex, true);
    };
    input.addEventListener("change", commit);
    return () => input.removeEventListener("change", commit);
  }, []);

  const current = normalizeHexColor(folder.color) ?? folder.color;
  const noColor = t("studio.ctxFolderNoColor");
  const addColor = t("studio.ctxFolderAddColor");

  return (
    <div className="folder-color-palette">
      <button
        type="button"
        className={`folder-color-swatch folder-color-none ${!folder.color ? "is-active" : ""}`}
        title={noColor}
        aria-label={noColor}
        aria-pressed={!folder.color}
        onClick={() => onApply("", false)}
      />
      {FOLDER_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          className={`folder-color-swatch folder-tint-${c} ${current === c ? "is-active" : ""}`}
          title={t(`folderColor.${c}`)}
          aria-label={t(`folderColor.${c}`)}
          aria-pressed={current === c}
          onClick={() => onApply(c, false)}
        />
      ))}
      {swatches.map((hex) => {
        const tint = folderColorStyle(hex);
        return (
          <button
            key={hex}
            type="button"
            className={`folder-color-swatch ${tint.className} ${current === hex ? "is-active" : ""}`}
            style={tint.style}
            title={hex}
            aria-label={t("studio.ctxFolderCustomColor", { color: hex })}
            aria-pressed={current === hex}
            onClick={() => onApply(hex, true)}
          />
        );
      })}
      <span className="folder-color-add-wrap">
        <button
          type="button"
          className="folder-color-swatch folder-color-add"
          title={addColor}
          aria-label={addColor}
          onClick={() => pickerRef.current?.showPicker()}
        >
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <input
          ref={pickerRef}
          type="color"
          className="folder-color-input"
          tabIndex={-1}
          aria-hidden="true"
          defaultValue={pickerSeedColor(folder.color, swatches)}
        />
      </span>
    </div>
  );
}

interface StudioContextMenuProps {
  contextMenu: NonNullable<ContextMenuState>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState>>;
  view: SidebarView;
  phrases: PhraseRecord[];
  activePhrases: PhraseRecord[];
  folders: FolderRecord[];
  startEdit: (p: PhraseRecord) => void;
  openExport: (request: ExportRequest) => void;
  handleFolderDrop: (folderId: number, ids: number[], copy: boolean) => Promise<void>;
  handleBulkDelete: (ids: number[]) => Promise<void>;
  handleBulkCaseMode: (ids: number[], mode: CaseMode) => Promise<void>;
  handleUpdateFolder: (id: number, name: string | null, color: string | null) => Promise<void>;
  /** Kullanıcının oluşturduğu renkler (en yenisi başta) ve yenisini hatırlatma */
  customColors: string[];
  rememberCustomColor: (hex: string) => void;
  handleDeleteFolder: (id: number) => void;
  setRenamingFolderId: Dispatch<SetStateAction<number | null>>;
  setRenameFolderDraft: Dispatch<SetStateAction<string>>;
  setAbbrFolderId: Dispatch<SetStateAction<number | null>>;
  setAbbrFolderDraft: Dispatch<SetStateAction<string>>;
  /** Seçili klasörün altına satır içi ad kutusu açar (R4.11) */
  startNewFolder: (parentId: number | null) => void;
  loadAll: () => Promise<void>;
  setError: Dispatch<SetStateAction<string | null>>;
}

/** Sağ tık menüsü: ifade satırı (tekil ya da seçim) ve klasör için. */
export function StudioContextMenu({
  contextMenu,
  setContextMenu,
  view,
  phrases,
  activePhrases,
  folders,
  startEdit,
  openExport,
  handleFolderDrop,
  handleBulkDelete,
  handleBulkCaseMode,
  handleUpdateFolder,
  customColors,
  rememberCustomColor,
  handleDeleteFolder,
  setRenamingFolderId,
  setRenameFolderDraft,
  setAbbrFolderId,
  setAbbrFolderDraft,
  startNewFolder,
  loadAll,
  setError,
}: StudioContextMenuProps) {
  const folderOptions = folderOptionsInTreeOrder(folders);

  async function handleRemoveFromFolder(ids: number[], folderId: number) {
    setError(null);
    // Üst klasör görünümünde ifade alt klasörde olabilir: görünen alt ağaçtan çıkarılır (R4.11)
    const subtree = descendantFolderIds(folders, folderId);
    try {
      for (const id of ids) {
        const p = phrases.find((x) => x.id === id);
        if (!p) continue;
        const rem = (p.folder_ids ?? []).filter((fid) => !subtree.has(fid));
        await invoke("update_phrase", {
          input: {
            id: p.id,
            abbr: p.abbr,
            content: p.content,
            content_html: p.content_html,
            description: p.description,
            folder_id: rem[0] ?? null,
            folder_ids: rem,
            case_mode: p.case_mode,
            shortcut: p.shortcut,
            enabled: p.enabled,
            tags: p.tags,
          },
        });
      }
      await loadAll();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  return (
    <div
      className="dropdown-menu floating-context-menu"
      style={{ left: contextMenu.x, top: contextMenu.y }}
      onClick={(e) => e.stopPropagation()}
    >
      {contextMenu.kind === "phrase" ? (
        <>
          {contextMenu.ids.length > 1 ? (
            <div className="case-popover-head">
              {t("studio.bulkSelected", { count: contextMenu.ids.length })}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                startEdit(contextMenu.phrase);
                setContextMenu(null);
              }}
            >
              {t("studio.ctxEdit")}
            </button>
          )}
          {view.kind === "folder" && (
            <button
              type="button"
              onClick={() => {
                const ids = contextMenu.ids;
                setContextMenu(null);
                void handleRemoveFromFolder(ids, view.folderId);
              }}
            >
              {t("studio.ctxRemoveFromFolder")}
            </button>
          )}
          <div className="menu-divider" />
          <div className="case-popover-head">{t("form.caseModeLabel")}</div>
          {CASE_MODES.map((mode) => {
            const info = CASE_MODE_SYMBOLS[mode];
            // Seçilenlerin hepsi bu moddaysa işaretli görünür
            const current = contextMenu.ids.every(
              (id) => phrases.find((x) => x.id === id)?.case_mode === mode,
            );
            return (
              <button
                key={`case-${mode}`}
                type="button"
                className={`ctx-case-item ${current ? "is-selected" : ""}`}
                aria-pressed={current}
                title={t(info.descKey)}
                onClick={() => {
                  const ids = contextMenu.ids;
                  setContextMenu(null);
                  void handleBulkCaseMode(ids, mode);
                }}
              >
                <span className="ctx-case-symbol" aria-hidden="true">
                  {info.symbol}
                </span>
                {t(info.labelKey)}
              </button>
            );
          })}
          {folders.length > 0 && (
            <>
              <div className="menu-divider" />
              <div className="case-popover-head">{t("studio.ctxMoveTo")}</div>
              {folderOptions.map(({ folder: f, depth }) => (
                <button
                  key={`mv-${f.id}`}
                  type="button"
                  className="ctx-folder-item"
                  style={{ "--folder-depth": depth } as CSSProperties}
                  onClick={() => {
                    const ids = contextMenu.ids;
                    setContextMenu(null);
                    void handleFolderDrop(f.id, ids, false);
                  }}
                >
                  → {f.name}
                </button>
              ))}
              <div className="case-popover-head">{t("studio.ctxCopyTo")}</div>
              {folderOptions.map(({ folder: f, depth }) => (
                <button
                  key={`cp-${f.id}`}
                  type="button"
                  className="ctx-folder-item"
                  style={{ "--folder-depth": depth } as CSSProperties}
                  onClick={() => {
                    const ids = contextMenu.ids;
                    setContextMenu(null);
                    void handleFolderDrop(f.id, ids, true);
                  }}
                >
                  + {f.name}
                </button>
              ))}
            </>
          )}
          <div className="menu-divider" />
          <button
            type="button"
            onClick={() =>
              openExport({
                scope: "subset",
                ids: contextMenu.ids,
                fileName:
                  contextMenu.ids.length > 1
                    ? "meetin-secilenler"
                    : exportFileBase(contextMenu.phrase.abbr),
                title:
                  contextMenu.ids.length > 1
                    ? t("export.selectionTitle")
                    : contextMenu.phrase.abbr,
              })
            }
          >
            {t("export.menuEntry")}
          </button>
          <div className="menu-divider" />
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              const ids = contextMenu.ids;
              setContextMenu(null);
              void handleBulkDelete(ids);
            }}
          >
            {t("studio.ctxDelete")}
          </button>
        </>
      ) : (
        <>
          <div className="case-popover-head">{t("studio.ctxFolderColor")}</div>
          <FolderColorPalette
            folder={contextMenu.folder}
            swatches={customColorSwatches(customColors, folders)}
            onApply={(color, custom) => {
              const fid = contextMenu.folder.id;
              setContextMenu(null);
              if (custom) rememberCustomColor(color);
              void handleUpdateFolder(fid, null, color);
            }}
          />
          <div className="menu-divider" />
          <button
            type="button"
            onClick={() => {
              const fid = contextMenu.folder.id;
              setContextMenu(null);
              startNewFolder(fid);
            }}
          >
            {t("studio.ctxAddSubfolder")}
          </button>
          <button
            type="button"
            onClick={() => {
              setRenamingFolderId(contextMenu.folder.id);
              setRenameFolderDraft(contextMenu.folder.name);
              setContextMenu(null);
            }}
          >
            {t("studio.ctxRenameFolder")}
          </button>
          <button
            type="button"
            title={t("studio.folderAbbrTip")}
            onClick={() => {
              setAbbrFolderId(contextMenu.folder.id);
              setAbbrFolderDraft(contextMenu.folder.abbr ?? "");
              setContextMenu(null);
            }}
          >
            {t(contextMenu.folder.abbr ? "studio.ctxFolderAbbrEdit" : "studio.ctxFolderAbbr")}
          </button>
          <button
            type="button"
            onClick={() => {
              const f = contextMenu.folder;
              // Alt klasörlerin ifadeleri de dışa aktarılır (R4.11)
              const inFolder = descendantFolderIds(folders, f.id);
              const fIds = activePhrases
                .filter((p) => phraseInFolders(p, inFolder))
                .map((p) => p.id);
              openExport({
                scope: "subset",
                ids: fIds,
                fileName: exportFileBase(f.name),
                title: f.name,
              });
            }}
          >
            {t("export.folderMenuEntry")}
          </button>
          <div className="menu-divider" />
          <button
            type="button"
            className="btn-danger"
            title={t("studio.deleteFolderTip")}
            onClick={() => {
              const fid = contextMenu.folder.id;
              setContextMenu(null);
              void handleDeleteFolder(fid);
            }}
          >
            {t("studio.deleteFolder")}
          </button>
        </>
      )}
    </div>
  );
}
