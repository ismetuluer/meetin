import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, Dispatch, FormEvent, MutableRefObject, SetStateAction } from "react";
import { t } from "../i18n";
import {
  buildFolderTree,
  canMoveFolder,
  folderPhraseCounts,
  type FolderNode,
} from "./folderTree";
import {
  extractDraggedIds,
  folderColorStyle,
  type ContextMenuState,
  type SidebarView,
} from "./studioHelpers";
import type { FolderRecord, PhraseRecord, UsageStats } from "./types";
import { Odometer } from "../design/Odometer";
import { splitAroundNumber } from "./microMotion";
import { useShake } from "./useShake";

/** Sürüklenen klasörün kimliğini taşıyan veri türü (R4.11) */
export const FOLDER_DRAG_TYPE = "application/x-meetin-folder-id";

/** Kapalı klasörün üstünde bu kadar kesintisiz beklenince sürüklerken açılır (R4.11) */
export const FOLDER_HOVER_OPEN_MS = 600;

/** Sürükleme etiketi: ekran konumu ve eylem yazısı (R4.9) */
export interface DragHint {
  x: number;
  y: number;
  text: string;
}

interface StudioSidebarProps {
  sidebarCollapsed: boolean;
  setSidebarCollapsed: Dispatch<SetStateAction<boolean>>;
  view: SidebarView;
  /** Geniş görünüme geçişte kaydedilmemiş değişiklik sorulur (R4.4) */
  setView: (view: SidebarView) => void;
  folders: FolderRecord[];
  activePhrases: PhraseRecord[];
  trashCount: number;
  clipboardCount: number;
  stats: UsageStats | null;
  showFolderInput: boolean;
  setShowFolderInput: Dispatch<SetStateAction<boolean>>;
  /** Yeni klasör adı kutusunun hangi klasörün altında açıldığı; null = en üst (R4.11) */
  newFolderParentId: number | null;
  startNewFolder: (parentId: number | null) => void;
  /** Ağaç: açık klasörler ve açma/kapama (R4.11) */
  expandedFolders: ReadonlySet<number>;
  toggleFolder: (id: number) => void;
  expandFolder: (id: number) => void;
  /** Sürüklenen klasör (dragover'da veri okunamaz) ve taşıma işlemi (R4.11) */
  dragFolderRef: MutableRefObject<number | null>;
  handleFolderMove: (folderId: number, parentId: number | null) => Promise<void>;
  newFolderName: string;
  setNewFolderName: Dispatch<SetStateAction<string>>;
  dropFolderId: number | null;
  setDropFolderId: Dispatch<SetStateAction<number | null>>;
  /** Klasör üstünde sürüklerken imlecin yanındaki eylem etiketi (R4.9) */
  setDragHint: Dispatch<SetStateAction<DragHint | null>>;
  /** Az önce bırakılan klasör kısa süre vurgulanır (R4.9) */
  flashFolderId: number | null;
  /** Her bırakmada artar; klasör sayısının zıplaması her seferinde baştan başlar (R3.0g) */
  flashSeq: number;
  /** Klasör kısaltması çakışınca artar; satır içi kısaltma kutusu sallanır (R3.0g) */
  folderAbbrShake: number;
  dropTrash: boolean;
  setDropTrash: Dispatch<SetStateAction<boolean>>;
  renamingFolderId: number | null;
  setRenamingFolderId: Dispatch<SetStateAction<number | null>>;
  renameFolderDraft: string;
  setRenameFolderDraft: Dispatch<SetStateAction<string>>;
  /** Klasör kısaltması satır içi kutusu (R4.12) */
  abbrFolderId: number | null;
  setAbbrFolderId: Dispatch<SetStateAction<number | null>>;
  abbrFolderDraft: string;
  setAbbrFolderDraft: Dispatch<SetStateAction<string>>;
  handleSetFolderAbbr: (id: number, abbr: string) => Promise<void>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState>>;
  handleCreateFolder: (e: FormEvent) => Promise<void>;
  handleFolderDrop: (folderId: number, ids: number[], copy: boolean) => Promise<void>;
  handleBulkDelete: (ids: number[]) => Promise<void>;
  handleUpdateFolder: (id: number, name: string | null, color: string | null) => Promise<void>;
  handleDeleteFolder: (id: number) => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
}

/** Sol kenar çubuğu: görünümler, klasörler (sürükle-bırak hedefi), çöp kutusu ve alt bağlantılar. */
export function StudioSidebar({
  sidebarCollapsed,
  setSidebarCollapsed,
  view,
  setView,
  folders,
  activePhrases,
  trashCount,
  clipboardCount,
  stats,
  showFolderInput,
  setShowFolderInput,
  newFolderParentId,
  startNewFolder,
  expandedFolders,
  toggleFolder,
  expandFolder,
  dragFolderRef,
  handleFolderMove,
  newFolderName,
  setNewFolderName,
  dropFolderId,
  setDropFolderId,
  setDragHint,
  flashFolderId,
  flashSeq,
  folderAbbrShake,
  dropTrash,
  setDropTrash,
  renamingFolderId,
  setRenamingFolderId,
  renameFolderDraft,
  setRenameFolderDraft,
  abbrFolderId,
  setAbbrFolderId,
  abbrFolderDraft,
  setAbbrFolderDraft,
  handleSetFolderAbbr,
  setContextMenu,
  handleCreateFolder,
  handleFolderDrop,
  handleBulkDelete,
  handleUpdateFolder,
  handleDeleteFolder,
  onOpenHelp,
  onOpenSettings,
}: StudioSidebarProps) {
  const tree = useMemo(() => buildFolderTree(folders), [folders]);
  const counts = useMemo(() => folderPhraseCounts(folders, activePhrases), [folders, activePhrases]);
  const [dropRoot, setDropRoot] = useState(false);
  const folderAbbrInputRef = useShake<HTMLInputElement>(folderAbbrShake);
  const [weeklyBefore, weeklyAfter] = splitAroundNumber(t("studio.weeklyExpansions"));
  const hoverOpenRef = useRef<{ id: number; timer: number } | null>(null);

  function clearHoverOpen() {
    if (hoverOpenRef.current) {
      window.clearTimeout(hoverOpenRef.current.timer);
      hoverOpenRef.current = null;
    }
  }

  useEffect(() => {
    // Bırakma ya da vazgeçme nerede biterse bitsin bekleyen açılma iptal olur
    const stop = () => {
      clearHoverOpen();
      setDropRoot(false);
    };
    window.addEventListener("dragend", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragend", stop);
      window.removeEventListener("drop", stop);
      clearHoverOpen();
    };
  }, []);

  /** Kapalı, alt klasörlü klasörün üstünde sürüklerken bekleyince açılır */
  function scheduleHoverOpen(node: FolderNode) {
    const id = node.folder.id;
    if (node.children.length === 0 || expandedFolders.has(id)) {
      clearHoverOpen();
      return;
    }
    if (hoverOpenRef.current?.id === id) return;
    clearHoverOpen();
    hoverOpenRef.current = {
      id,
      timer: window.setTimeout(() => {
        hoverOpenRef.current = null;
        expandFolder(id);
      }, FOLDER_HOVER_OPEN_MS),
    };
  }

  /** Sürüklenen klasör bu hedefe (null: en üst) taşınabilir mi: kendi altına ve zaten bulunduğu yere değil */
  function folderDropAllowed(targetId: number | null): boolean {
    const draggedId = dragFolderRef.current;
    if (draggedId === null) return false;
    const dragged = folders.find((f) => f.id === draggedId);
    if (!dragged || dragged.parent_id === targetId) return false;
    return canMoveFolder(folders, draggedId, targetId);
  }

  function renderFolderForm(parentId: number | null, depth: number) {
    return (
      <form
        onSubmit={handleCreateFolder}
        className="inline-folder-form"
        style={{ "--folder-depth": depth } as CSSProperties}
      >
        <input
          className="input"
          autoFocus
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          placeholder={t(parentId === null ? "studio.newFolderPlaceholder" : "studio.newSubfolderPlaceholder")}
          aria-label={t(parentId === null ? "studio.newFolderPlaceholder" : "studio.newSubfolderPlaceholder")}
          spellCheck={false}
          // Esc ya da dışarı tıklama vazgeçer; Enter oluşturur (R4.3)
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setNewFolderName("");
              setShowFolderInput(false);
            }
          }}
          onBlur={() => {
            setNewFolderName("");
            setShowFolderInput(false);
          }}
        />
      </form>
    );
  }

  function renderNode(node: FolderNode) {
    const { folder } = node;
    const hasChildren = node.children.length > 0;
    const open = expandedFolders.has(folder.id);
    const creatingHere = showFolderInput && !sidebarCollapsed && newFolderParentId === folder.id;
    const count = counts.get(folder.id) ?? 0;
    const isActive = view.kind === "folder" && view.folderId === folder.id;
    const isDropTarget = dropFolderId === folder.id;
    const folderTint = folderColorStyle(folder.color);
    return (
      <div key={folder.id} className="folder-node">
        <div
          title={`${folder.name} · ${t("studio.folderHint")}`}
          data-folder-id={folder.id}
          tabIndex={-1}
          style={{ "--folder-depth": node.depth } as CSSProperties}
          draggable={renamingFolderId !== folder.id && abbrFolderId !== folder.id}
          className={`nav-item folder-item ${isActive ? "is-active" : ""} ${isDropTarget ? "is-drop-target" : ""} ${flashFolderId === folder.id ? "is-flash" : ""}`}
          onDragStart={(e) => {
            dragFolderRef.current = folder.id;
            e.dataTransfer.setData(FOLDER_DRAG_TYPE, String(folder.id));
            e.dataTransfer.effectAllowed = "move";
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({
              kind: "folder",
              x: Math.min(e.clientX, window.innerWidth - 230),
              y: Math.min(e.clientY, window.innerHeight - 290),
              folder,
            });
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (dragFolderRef.current !== null) {
              // Klasör sürükleniyor: geçersiz hedefte vurgu ve etiket yok, imleç "olmaz" gösterir
              if (!folderDropAllowed(folder.id)) {
                e.dataTransfer.dropEffect = "none";
                setDragHint(null);
                clearHoverOpen();
                if (dropFolderId === folder.id) setDropFolderId(null);
                return;
              }
              e.dataTransfer.dropEffect = "move";
              setDragHint({
                x: e.clientX + 14,
                y: e.clientY + 16,
                text: t("studio.dragFolderInto", { name: folder.name }),
              });
              if (dropFolderId !== folder.id) setDropFolderId(folder.id);
              scheduleHoverOpen(node);
              return;
            }
            // Ctrl basılıysa kopyala, değilse taşı; Ctrl sürüklerken değişince etiket de değişir
            const copy = e.ctrlKey;
            e.dataTransfer.dropEffect = copy ? "copy" : "move";
            setDragHint({
              x: e.clientX + 14,
              y: e.clientY + 16,
              text: t(copy ? "studio.dragCopyTo" : "studio.dragMoveTo", {
                name: folder.name,
              }),
            });
            if (dropFolderId !== folder.id) {
              setDropFolderId(folder.id);
            }
            scheduleHoverOpen(node);
          }}
          onDragLeave={(e) => {
            setDragHint(null);
            // Satırın kendi alt öğeleri arasında geçiş gerçek bir ayrılma değildir
            if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
            clearHoverOpen();
            if (dropFolderId === folder.id) {
              setDropFolderId(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragHint(null);
            clearHoverOpen();
            const movedFolderId = Number(e.dataTransfer.getData(FOLDER_DRAG_TYPE));
            if (Number.isInteger(movedFolderId) && movedFolderId > 0) {
              dragFolderRef.current = movedFolderId;
              if (folderDropAllowed(folder.id)) {
                void handleFolderMove(movedFolderId, folder.id);
              } else {
                setDropFolderId(null);
              }
              return;
            }
            const ids = extractDraggedIds(e.dataTransfer);
            if (ids.length > 0) {
              void handleFolderDrop(folder.id, ids, e.ctrlKey);
            } else {
              setDropFolderId(null);
            }
          }}
        >
          {renamingFolderId === folder.id ? (
            <form
              className="inline-folder-form"
              style={{ flex: 1 }}
              onSubmit={(e) => {
                e.preventDefault();
                void handleUpdateFolder(folder.id, renameFolderDraft, null);
              }}
            >
              <input
                className="input"
                autoFocus
                value={renameFolderDraft}
                onChange={(e) => setRenameFolderDraft(e.target.value)}
                onBlur={() => setRenamingFolderId(null)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setRenamingFolderId(null);
                }}
                aria-label={t("studio.ctxRenameFolder")}
              />
            </form>
          ) : abbrFolderId === folder.id ? (
            <form
              className="inline-folder-form"
              style={{ flex: 1 }}
              onSubmit={(e) => {
                e.preventDefault();
                void handleSetFolderAbbr(folder.id, abbrFolderDraft);
              }}
            >
              <input
                ref={folderAbbrInputRef}
                className="input"
                autoFocus
                value={abbrFolderDraft}
                onChange={(e) => setAbbrFolderDraft(e.target.value)}
                onBlur={() => setAbbrFolderId(null)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setAbbrFolderId(null);
                }}
                placeholder={t("studio.folderAbbrPlaceholder")}
                aria-label={t("studio.folderAbbrPlaceholder")}
                spellCheck={false}
              />
            </form>
          ) : (
            <>
              {hasChildren ? (
                <button
                  type="button"
                  className={`folder-chevron ${open ? "is-open" : ""}`}
                  aria-expanded={open}
                  aria-label={`${t(open ? "studio.collapseFolder" : "studio.expandFolder")}: ${folder.name}`}
                  title={t(open ? "studio.collapseFolder" : "studio.expandFolder")}
                  onClick={() => toggleFolder(folder.id)}
                >
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M5.5 3L10.5 8L5.5 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              ) : (
                <span className="folder-chevron-spacer" aria-hidden="true" />
              )}
              <button
                type="button"
                className="folder-main-btn"
                onClick={() => setView({ kind: "folder", folderId: folder.id })}
              >
                <span className="nav-label">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 16 16"
                    fill="none"
                    className={folderTint.className}
                    style={folderTint.style}
                  >
                    <path
                      d="M2 4.5C2 3.7 2.7 3 3.5 3H6.4L7.7 4.5H12.5C13.3 4.5 14 5.2 14 6V11.5C14 12.3 13.3 13 12.5 13H3.5C2.7 13 2 12.3 2 11.5V4.5Z"
                      stroke="currentColor"
                      fill={folder.color ? "currentColor" : "none"}
                      fillOpacity={folder.color ? 0.22 : 0}
                      strokeWidth="1.4"
                    />
                  </svg>
                  <span className="nav-text">{folder.name}</span>
                  {folder.abbr && (
                    <span
                      className="abbr-chip folder-abbr-chip"
                      role="img"
                      title={t("studio.folderAbbrTip")}
                      aria-label={`${t("studio.folderAbbrTip")}: ${folder.abbr}`}
                    >
                      {folder.abbr}
                    </span>
                  )}
                </span>
                <span
                  key={flashFolderId === folder.id ? `bump-${flashSeq}` : "idle"}
                  className={`nav-count ${flashFolderId === folder.id ? "is-bump" : ""}`}
                >
                  {count}
                </span>
              </button>
              {!sidebarCollapsed && (
                <button
                  type="button"
                  className="folder-del-x"
                  title={t(hasChildren ? "studio.deleteFolderTip" : "studio.deleteFolder")}
                  aria-label={t(hasChildren ? "studio.deleteFolderTip" : "studio.deleteFolder")}
                  onClick={() => void handleDeleteFolder(folder.id)}
                >
                  ×
                </button>
              )}
            </>
          )}
        </div>
        {(hasChildren || creatingHere) && (
          <div className={`folder-children ${open ? "is-open" : ""}`} inert={!open}>
            <div className="folder-children-inner">
              {creatingHere && renderFolderForm(folder.id, node.depth + 1)}
              {node.children.map((child) => renderNode(child))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <aside className={`fluent-sidebar ${sidebarCollapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-scroll">
        <div className="sidebar-collapse-row">
          <button
            type="button"
            className="sidebar-toggle-btn"
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? t("studio.expandSidebar") : t("studio.collapseSidebar")}
            title={sidebarCollapsed ? t("studio.expandSidebar") : t("studio.collapseSidebar")}
            onClick={() => setSidebarCollapsed((c) => !c)}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3.5L5.5 8L10 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div className="sidebar-group">
          <button
            type="button"
            title={t("studio.viewRecent")}
            className={`nav-item ${view.kind === "recent" ? "is-active" : ""}`}
            onClick={() => setView({ kind: "recent" })}
          >
            <span className="nav-label">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
                <path d="M8 4.8V8.2L10.4 9.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <span className="nav-text">{t("studio.viewRecent")}</span>
            </span>
          </button>

          <button
            type="button"
            title={t("studio.viewClipboard")}
            className={`nav-item ${view.kind === "clipboard" ? "is-active" : ""}`}
            onClick={() => setView({ kind: "clipboard" })}
          >
            <span className="nav-label">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <rect x="4" y="3" width="8" height="10.5" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="M6 2.5H10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              <span className="nav-text">{t("studio.viewClipboard")}</span>
            </span>
            <span className="nav-count">{clipboardCount}</span>
          </button>
        </div>

        <div className="sidebar-group">
          {!sidebarCollapsed && (
            <div
              className={`sidebar-section-head ${dropRoot ? "is-drop-target" : ""}`}
              onDragOver={(e) => {
                // Klasör başlığa bırakılırsa en üst düzeye taşınır (R4.11)
                if (dragFolderRef.current === null) return;
                e.preventDefault();
                if (!folderDropAllowed(null)) {
                  e.dataTransfer.dropEffect = "none";
                  setDragHint(null);
                  if (dropRoot) setDropRoot(false);
                  return;
                }
                e.dataTransfer.dropEffect = "move";
                setDragHint({
                  x: e.clientX + 14,
                  y: e.clientY + 16,
                  text: t("studio.dragFolderToTop"),
                });
                if (!dropRoot) setDropRoot(true);
              }}
              onDragLeave={(e) => {
                if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
                setDragHint(null);
                setDropRoot(false);
              }}
              onDrop={(e) => {
                const movedFolderId = Number(e.dataTransfer.getData(FOLDER_DRAG_TYPE));
                setDropRoot(false);
                setDragHint(null);
                if (!Number.isInteger(movedFolderId) || movedFolderId <= 0) return;
                e.preventDefault();
                dragFolderRef.current = movedFolderId;
                if (folderDropAllowed(null)) void handleFolderMove(movedFolderId, null);
              }}
            >
              <span>{t("studio.foldersTitle")}</span>
              <button
                type="button"
                className="mini-icon-btn"
                title={t("tip.addFolder")}
                aria-label={t("tip.addFolder")}
                onClick={() =>
                  showFolderInput && newFolderParentId === null
                    ? setShowFolderInput(false)
                    : startNewFolder(null)
                }
              >
                +
              </button>
            </div>
          )}

          {showFolderInput && !sidebarCollapsed && newFolderParentId === null && renderFolderForm(null, 0)}

          <button
            type="button"
            title={t("studio.viewAll")}
            className={`nav-item ${view.kind === "all" ? "is-active" : ""}`}
            onClick={() => setView({ kind: "all" })}
          >
            <span className="nav-label">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <path d="M2 4.5C2 3.7 2.7 3 3.5 3H6.4L7.7 4.5H12.5C13.3 4.5 14 5.2 14 6V11.5C14 12.3 13.3 13 12.5 13H3.5C2.7 13 2 12.3 2 11.5V4.5Z" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              <span className="nav-text">{t("studio.viewAll")}</span>
            </span>
            <span className="nav-count">{activePhrases.length}</span>
          </button>

          {tree.map((node) => renderNode(node))}
        </div>

        <div className="sidebar-group">
          <button
            type="button"
            title={t("studio.trashDropHint")}
            className={`nav-item ${view.kind === "trash" ? "is-active" : ""} ${dropTrash ? "is-trash-drop-target" : ""}`}
            onClick={() => setView({ kind: "trash" })}
            onDragOver={(e) => {
              // Klasörler çöpe atılamaz (R4.11)
              if (dragFolderRef.current !== null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (!dropTrash) setDropTrash(true);
            }}
            onDragLeave={() => {
              if (dropTrash) setDropTrash(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const ids = extractDraggedIds(e.dataTransfer);
              if (ids.length > 0) {
                void handleBulkDelete(ids);
              } else {
                setDropTrash(false);
              }
            }}
          >
            <span className="nav-label">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <path d="M3 4.5H13M6 4.5V3H10V4.5M5 4.5V12.5H11V4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="nav-text">{t("studio.viewTrash")}</span>
            </span>
            <span className="nav-count">{trashCount}</span>
          </button>
        </div>
      </div>

      <div className="sidebar-footer">
        {!sidebarCollapsed ? (
          <button
            type="button"
            className={`weekly-summary-card ${view.kind === "stats" ? "is-active" : ""}`}
            title={t("tip.weeklyStats")}
            onClick={() => setView({ kind: "stats" })}
          >
            <span className="muted small">{t("studio.thisWeek")}</span>
            <strong>
              {weeklyBefore}
              <Odometer value={stats?.week_count ?? 0} />
              {weeklyAfter}
            </strong>
            <span className="muted small">
              {t("studio.weeklyMinutes", {
                minutes: Math.round(stats?.saved_minutes ?? 0),
              })}
            </span>
          </button>
        ) : (
          <button
            type="button"
            className={`nav-item ${view.kind === "stats" ? "is-active" : ""}`}
            title={t("tip.weeklyStats")}
            onClick={() => setView({ kind: "stats" })}
          >
            <span className="nav-label">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <path d="M3 13V9M8 13V5M13 13V2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
          </button>
        )}

        <button
          type="button"
          className="nav-item"
          title={t("tip.openHelp")}
          onClick={onOpenHelp}
        >
          <span className="nav-label">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
              <path d="M6.4 6.2C6.6 5.3 7.2 4.8 8 4.8C8.9 4.8 9.5 5.4 9.5 6.2C9.5 6.9 9 7.3 8.4 7.7C8 8 7.9 8.3 7.9 8.9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="8" cy="11.2" r="0.8" fill="currentColor" />
            </svg>
            <span className="nav-text">{t("studio.helpBtn")}</span>
          </span>
        </button>

        <button
          type="button"
          className="nav-item"
          title={t("tip.openSettings")}
          onClick={onOpenSettings}
        >
          <span className="nav-label">
            {/* Dişli çark (R4.4: eski ışınlı simge güneşe benziyordu) */}
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M6.9 1.8h2.2l.35 1.75 1.3.55 1.5-1 1.55 1.55-1 1.5.55 1.3 1.75.35v2.2l-1.75.35-.55 1.3 1 1.5-1.55 1.55-1.5-1-1.3.55-.35 1.75H6.9l-.35-1.75-1.3-.55-1.5 1-1.55-1.55 1-1.5-.55-1.3L1.8 9.1V6.9l1.75-.35.55-1.3-1-1.5 1.55-1.55 1.5 1 1.3-.55z"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span className="nav-text">{t("studio.settingsBtn")}</span>
          </span>
        </button>
      </div>
    </aside>
  );
}
