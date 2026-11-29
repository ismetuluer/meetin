import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { reportCaughtError } from "../errorReporting";
import { listen } from "@tauri-apps/api/event";
import { t, useLanguage } from "../i18n";
import { BulkAddModal } from "./BulkAddModal";
import { CommandPalette, type PaletteCommand } from "./CommandPalette";
import { CsvImportModal } from "./CsvImportModal";
import { HelpView } from "./HelpView";
import { OnboardingModal } from "./OnboardingModal";
import { SettingsView } from "./SettingsView";
import { EMPTY_SELECTION, pruneSelection, type ListSelection } from "./listSelection";
import { ExportDialog, type ExportFormat, type ExportRequest } from "./ExportDialog";
import { StudioBanners } from "./StudioBanners";
import { StudioContextMenu } from "./StudioContextMenu";
import { StudioEditor } from "./StudioEditor";
import { UnsavedChangesDialog } from "./UnsavedChangesDialog";
import { canMoveFolder, descendantFolderIds, phraseFolderIds } from "./folderTree";
import {
  INITIAL_FOCUS,
  focusInfoFromTarget,
  resolveDeleteTarget,
  resolveRenameTarget,
  shouldHandleGlobalKey,
  type FocusInfo,
} from "./keyboardTargets";
import { StudioPhraseList } from "./StudioPhraseList";
import { StudioSidebar, type DragHint } from "./StudioSidebar";
import { StudioTopbar } from "./StudioTopbar";
import { createExportFile, saveExportFile } from "./studioExport";
import {
  CASE_MODE_SYMBOLS,
  EMPTY_DRAFT,
  filterClipboardItems,
  filterDisplayedPhrases,
  loadUiPrefs,
  COLS_ANIMATION_MS,
  NARROW_SIDEBAR_PX,
  NOTICE_MS,
  UNDO_NOTICE_MS,
  rememberCustomColor,
  saveUiPrefs,
  viewTitle,
  type ContextMenuState,
  type PageMode,
  type SidebarView,
  type SortMode,
} from "./studioHelpers";
import { PanelSplitter } from "./PanelSplitter";
import {
  LIST_MAX_PX,
  LIST_MIN_PX,
  SIDEBAR_MAX_PX,
  SIDEBAR_MIN_PX,
  clampListWidth,
  clampSidebarWidth,
  resolveLayout,
} from "./panelLayout";
import { useStudioEditor } from "./useStudioEditor";
import { useStudioShortcuts } from "./useStudioShortcuts";
import { isAbbrConflictMessage } from "./microMotion";
import type {
  AppSettingsDto,
  CaseMode,
  CaseModeChange,
  CsvImportSummary,
  FolderDeleteSnapshot,
  FolderRecord,
  ImportedPhraseItem,
  PhraseRecord,
} from "./types";
import "./studio.css";
import "./moments.css";

/**
 * Uzman arayüzü kabuğu (R4.2): sayfa durumu ve klasör/liste işlemleri burada;
 * kitaplık verisi ile düzenleyici döngüsü `useStudioEditor`, görünüm parçaları `Studio*.tsx`.
 */
/** Bırakma vurgusunun süresi; studio.css `drop-flash` animasyonuyla aynı (R4.9) */
const DROP_FLASH_MS = 900;
const NO_IDS: number[] = [];

/** Kümeyi değiştirmeden bir kimliği ekleyip çıkaran kopya (açık klasörler, R4.11) */
function toggledSet(set: ReadonlySet<number>, id: number): Set<number> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Pano, İstatistik ve Çöp Kutusu orta ve sağ sütunu birlikte kullanır (R4.4) */
function isWideView(v: SidebarView): boolean {
  return v.kind === "clipboard" || v.kind === "stats" || v.kind === "trash";
}

export function StudioView() {
  const lang = useLanguage();
  useEffect(() => {
    // Bırakma ya da vazgeçme nerede biterse bitsin etiket ve hedef vurgusu kalmaz (R4.9)
    const clear = () => {
      setDragHint(null);
      setDropFolderId(null);
      dragFolderRef.current = null;
    };
    window.addEventListener("dragend", clear);
    window.addEventListener("drop", clear);
    return () => {
      window.removeEventListener("dragend", clear);
      window.removeEventListener("drop", clear);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);
  const initialPrefs = useMemo(() => loadUiPrefs(), []);
  /** Kullanıcının oluşturduğu klasör renkleri (en yenisi başta) */
  const [customColors, setCustomColors] = useState<string[]>(
    () => initialPrefs.customFolderColors ?? [],
  );
  const [pageMode, setPageMode] = useState<PageMode>("studio");
  const [settingsInitialSection, setSettingsInitialSection] = useState<
    "general" | "update"
  >("general");
  const [availableUpdateVersion, setAvailableUpdateVersion] = useState<
    string | null
  >(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    Boolean(initialPrefs.sidebarCollapsed),
  );
  /** Kullanıcının seçtiği sütun genişlikleri; undefined varsayılan (R4.10) */
  const [sidebarWidth, setSidebarWidth] = useState<number | undefined>(initialPrefs.sidebarWidth);
  const [listWidth, setListWidth] = useState<number | undefined>(initialPrefs.listWidth);
  /** Sağdaki ifade formu daraltılmış: liste boşalan yeri alır (R4.10) */
  const [editorCollapsed, setEditorCollapsed] = useState<boolean>(
    Boolean(initialPrefs.editorCollapsed),
  );
  const [windowWidth, setWindowWidth] = useState<number>(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  // Sütun genişliği geçişi yalnız bilinçli eylemlerde (form/kenar çubuğu daraltma, çift tık sıfırlama)
  // çalışır; pencere boyutlanırken ve sürüklerken sütunlar gecikmeden izler.
  const [animateCols, setAnimateCols] = useState(false);
  const layoutKey = `${sidebarCollapsed}|${editorCollapsed}`;
  const [seenLayoutKey, setSeenLayoutKey] = useState(layoutKey);
  if (seenLayoutKey !== layoutKey) {
    // Render sırasında ayarlanır: sınıf, değişen genişlikle aynı karede uygulanır
    setSeenLayoutKey(layoutKey);
    setAnimateCols(true);
  }
  useEffect(() => {
    if (!animateCols) return;
    const timer = window.setTimeout(() => setAnimateCols(false), COLS_ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [animateCols]);
  function resetWidth(setWidth: (px: undefined) => void) {
    setAnimateCols(true);
    setWidth(undefined);
  }
  const [view, setView] = useState<SidebarView>(initialPrefs.view ?? { kind: "all" });
  const [sortMode, setSortMode] = useState<SortMode>(initialPrefs.sortMode ?? "updated");
  const [query, setQuery] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  /** Yeni klasör hangi klasörün altına eklenecek; null = en üst (R4.11) */
  const [newFolderParentId, setNewFolderParentId] = useState<number | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<number>>(
    () => new Set(initialPrefs.expandedFolders ?? []),
  );
  /** Sürüklenen klasör: dragover sırasında veri okunamadığı için burada tutulur (R4.11) */
  const dragFolderRef = useRef<number | null>(null);
  const [showFolderInput, setShowFolderInput] = useState(false);
  const [dropFolderId, setDropFolderId] = useState<number | null>(null);
  const [dropTrash, setDropTrash] = useState(false);
  /** Sürüklerken imlecin yanındaki eylem etiketi (R4.9) */
  const [dragHint, setDragHint] = useState<DragHint | null>(null);
  /** Başarılı bırakmadan sonra kısa süre vurgulanan satırlar ve klasör (R4.9) */
  const [flash, setFlash] = useState<{ ids: number[]; folderId: number; seq: number } | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const [selection, setSelection] = useState<ListSelection>(EMPTY_SELECTION);
  const [swipedId, setSwipedId] = useState<number | null>(null);
  const [exportRequest, setExportRequest] = useState<ExportRequest | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<number | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState("");
  /** Klasör kısaltması satır içi kutusu (R4.12) */
  const [abbrFolderId, setAbbrFolderId] = useState<number | null>(null);
  const [abbrFolderDraft, setAbbrFolderDraft] = useState("");
  /** Klasör kısaltması çakışınca artar; satır içi kutu sallanır (R3.0g) */
  const [folderAbbrShake, setFolderAbbrShake] = useState(0);
  /** Delete ve F2 için son odaklanılan ya da tıklanan bölge (R4.12) */
  const focusRef = useRef<FocusInfo>(INITIAL_FOCUS);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const [csvImport, setCsvImport] = useState<{ file: File | null } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    items: ImportedPhraseItem[];
    filename: string;
  } | null>(null);
  const [showPalette, setShowPalette] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [userName, setUserName] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Bildirimdeki "Geri al" (R4.4 silme, R4.8 toplu harf uyumu): son işlemi geri çevirir */
  const [undoAction, setUndoAction] = useState<{
    text: string;
    run: () => Promise<void>;
  } | null>(null);
  /** "Geri al" yalnız kendi bildirimi görünürken sunulur */
  const activeUndo = undoAction && undoAction.text === notice ? undoAction : null;

  // Dar pencerede kenar çubuğu kendiliğinden daralır, genişleyince eski haline döner (R4.4)
  const sidebarCollapsedRef = useRef(sidebarCollapsed);
  const autoCollapsedRef = useRef(false);
  useEffect(() => {
    sidebarCollapsedRef.current = sidebarCollapsed;
  }, [sidebarCollapsed]);
  useEffect(() => {
    let wasNarrow: boolean | null = null;
    const apply = () => {
      const narrow = window.innerWidth < NARROW_SIDEBAR_PX;
      if (narrow === wasNarrow) return;
      wasNarrow = narrow;
      if (narrow && !sidebarCollapsedRef.current) {
        autoCollapsedRef.current = true;
        setSidebarCollapsed(true);
      } else if (!narrow && autoCollapsedRef.current) {
        autoCollapsedRef.current = false;
        setSidebarCollapsed(false);
      }
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);

  const editor = useStudioEditor({
    initialSelectedPhraseId: initialPrefs.selectedPhraseId,
    view,
    setPageMode,
    setSelection,
    setError,
    setNotice,
  });
  const {
    phrases,
    folders,
    clipboardItems,
    folderTrash,
    stats,
    status,
    setAbbrSuggestMode,
    draft,
    setDraft,
    setAppRules,
    setVersions,
    setEditorSessionId,
    setShowCaseMenu,
    autoSelectedRef,
    startEdit,
    loadAll,
    requestEdit,
    guardUnsaved,
  } = editor;

  // Ada'dan gelen "yeni taslak" olayı da kaydedilmemiş değişikliği sorar (en güncel koruyucu)
  const guardRef = useRef(guardUnsaved);
  useEffect(() => {
    guardRef.current = guardUnsaved;
  }, [guardUnsaved]);

  useEffect(() => {
    saveUiPrefs({
      // Kendiliğinden daralma kullanıcı tercihi sayılmaz
      sidebarCollapsed: sidebarCollapsed && !autoCollapsedRef.current,
      view,
      sortMode,
      selectedPhraseId: draft?.id ?? null,
      sidebarWidth,
      listWidth,
      editorCollapsed,
      expandedFolders: [...expandedFolders],
      customFolderColors: customColors,
    });
  }, [
    sidebarCollapsed,
    view,
    sortMode,
    draft?.id,
    sidebarWidth,
    listWidth,
    editorCollapsed,
    expandedFolders,
    customColors,
  ]);

  useEffect(() => {
    void loadAll();
    void invoke<AppSettingsDto>("get_app_settings")
      .then((s) => {
        setUserName(s.user_name);
        setAbbrSuggestMode(s.abbr_suggest_mode ?? "initials");
        if (!s.onboarding_done) {
          setShowOnboarding(true);
        }
      })
      .catch((err) => setError(t("error.generic", { message: String(err) })));
    void invoke<import("./types").UpdateCheckResult>("get_update_env_info")
      .then((u) => {
        if (u.update_available && u.latest_version) {
          setAvailableUpdateVersion(u.latest_version);
        }
      })
      // Güncelleme bilgisi yalnız bilgilendirme şeridi içindir; hata günlüğe yazılır
      .catch((err) => reportCaughtError("update-env-info", err));
    const unlistenUpdate = listen<string>("update-available", (ev) => {
      if (ev.payload) {
        setAvailableUpdateVersion(ev.payload);
      }
    });
    const unlistenStatus = listen<boolean>("engine-status-changed", () => {
      void loadAll();
    });
    const unlistenExpand = listen<string>("phrase-expanded", () => {
      void loadAll();
    });
    const unlistenRestored = listen<void>("library-restored", () => {
      setDraft(null);
      autoSelectedRef.current = false;
      void loadAll();
    });
    const unlistenDraft = listen<{
      abbr: string;
      content: string;
      description: string;
    }>("studio-new-draft", (ev) => {
      guardRef.current(() => {
        setPageMode("studio");
        setView((v) => (isWideView(v) ? { kind: "all" } : v));
        setError(null);
        setNotice(null);
        setAppRules([]);
        setVersions([]);
        setEditorSessionId((n) => n + 1);
        setDraft({
          ...EMPTY_DRAFT,
          abbr: ev.payload.abbr,
          content: ev.payload.content,
          description: ev.payload.description,
        });
      });
    });

    return () => {
      void unlistenUpdate.then((f) => f());
      void unlistenStatus.then((f) => f());
      void unlistenExpand.then((f) => f());
      void unlistenRestored.then((f) => f());
      void unlistenDraft.then((f) => f());
    };
  }, [
    loadAll,
    autoSelectedRef,
    setAbbrSuggestMode,
    setAppRules,
    setDraft,
    setEditorSessionId,
    setVersions,
  ]);

  const activePhrases = useMemo(
    () => phrases.filter((p) => p.deleted_at === null),
    [phrases],
  );
  const trashPhrases = useMemo(
    () => phrases.filter((p) => p.deleted_at !== null),
    [phrases],
  );

  const selectedPhrase = useMemo(
    () =>
      draft?.id !== null && draft?.id !== undefined
        ? phrases.find((p) => p.id === draft.id) ?? null
        : null,
    [phrases, draft],
  );

  const displayedPhrases = useMemo(
    () => filterDisplayedPhrases(activePhrases, trashPhrases, view, query, sortMode, folders),
    [activePhrases, trashPhrases, view, query, sortMode, folders],
  );

  const displayedOrder = useMemo(() => displayedPhrases.map((p) => p.id), [displayedPhrases]);

  // Filtre, görünüm ya da silme sonrası görünmeyen satırlar seçimden düşer
  useEffect(() => {
    setSelection((prev) => pruneSelection(prev, displayedOrder));
  }, [displayedOrder]);

  useEffect(() => {
    if (!notice) return;
    // "Geri al" içeren bildirim daha uzun kalır
    const timer = window.setTimeout(
      () => {
        setNotice(null);
        setUndoAction(null);
      },
      activeUndo ? UNDO_NOTICE_MS : NOTICE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [notice, activeUndo]);

  // Pano, istatistik ve çöp kutusu düzenleyici sütununu da kullanır; boş sağ panel kalmaz (R4.4)
  const wideView = isWideView(view);
  /** Geniş görünümlerde düzenleyici görünmez; kaydedilmemiş değişiklik varsa önce sorulur (R4.4) */
  const selectView = useCallback((next: SidebarView) => {
    if (isWideView(next)) guardRef.current(() => setView(next));
    else setView(next);
  }, []);
  /** Yeni taslak: geniş görünümdeyken (düzenleyici gizli) ifade listesine dönülür (R4.4) */
  const leaveWideView = useCallback(() => {
    setView((v) => (isWideView(v) ? { kind: "all" } : v));
  }, []);
  const { openNewDraft: editorOpenNewDraft } = editor;
  const requestNewDraftVisible = useCallback(
    (prefillContent = "", prefillHtml: string | null = null) => {
      guardRef.current(() => {
        setEditorCollapsed(false);
        leaveWideView();
        editorOpenNewDraft(prefillContent, prefillHtml);
      });
    },
    [editorOpenNewDraft, leaveWideView],
  );

  /** Bir ifade açılırken daraltılmış form kendiliğinden açılır (R4.10) */
  const requestEditVisible = useCallback(
    (p: PhraseRecord) => {
      setEditorCollapsed(false);
      requestEdit(p);
    },
    [requestEdit],
  );

  const layout = resolveLayout({
    windowWidth,
    sidebarCollapsed,
    sidebarWidth,
    listWidth,
    editorCollapsed,
    wideView,
    narrow: windowWidth < NARROW_SIDEBAR_PX,
  });

  const listSelectable =
    view.kind !== "clipboard" && view.kind !== "stats" && view.kind !== "trash";

  const showCaseMenu = editor.showCaseMenu;
  const closeMenus = useCallback(() => {
    const anyOpen = showMoreMenu || showCaseMenu || contextMenu !== null;
    if (anyOpen) {
      setShowMoreMenu(false);
      setShowCaseMenu(false);
      setContextMenu(null);
    }
    return anyOpen;
  }, [showMoreMenu, showCaseMenu, contextMenu, setShowCaseMenu]);

  useStudioShortcuts({
    pageMode,
    showPalette,
    showOnboarding,
    listSelectable,
    displayedOrder,
    selection,
    setShowPalette,
    setPageMode,
    setSelection,
    closeMenus,
  });

  // Delete: odaktaki klasörü ya da seçili ifadeleri siler; F2: klasörü adlandırır; Ctrl+Z: son
  // silmeyi geri alır. Yazı alanlarında ve açık pencerelerde çalışmaz (R4.12).
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandlerRef.current = (e) => {
      if (e.repeat || e.defaultPrevented || !shouldHandleGlobalKey(e.target)) return;
      const modalOpen =
        showPalette ||
        showOnboarding ||
        exportRequest !== null ||
        csvImport !== null ||
        showBulkModal ||
        importPreview !== null ||
        editor.pendingDiscard !== null;
      if (pageMode !== "studio" || modalOpen) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (!activeUndo) return;
        e.preventDefault();
        void handleUndo();
      } else if (e.key === "F2") {
        const id = resolveRenameTarget(focusRef.current);
        const folder = id === null ? undefined : folders.find((f) => f.id === id);
        if (!folder) return;
        e.preventDefault();
        setRenamingFolderId(folder.id);
        setRenameFolderDraft(folder.name);
      } else if (e.key === "Delete") {
        const target = resolveDeleteTarget(
          focusRef.current,
          selection.ids,
          draft?.id ?? null,
          listSelectable,
        );
        if (!target) return;
        e.preventDefault();
        if (target.kind === "folder") {
          void handleDeleteFolder(target.id);
        } else if (draft?.id != null && editor.isDirty && target.ids.includes(draft.id)) {
          guardRef.current(() => void handleBulkDelete(target.ids));
        } else {
          void handleBulkDelete(target.ids);
        }
      }
    };
  });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredClipboard = useMemo(
    () => filterClipboardItems(clipboardItems, query),
    [clipboardItems, query],
  );

  async function handleTogglePause() {
    try {
      const paused = await invoke<boolean>("toggle_pause");
      await loadAll();
      // Duraklatma fark edilmeden kalmasın (R4.4)
      setNotice(paused ? t("status.pausedNotice") : t("status.resumedNotice"));
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  function expandFolder(id: number) {
    setExpandedFolders((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }

  function toggleFolder(id: number) {
    setExpandedFolders((prev) => toggledSet(prev, id));
  }

  /** Satır içi ad kutusunu açar; parentId null ise en üst düzeye klasör eklenir (R4.11) */
  function startNewFolder(parentId: number | null) {
    setNewFolderName("");
    setNewFolderParentId(parentId);
    setShowFolderInput(true);
    if (parentId !== null) expandFolder(parentId);
  }

  async function handleCreateFolder(e: FormEvent) {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const created = await invoke<FolderRecord>("create_folder", {
        name: trimmed,
        parentId: newFolderParentId,
        color: null,
      });
      setNewFolderName("");
      setShowFolderInput(false);
      if (newFolderParentId !== null) expandFolder(newFolderParentId);
      setNewFolderParentId(null);
      setView({ kind: "folder", folderId: created.id });
      await loadAll();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /**
   * Klasörü alt klasörleriyle siler; bildirimdeki "Geri al" ve Ctrl+Z geri getirir (R4.12).
   * Açık ifadede kaydedilmemiş değişiklik varsa önce sorulur: ifade çöpe gidebilir.
   */
  function handleDeleteFolder(id: number) {
    if (editor.isDirty) guardRef.current(() => void deleteFolderNow(id));
    else void deleteFolderNow(id);
  }

  async function deleteFolderNow(id: number) {
    setError(null);
    const subtree = descendantFolderIds(folders, id);
    try {
      const snapshot = await invoke<FolderDeleteSnapshot>("delete_folder", { id });
      if (view.kind === "folder" && subtree.has(view.folderId)) {
        setView({ kind: "all" });
      }
      setExpandedFolders((prev) => new Set([...prev].filter((fid) => !subtree.has(fid))));
      if (draft?.id != null && snapshot.trashed.includes(draft.id)) setDraft(null);
      await loadAll();
      const count = snapshot.trashed.length;
      const text = count > 0 ? t("studio.folderDeletedTrash", { count }) : t("studio.folderDeleted");
      setUndoAction({
        text,
        run: async () => {
          await invoke("restore_folder_from_trash", { trashId: snapshot.trash_id });
          await loadAll();
          setNotice(t("studio.folderRestored"));
        },
      });
      setNotice(text);
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Klasör kısaltmasını atar; boş değer kaldırır (R4.12) */
  async function handleSetFolderAbbr(id: number, abbr: string) {
    setError(null);
    const value = abbr.trim();
    try {
      await invoke<FolderRecord>("set_folder_abbr", { id, abbr: value === "" ? null : value });
      setAbbrFolderId(null);
      setAbbrFolderDraft("");
      await loadAll();
      setNotice(t(value === "" ? "studio.folderAbbrCleared" : "studio.folderAbbrSaved"));
    } catch (err) {
      if (isAbbrConflictMessage(String(err))) setFolderAbbrShake((n) => n + 1);
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Klasörü başka klasörün altına (null: en üste) taşır (R4.11) */
  async function handleFolderMove(folderId: number, parentId: number | null) {
    setDropFolderId(null);
    setDragHint(null);
    dragFolderRef.current = null;
    setError(null);
    if (!canMoveFolder(folders, folderId, parentId)) {
      setError(t("studio.folderMoveInvalid"));
      return;
    }
    try {
      await invoke("move_folder", { id: folderId, parentId });
      if (parentId !== null) expandFolder(parentId);
      await loadAll();
      flashDrop([], folderId);
      setNotice(t("studio.folderMoved"));
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Bırakılan satırlar ve klasör kısa süre vurgulanır (R4.9) */
  function flashDrop(ids: number[], folderId: number) {
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    setFlash((f) => ({ ids, folderId, seq: (f?.seq ?? 0) + 1 }));
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setFlash(null);
    }, DROP_FLASH_MS);
  }

  /** Klasör görünümünde ifade alt klasörde olabilir; taşınırken çıkarılacak klasör odur */
  function sourceFolderFor(phraseId: number): number | null {
    if (view.kind !== "folder") return null;
    const phrase = activePhrases.find((p) => p.id === phraseId);
    if (!phrase) return view.folderId;
    const inView = descendantFolderIds(folders, view.folderId);
    const own = phraseFolderIds(phrase).filter((id) => inView.has(id));
    return own.includes(view.folderId) ? view.folderId : (own[0] ?? view.folderId);
  }

  async function handleFolderDrop(folderId: number, ids: number[], copy: boolean) {
    setDropFolderId(null);
    setDragHint(null);
    setError(null);
    try {
      for (const phraseId of ids) {
        const updated = await invoke<PhraseRecord>("move_phrase_folder", {
          phraseId,
          targetFolderId: folderId,
          sourceFolderId: sourceFolderFor(phraseId),
          copy,
        });
        if (draft?.id === updated.id) {
          if (editor.isDirty) {
            // Kaydedilmemiş değişiklik korunur; yalnız klasör alanı güncellenir (R4.3)
            setDraft((d) =>
              d
                ? { ...d, folder_id: updated.folder_id, folder_ids: updated.folder_ids ?? [] }
                : d,
            );
          } else {
            startEdit(updated);
          }
        }
      }
      await loadAll();
      flashDrop(ids, folderId);
      setNotice(copy ? t("studio.copiedToFolder") : t("studio.movedToFolder"));
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  async function handleBulkDelete(ids: number[]) {
    setDropTrash(false);
    setSwipedId(null);
    setError(null);
    try {
      for (const id of ids) {
        await invoke("delete_phrase", { id });
        if (draft?.id === id) {
          setDraft(null);
        }
      }
      setSelection((prev) => ({ ...prev, ids: prev.ids.filter((id) => !ids.includes(id)) }));
      await loadAll();
      const text = t("studio.deletedNotice", { count: ids.length });
      setUndoAction({ text, run: () => restorePhrases(ids) });
      setNotice(text);
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Seçilen biçimde dosyayı oluşturup "Farklı kaydet" ile kaydeder (R3.4, R4.14). */
  async function runExport(request: ExportRequest, format: ExportFormat) {
    setError(null);
    try {
      const { blob, fileName } = await createExportFile(request, format);
      const savedPath = await saveExportFile(blob, fileName);
      if (savedPath === null) return; // Vazgeçildi: pencere açık kalır
      setExportRequest(null);
      setNotice(t("export.done", { file: savedPath }));
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  function openExport(request: ExportRequest) {
    setShowMoreMenu(false);
    setContextMenu(null);
    setExportRequest(request);
  }

  async function handleUpdateFolder(
    id: number,
    name: string | null,
    color: string | null,
  ) {
    setError(null);
    try {
      await invoke("update_folder", { id, name, color });
      setRenamingFolderId(null);
      setRenameFolderDraft("");
      await loadAll();
      setNotice(
        name !== null ? t("studio.folderRenamed") : t("studio.folderColorUpdated"),
      );
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  async function handleSoftDelete(id: number) {
    setError(null);
    try {
      await invoke("delete_phrase", { id });
      if (draft?.id === id) {
        setDraft(null);
      }
      await loadAll();
      const text = t("studio.deletedNotice", { count: 1 });
      setUndoAction({ text, run: () => restorePhrases([id]) });
      setNotice(text);
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  function openImport() {
    setShowMoreMenu(false);
    importInputRef.current?.click();
  }

  /** Tek içe aktarma girişi (R4.4): CSV sütun eşleme penceresine, diğerleri önizlemeye gider. */
  async function handleImportFile(file: File) {
    setError(null);
    if (file.name.toLowerCase().endsWith(".csv")) {
      setCsvImport({ file });
      return;
    }
    try {
      const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
      const items = await invoke<ImportedPhraseItem[]>("parse_import_file_cmd", {
        filename: file.name,
        bytes,
      });
      setImportPreview({ items, filename: file.name });
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Bildirimdeki "Geri al": son işlemi geri çevirir. */
  async function handleUndo() {
    const action = activeUndo;
    setUndoAction(null);
    setNotice(null);
    if (!action) return;
    try {
      await action.run();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Silinenleri çöp kutusundan geri getirir ("Geri al", R4.4). */
  async function restorePhrases(ids: number[]) {
    for (const id of ids) {
      await invoke("restore_phrase", { id });
    }
    await loadAll();
    setNotice(t("studio.restoredNotice", { count: ids.length }));
  }

  /** Açık düzenleyicideki ifadenin harf uyumunu toplu değişiklikle eşitler; kaydedilmemiş
   *  değişiklik varsa yalnız bu alan güncellenir (klasör taşımadaki kural, R4.3). */
  function syncDraftCaseModes(changes: CaseModeChange[]) {
    const own = draft?.id != null ? changes.find((c) => c.id === draft.id) : undefined;
    if (!own) return;
    if (editor.isDirty) {
      setDraft((d) => (d ? { ...d, case_mode: own.case_mode } : d));
      return;
    }
    const p = phrases.find((x) => x.id === own.id);
    if (p) startEdit({ ...p, case_mode: own.case_mode });
  }

  /** Seçili ifadelerin harf uyumunu topluca değiştirir; bildirimde "Geri al" (R4.8). */
  async function handleBulkCaseMode(ids: number[], mode: CaseMode) {
    setError(null);
    try {
      const changes: CaseModeChange[] = ids.map((id) => ({ id, case_mode: mode }));
      const previous = await invoke<CaseModeChange[]>("set_phrases_case_mode", { changes });
      syncDraftCaseModes(changes);
      await loadAll();
      const text = t("studio.caseModeBulkDone", {
        count: ids.length,
        mode: t(CASE_MODE_SYMBOLS[mode].labelKey),
      });
      setUndoAction({
        text,
        run: async () => {
          await invoke<CaseModeChange[]>("set_phrases_case_mode", { changes: previous });
          syncDraftCaseModes(previous);
          await loadAll();
          setNotice(t("studio.caseModeBulkUndone", { count: previous.length }));
        },
      });
      setNotice(text);
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  async function handleNewFromClipboard() {
    setError(null);
    try {
      const clip = await invoke<string>("read_clipboard_text");
      requestNewDraftVisible(clip);
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  function openSettings() {
    // Ayarlar her zaman Genel ile açılır (R4.4, Saul kararı)
    setSettingsInitialSection("general");
    setPageMode("settings");
  }

  const paletteCommands: PaletteCommand[] = useMemo(
    () => [
      {
        id: "cmd-new",
        label: t("palette.actionNew"),
        onRun: () => requestNewDraftVisible(),
      },
      {
        id: "cmd-bulk",
        label: t("palette.actionBulk"),
        onRun: () => setShowBulkModal(true),
      },
      {
        id: "cmd-clipboard",
        label: t("palette.actionClipboard"),
        onRun: () => {
          setPageMode("studio");
          selectView({ kind: "clipboard" });
        },
      },
      {
        id: "cmd-stats",
        label: t("palette.actionStats"),
        onRun: () => {
          setPageMode("studio");
          selectView({ kind: "stats" });
        },
      },
      // İçe ve dışa aktarma paletten de açılır (R4.4); işlevler yalnız ayarlayıcı ve ref kullanır
      {
        id: "cmd-import",
        label: t("import.menuEntry"),
        onRun: () => openImport(),
      },
      {
        id: "cmd-export",
        label: t("export.menuEntry"),
        onRun: () => openExport({ scope: "library" }),
      },
      {
        id: "cmd-settings",
        label: t("studio.settingsBtn"),
        onRun: () => {
          setSettingsInitialSection("general");
          setPageMode("settings");
        },
      },
      {
        id: "cmd-help",
        label: t("palette.actionHelp"),
        hint: "F1",
        onRun: () => setPageMode("help"),
      },
      {
        id: "cmd-pause",
        label: t("palette.actionTogglePause"),
        onRun: () => void handleTogglePause(),
      },
    ],
    [lang, requestNewDraftVisible],
  );

  function handleImportDone(summary: CsvImportSummary) {
    setShowBulkModal(false);
    setImportPreview(null);
    setNotice(
      t("csv.doneText", {
        imported: summary.imported,
        overwritten: summary.overwritten,
        renamed: summary.renamed,
        skipped: summary.skipped,
      }),
    );
    void loadAll();
  }

  const centerTitle = useMemo(() => viewTitle(view, folders), [lang, view, folders]);

  return (
    <div
      className="fluent-shell"
      onClick={() => {
        setShowMoreMenu(false);
        setShowCaseMenu(false);
        setContextMenu(null);
        setSwipedId(null);
      }}
    >
      <StudioTopbar
        pageMode={pageMode}
        status={status}
        showMoreMenu={showMoreMenu}
        setShowMoreMenu={setShowMoreMenu}
        setPageMode={setPageMode}
        setShowPalette={setShowPalette}
        setShowBulkModal={setShowBulkModal}
        onOpenImport={openImport}
        onTogglePause={handleTogglePause}
        onNewFromClipboard={handleNewFromClipboard}
        onOpenLibraryExport={() => openExport({ scope: "library" })}
      />

      <StudioBanners
        error={error}
        notice={notice}
        onUndo={activeUndo ? () => void handleUndo() : undefined}
        availableUpdateVersion={availableUpdateVersion}
        showUpdateBanner={pageMode !== "settings"}
        onDismissError={() => setError(null)}
        onOpenUpdate={() => {
          setSettingsInitialSection("update");
          setPageMode("settings");
        }}
        onDismissUpdate={() => setAvailableUpdateVersion(null)}
      />

      {pageMode === "settings" ? (
        <SettingsView
          status={status}
          initialSection={settingsInitialSection}
          onRefresh={() => void loadAll()}
          onOpenExport={() => openExport({ scope: "library" })}
          onReplayOnboarding={() => setShowOnboarding(true)}
        />
      ) : pageMode === "help" ? (
        <HelpView
          onOpenSettings={openSettings}
          onReplayOnboarding={() => setShowOnboarding(true)}
          onCreatePhrase={() => requestNewDraftVisible()}
        />
      ) : (
        <div
          onFocusCapture={(e) => {
            focusRef.current = focusInfoFromTarget(e.target) ?? focusRef.current;
          }}
          onMouseDownCapture={(e) => {
            focusRef.current = focusInfoFromTarget(e.target) ?? focusRef.current;
          }}
          className={`fluent-workspace ${sidebarCollapsed ? "is-sidebar-collapsed" : ""} ${wideView ? "is-wide-view" : ""} ${editorCollapsed ? "is-editor-collapsed" : ""} ${animateCols ? "is-animating-cols" : ""}`}
          style={
            {
              "--col-sidebar": `${layout.sidebarPx}px`,
              "--col-list": `${layout.listPx}px`,
            } as CSSProperties
          }
        >
          <StudioSidebar
            sidebarCollapsed={sidebarCollapsed}
            setSidebarCollapsed={setSidebarCollapsed}
            view={view}
            setView={selectView}
            folders={folders}
            activePhrases={activePhrases}
            trashCount={trashPhrases.length + folderTrash.length}
            clipboardCount={clipboardItems.length}
            stats={stats}
            showFolderInput={showFolderInput}
            setShowFolderInput={setShowFolderInput}
            newFolderParentId={newFolderParentId}
            startNewFolder={startNewFolder}
            expandedFolders={expandedFolders}
            toggleFolder={toggleFolder}
            expandFolder={expandFolder}
            dragFolderRef={dragFolderRef}
            handleFolderMove={handleFolderMove}
            newFolderName={newFolderName}
            setNewFolderName={setNewFolderName}
            dropFolderId={dropFolderId}
            setDropFolderId={setDropFolderId}
            setDragHint={setDragHint}
            flashFolderId={flash?.folderId ?? null}
            flashSeq={flash?.seq ?? 0}
            folderAbbrShake={folderAbbrShake}
            dropTrash={dropTrash}
            setDropTrash={setDropTrash}
            renamingFolderId={renamingFolderId}
            setRenamingFolderId={setRenamingFolderId}
            renameFolderDraft={renameFolderDraft}
            setRenameFolderDraft={setRenameFolderDraft}
            abbrFolderId={abbrFolderId}
            setAbbrFolderId={setAbbrFolderId}
            abbrFolderDraft={abbrFolderDraft}
            setAbbrFolderDraft={setAbbrFolderDraft}
            handleSetFolderAbbr={handleSetFolderAbbr}
            setContextMenu={setContextMenu}
            handleCreateFolder={handleCreateFolder}
            handleFolderDrop={handleFolderDrop}
            handleBulkDelete={handleBulkDelete}
            handleUpdateFolder={handleUpdateFolder}
            handleDeleteFolder={handleDeleteFolder}
            onOpenHelp={() => setPageMode("help")}
            onOpenSettings={openSettings}
          />

          <StudioPhraseList
            view={view}
            centerTitle={centerTitle}
            trashCount={trashPhrases.length + folderTrash.length}
            clipboardCount={clipboardItems.length}
            displayedPhrases={displayedPhrases}
            displayedOrder={displayedOrder}
            filteredClipboard={filteredClipboard}
            stats={stats}
            selection={selection}
            setSelection={setSelection}
            flashIds={flash?.ids ?? NO_IDS}
            query={query}
            setQuery={setQuery}
            sortMode={sortMode}
            setSortMode={setSortMode}
            swipedId={swipedId}
            setSwipedId={setSwipedId}
            openDraftId={draft?.id ?? null}
            startEdit={requestEditVisible}
            openNewDraft={requestNewDraftVisible}
            showEditorToggle={!wideView}
            editorCollapsed={editorCollapsed}
            onToggleEditor={() => setEditorCollapsed((c) => !c)}
            onConvertClipboard={(content, html) =>
              guardUnsaved(() => {
                setEditorCollapsed(false);
                setView({ kind: "all" });
                editor.openNewDraft(content, html);
              })
            }
            setContextMenu={setContextMenu}
            handleSoftDelete={handleSoftDelete}
            folderTrash={folderTrash}
            loadAll={loadAll}
            setError={setError}
            setNotice={setNotice}
          />

          {layout.canResizeSidebar && (
            <PanelSplitter
              label={t("studio.resizeSidebar")}
              value={layout.sidebarPx}
              left={layout.sidebarPx}
              min={SIDEBAR_MIN_PX}
              max={SIDEBAR_MAX_PX}
              onChange={(px) => setSidebarWidth(clampSidebarWidth(px, windowWidth))}
              onReset={() => resetWidth(setSidebarWidth)}
            />
          )}
          {layout.canResizeList && (
            <PanelSplitter
              label={t("studio.resizeList")}
              value={layout.listBasePx}
              left={layout.sidebarPx + layout.listBasePx}
              min={LIST_MIN_PX}
              max={LIST_MAX_PX}
              onChange={(px) => setListWidth(clampListWidth(px, windowWidth, layout.sidebarPx))}
              onReset={() => resetWidth(setListWidth)}
            />
          )}

          {!wideView && (
            <StudioEditor
              editor={editor}
              selectedPhrase={selectedPhrase}
              handleSoftDelete={handleSoftDelete}
              setError={setError}
              setNotice={setNotice}
            />
          )}
        </div>
      )}

      {editor.pendingDiscard && (
        <UnsavedChangesDialog
          saving={editor.saving}
          onChoose={(choice) => void editor.resolvePendingDiscard(choice)}
        />
      )}

      <input
        ref={importInputRef}
        type="file"
        accept=".csv,.mee,.meetin,.ahk,.txt,.json"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleImportFile(file);
        }}
      />

      {csvImport && (
        <CsvImportModal
          initialFile={csvImport.file}
          onClose={() => setCsvImport(null)}
          onImported={() => void loadAll()}
        />
      )}

      {(showBulkModal || importPreview) && (
        <BulkAddModal
          folders={folders}
          initialItems={importPreview?.items}
          sourceTitle={importPreview?.filename}
          onClose={() => {
            setShowBulkModal(false);
            setImportPreview(null);
          }}
          onDone={handleImportDone}
        />
      )}

      {showPalette && (
        <CommandPalette
          phrases={phrases}
          commands={paletteCommands}
          onSelectPhrase={(p) => {
            setPageMode("studio");
            setView({ kind: "all" });
            requestEditVisible(p);
          }}
          onClose={() => setShowPalette(false)}
        />
      )}

      {showOnboarding && (
        <OnboardingModal
          initialName={userName}
          phraseCount={activePhrases.length}
          usageTotal={stats?.total_count ?? null}
          folderCount={folders.length}
          onFinish={() => {
            setShowOnboarding(false);
            void loadAll();
          }}
        />
      )}

      {exportRequest && (
        <ExportDialog
          request={exportRequest}
          libraryCount={activePhrases.length}
          onExport={(format) => runExport(exportRequest, format)}
          onClose={() => setExportRequest(null)}
        />
      )}

      {dragHint && (
        <div
          className="drag-action-label"
          style={{ left: dragHint.x, top: dragHint.y }}
          role="presentation"
        >
          {dragHint.text}
        </div>
      )}

      {contextMenu && (
        <StudioContextMenu
          contextMenu={contextMenu}
          setContextMenu={setContextMenu}
          view={view}
          phrases={phrases}
          activePhrases={activePhrases}
          folders={folders}
          startEdit={requestEditVisible}
          openExport={openExport}
          handleFolderDrop={handleFolderDrop}
          handleBulkDelete={handleBulkDelete}
          handleBulkCaseMode={handleBulkCaseMode}
          handleUpdateFolder={handleUpdateFolder}
          customColors={customColors}
          rememberCustomColor={(hex) => setCustomColors((prev) => rememberCustomColor(prev, hex))}
          handleDeleteFolder={handleDeleteFolder}
          setRenamingFolderId={setRenamingFolderId}
          setRenameFolderDraft={setRenameFolderDraft}
          setAbbrFolderId={setAbbrFolderId}
          setAbbrFolderDraft={setAbbrFolderDraft}
          startNewFolder={startNewFolder}
          loadAll={loadAll}
          setError={setError}
        />
      )}
    </div>
  );
}
