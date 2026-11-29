import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";
import { isAbbrConflictMessage } from "./microMotion";
import { suggestAbbreviation } from "../island/abbrSuggest";
import { EMPTY_SELECTION, type ListSelection } from "./listSelection";
import { uniqueCopyAbbr } from "./phraseCopy";
import {
  deriveAutoDescription,
  EMPTY_DRAFT,
  type EditorDraft,
  type PageMode,
  type SidebarView,
} from "./studioHelpers";
import type {
  AbbrSuggestMode,
  AppRule,
  ClipboardHistoryRecord,
  FolderTrashItem,
  EngineStatus,
  FolderRecord,
  PhraseRecord,
  PhraseVersionRecord,
  RunningAppInfo,
  UsageStats,
} from "./types";

interface StudioEditorOptions {
  initialSelectedPhraseId: number | null | undefined;
  view: SidebarView;
  setPageMode: Dispatch<SetStateAction<PageMode>>;
  setSelection: Dispatch<SetStateAction<ListSelection>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
}

/** Kaydedilmemiş değişiklik varken başka işe geçmek isteyince sorulan soru (R4.3). */
export interface PendingDiscard {
  run: () => void;
}

/** Kayıt hatası alanın altında gösterilir; düzen kaymaz (R4.3). */
export interface FieldErrors {
  abbr?: string;
  content?: string;
}

/** Sunucunun "Geçersiz veri: Bu kısaltma zaten mevcut: X" iletisinden çakışan kısaltmayı çıkarır. */
export function duplicateAbbrFromError(message: string): string | null {
  const m = /kısaltma zaten mevcut:\s*(.+)$/i.exec(message);
  return m ? m[1].trim() : null;
}

/**
 * Kitaplık verisi ve düzenleyici döngüsü tek yerde (R4.2): yükleme, düzenlemeye başlama,
 * yeni taslak ve kaydetme. Otomatik kayıt yok (R4.3, Saul kararı): değişiklik yalnız
 * Kaydet (Ctrl+S) ile yazılır; kaydedilmemiş değişiklikle başka işe geçilirken sorulur.
 */
export function useStudioEditor({
  initialSelectedPhraseId,
  view,
  setPageMode,
  setSelection,
  setError,
  setNotice,
}: StudioEditorOptions) {
  const [phrases, setPhrases] = useState<PhraseRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [clipboardItems, setClipboardItems] = useState<ClipboardHistoryRecord[]>([]);
  const [folderTrash, setFolderTrash] = useState<FolderTrashItem[]>([]);
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [abbrSuggestMode, setAbbrSuggestMode] = useState<AbbrSuggestMode>("initials");

  /** "Yeni ifade" ile açılan form: Kaydet sonrası boşalır, sıradaki ifade yazılır (R3.1a) */
  const newPhraseSessionRef = useRef(false);

  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [descriptionManual, setDescriptionManual] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  /** Kısaltma çakışmasında artar; kısaltma kutusu sallanır (R3.0g) */
  const [abbrShake, setAbbrShake] = useState(0);
  /** Açık Kaydet başarısı sayacı: "Kaydedildi" rozetini (tada) tetikler; açılışta tetiklemez */
  const [savedTick, setSavedTick] = useState(0);
  /** Başarılı çoğaltma sayacı: çoğaltma düğmesi kısa süre tike döner */
  const [duplicatedTick, setDuplicatedTick] = useState(0);
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null);
  const [saving, setSaving] = useState(false);
  const [appRules, setAppRules] = useState<AppRule[]>([]);
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [newRuleProc, setNewRuleProc] = useState("");
  const [newRuleKind, setNewRuleKind] = useState<AppRule["kind"]>("only");
  const [showRuleAdd, setShowRuleAdd] = useState(false);
  const [showCaseMenu, setShowCaseMenu] = useState(false);

  const [versions, setVersions] = useState<PhraseVersionRecord[]>([]);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [editorSessionId, setEditorSessionId] = useState(0);

  const autoSelectedRef = useRef(false);
  const lastSavedSnapshotRef = useRef<string>("");
  const savingInFlightRef = useRef(false);

  const draftSnapshot = useCallback((d: EditorDraft) => {
    return JSON.stringify({
      id: d.id,
      abbr: d.abbr.trim(),
      content: d.content,
      content_html: d.content_html,
      description: d.description.trim(),
      folder_ids: d.folder_ids,
      case_mode: d.case_mode,
      shortcut: d.shortcut.trim(),
      enabled: d.enabled,
      tags: d.tags,
    });
  }, []);

  const loadPhraseMeta = useCallback(async (phraseId: number) => {
    try {
      const [rules, vers] = await Promise.all([
        invoke<AppRule[]>("get_phrase_app_rules", { phraseId }),
        invoke<PhraseVersionRecord[]>("list_phrase_versions", { phraseId }),
      ]);
      setAppRules(rules);
      setVersions(vers);
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }, [setError]);

  const startEdit = useCallback(
    (p: PhraseRecord) => {
      setError(null);
      setFieldErrors({});
      setShowHistoryDrawer(false);
      setShowRuleAdd(false);
      setShowCaseMenu(false);
      const folderIds =
        p.folder_ids && p.folder_ids.length > 0
          ? [...p.folder_ids]
          : p.folder_id !== null
            ? [p.folder_id]
            : [];
      const nextDraft: EditorDraft = {
        id: p.id,
        abbr: p.abbr,
        content: p.content,
        content_html: p.content_html,
        description: p.description,
        folder_id: folderIds[0] ?? null,
        folder_ids: folderIds,
        case_mode: p.case_mode,
        shortcut: p.shortcut ?? "",
        enabled: p.enabled,
        tags: [...p.tags],
      };
      const autoDesc = deriveAutoDescription(p.content);
      setDescriptionManual(
        p.description.trim().length > 0 && p.description.trim() !== autoDesc,
      );
      lastSavedSnapshotRef.current = draftSnapshot(nextDraft);
      newPhraseSessionRef.current = false;
      setEditorSessionId((n) => n + 1);
      setDraft(nextDraft);
      void loadPhraseMeta(p.id);
    },
    [draftSnapshot, loadPhraseMeta, setError, setNotice],
  );

  const loadAll = useCallback(async () => {
    try {
      const [allPhrases, folderList, st, clipList, usage, trashedFolders] = await Promise.all([
        invoke<PhraseRecord[]>("list_phrases", { includeDeleted: true }),
        invoke<FolderRecord[]>("list_folders"),
        invoke<EngineStatus>("get_engine_status"),
        invoke<ClipboardHistoryRecord[]>("list_clipboard_history", { limit: 100 }),
        invoke<UsageStats>("get_usage_stats"),
        invoke<FolderTrashItem[]>("list_folder_trash"),
      ]);
      setPhrases(allPhrases);
      setFolders(folderList);
      setStatus(st);
      setClipboardItems(clipList);
      setStats(usage);
      setFolderTrash(trashedFolders);

      if (!autoSelectedRef.current) {
        autoSelectedRef.current = true;
        const prefId = initialSelectedPhraseId;
        const preferred =
          prefId !== null && prefId !== undefined
            ? allPhrases.find((p) => p.id === prefId && p.deleted_at === null)
            : undefined;
        const firstActive = preferred ?? allPhrases.find((p) => p.deleted_at === null);
        if (firstActive) {
          startEdit(firstActive);
        }
      }
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }, [initialSelectedPhraseId, setError, startEdit]);

  const openNewDraft = useCallback(
    (prefillContent = "", prefillHtml: string | null = null) => {
      setPageMode("studio");
      setError(null);
      setFieldErrors({});
      setShowHistoryDrawer(false);
      setShowCaseMenu(false);
      setAppRules([]);
      setVersions([]);
      const fids = view.kind === "folder" ? [view.folderId] : [];
      const activeFolderName =
        view.kind === "folder"
          ? folders.find((f) => f.id === view.folderId)?.name ?? null
          : null;
      const next: EditorDraft = {
        ...EMPTY_DRAFT,
        abbr: prefillContent ? suggestAbbreviation(prefillContent, abbrSuggestMode) : "",
        content: prefillContent,
        content_html: prefillHtml,
        description: prefillContent ? deriveAutoDescription(prefillContent) : "",
        folder_id: fids[0] ?? null,
        folder_ids: fids,
        tags: activeFolderName ? [activeFolderName] : [],
      };
      setDescriptionManual(false);
      lastSavedSnapshotRef.current = "";
      newPhraseSessionRef.current = true;
      setEditorSessionId((n) => n + 1);
      setDraft(next);
    },
    [abbrSuggestMode, folders, view, setPageMode, setError, setNotice],
  );

  /** Taslağı yazar; başarılıysa true. Boş alan ve kısaltma çakışması alanın altında gösterilir. */
  const persistDraft = useCallback(
    async (target: EditorDraft): Promise<boolean> => {
      const missing: FieldErrors = {};
      if (!target.abbr.trim()) missing.abbr = t("error.abbrRequired");
      if (!target.content.trim()) missing.content = t("error.contentRequired");
      if (missing.abbr || missing.content) {
        setFieldErrors(missing);
        return false;
      }
      if (savingInFlightRef.current) return false;
      savingInFlightRef.current = true;
      setSaving(true);
      setError(null);
      setFieldErrors({});
      try {
        let saved: PhraseRecord;
        if (target.id === null) {
          saved = await invoke<PhraseRecord>("create_phrase", {
            input: {
              abbr: target.abbr.trim(),
              content: target.content,
              content_html: target.content_html,
              description: target.description.trim(),
              folder_id: target.folder_ids[0] ?? target.folder_id,
              folder_ids: target.folder_ids,
              case_mode: target.case_mode,
              shortcut: target.shortcut.trim() || null,
              tags: target.tags,
            },
          });
        } else {
          saved = await invoke<PhraseRecord>("update_phrase", {
            input: {
              id: target.id,
              abbr: target.abbr.trim(),
              content: target.content,
              content_html: target.content_html,
              description: target.description.trim(),
              folder_id: target.folder_ids[0] ?? target.folder_id,
              folder_ids: target.folder_ids,
              case_mode: target.case_mode,
              shortcut: target.shortcut.trim() || null,
              enabled: target.enabled,
              tags: target.tags,
            },
          });
        }
        if (appRules.length > 0 || target.id !== null) {
          await invoke("set_phrase_app_rules", {
            phraseId: saved.id,
            rules: appRules,
          });
        }
        const savedSnap = draftSnapshot({
          ...target,
          id: saved.id,
          folder_id: saved.folder_id,
          folder_ids: saved.folder_ids ?? [],
        });
        lastSavedSnapshotRef.current = savedSnap;
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                id: saved.id,
                folder_id: saved.folder_id,
                folder_ids: saved.folder_ids ?? prev.folder_ids,
              }
            : prev,
        );
        await loadAll();
        if (newPhraseSessionRef.current) {
          // Yeni ifade kaydedildi: form boşalır, kaydedilen listede seçili kalır (R3.1a)
          openNewDraft();
          setSelection({ ids: [saved.id], anchor: saved.id });
        } else {
          startEdit(saved);
        }
        setNotice(t("studio.savedNotice", { abbr: saved.abbr }));
        setSavedTick((n) => n + 1);
        return true;
      } catch (err) {
        const message = String(err);
        const clash = duplicateAbbrFromError(message);
        if (isAbbrConflictMessage(message)) setAbbrShake((n) => n + 1);
        if (clash) {
          setFieldErrors({ abbr: t("error.abbrExists", { abbr: clash }) });
        } else {
          setError(t("error.saveFailed", { message: message.replace(/^Geçersiz veri:\s*/i, "") }));
        }
        return false;
      } finally {
        savingInFlightRef.current = false;
        setSaving(false);
      }
    },
    [appRules, draftSnapshot, loadAll, openNewDraft, startEdit, setError, setNotice, setSelection],
  );

  /** Kaydedilmemiş değişiklik var mı: yeni taslakta herhangi bir alan doluysa, kayıtlıda fark varsa. */
  const isDirty =
    draft !== null &&
    (draft.id === null
      ? draft.abbr.trim() !== "" || draft.content.trim() !== ""
      : draftSnapshot(draft) !== lastSavedSnapshotRef.current);

  /** Kaydedilmemiş değişiklik yoksa işi hemen yapar, varsa önce sorar (R4.3). */
  const guardUnsaved = useCallback(
    (run: () => void) => {
      if (isDirty) {
        setPendingDiscard({ run });
      } else {
        run();
      }
    },
    [isDirty],
  );

  /** Soru penceresinin üç yanıtı: kaydedip geç, kaydetmeden geç, kal. */
  async function resolvePendingDiscard(choice: "save" | "discard" | "stay") {
    const pending = pendingDiscard;
    setPendingDiscard(null);
    if (!pending || choice === "stay") return;
    if (choice === "save") {
      if (!draft) return;
      const ok = await persistDraft(draft);
      if (!ok) return;
    } else {
      // Kaydetme: değişiklik geri alınır; taslağı değiştirmeyen geçişte (geniş görünüm, R4.4)
      // aynı soru bir daha çıkmasın
      discardChanges();
    }
    pending.run();
  }

  /** Listeden ya da menüden bir ifade açmak: kaydedilmemiş değişiklik varsa önce sorulur. */
  const requestEdit = useCallback(
    (p: PhraseRecord) => {
      if (draft?.id === p.id) return;
      guardUnsaved(() => startEdit(p));
    },
    [draft?.id, guardUnsaved, startEdit],
  );

  /** "Yeni ifade" düğmeleri: kaydedilmemiş değişiklik varsa önce sorulur. */
  const requestNewDraft = useCallback(
    (prefillContent = "", prefillHtml: string | null = null) => {
      guardUnsaved(() => openNewDraft(prefillContent, prefillHtml));
    },
    [guardUnsaved, openNewDraft],
  );

  /** Vazgeç: kayıtlı ifadede değişiklikler geri alınır; yeni taslak kapanır. */
  function discardChanges() {
    setFieldErrors({});
    if (!draft || draft.id === null) {
      newPhraseSessionRef.current = false;
      setDraft(null);
      return;
    }
    const original = phrases.find((p) => p.id === draft.id);
    if (original) {
      startEdit(original);
    } else {
      setDraft(null);
    }
  }

  async function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (!draft) return;
    await persistDraft(draft);
  }

  async function refreshRunningApps() {
    try {
      setRunningApps(await invoke<RunningAppInfo[]>("list_running_apps"));
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Açık ifadenin kopyası: içerik, etiketler, klasörler ve kurallar; kısaltma çakışmasız (R3.1a) */
  function handleDuplicate() {
    // Asıl ifadede kaydedilmemiş değişiklik varsa önce sorulur (R4.3)
    guardUnsaved(duplicateNow);
  }

  function duplicateNow() {
    if (!draft) return;
    const existing = phrases.filter((p) => p.deleted_at === null).map((p) => p.abbr);
    const copy: EditorDraft = {
      ...draft,
      id: null,
      abbr: uniqueCopyAbbr(draft.abbr, existing, status?.fold_dotted_i ?? false),
      description: draft.description.trim()
        ? t("studio.copyDescription", { description: draft.description.trim() })
        : "",
      folder_ids: [...draft.folder_ids],
      tags: [...draft.tags],
      // Kısayol tuşu tektir; kopya aynı tuşa bağlanmaz
      shortcut: "",
    };
    setError(null);
    setShowHistoryDrawer(false);
    setVersions([]);
    setFieldErrors({});
    setDescriptionManual(copy.description.length > 0);
    lastSavedSnapshotRef.current = "";
    newPhraseSessionRef.current = false;
    setSelection(EMPTY_SELECTION);
    setEditorSessionId((n) => n + 1);
    setDraft(copy);
    setNotice(t("studio.duplicatedNotice", { abbr: draft.abbr }));
    setDuplicatedTick((n) => n + 1);
  }

  async function handleRestoreVersion(versionId: number) {
    if (!draft || draft.id === null) return;
    setError(null);
    try {
      const restored = await invoke<PhraseRecord>("restore_phrase_version", {
        phraseId: draft.id,
        versionId,
      });
      await loadAll();
      startEdit(restored);
      setNotice(t("studio.versionRestored"));
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  return {
    phrases,
    folders,
    clipboardItems,
    folderTrash,
    stats,
    status,
    setAbbrSuggestMode,
    draft,
    setDraft,
    descriptionManual,
    setDescriptionManual,
    isDirty,
    saving,
    fieldErrors,
    setFieldErrors,
    abbrShake,
    savedTick,
    duplicatedTick,
    pendingDiscard,
    resolvePendingDiscard,
    guardUnsaved,
    requestEdit,
    requestNewDraft,
    discardChanges,
    appRules,
    setAppRules,
    runningApps,
    newRuleProc,
    setNewRuleProc,
    newRuleKind,
    setNewRuleKind,
    showRuleAdd,
    setShowRuleAdd,
    showCaseMenu,
    setShowCaseMenu,
    versions,
    setVersions,
    showHistoryDrawer,
    setShowHistoryDrawer,
    editorSessionId,
    setEditorSessionId,
    autoSelectedRef,
    startEdit,
    loadAll,
    openNewDraft,
    handleSubmit,
    refreshRunningApps,
    handleDuplicate,
    handleRestoreVersion,
  };
}

export type StudioEditorState = ReturnType<typeof useStudioEditor>;
