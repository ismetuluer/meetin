import type { CSSProperties } from "react";
import { t } from "../i18n";
import {
  LIST_MAX_PX,
  LIST_MIN_PX,
  SIDEBAR_MAX_PX,
  SIDEBAR_MIN_PX,
  sanitizeWidth,
} from "./panelLayout";
import { descendantFolderIds, phraseInFolders } from "./folderTree";
import type { ExportFormat } from "./ExportDialog";
import type {
  CaseMode,
  ClipboardHistoryRecord,
  FolderRecord,
  FolderTrashItem,
  PhraseRecord,
} from "./types";

/** Stüdyo ortak tipleri, sabitleri ve saf yardımcıları (R4.2: StudioView.tsx'ten ayrıldı). */

export type SidebarView =
  | { kind: "all" }
  | { kind: "recent" }
  | { kind: "clipboard" }
  | { kind: "stats" }
  | { kind: "trash" }
  | { kind: "folder"; folderId: number };

export type SortMode = "updated" | "uses" | "abbr" | "recent";
export type PageMode = "studio" | "settings" | "help";

export interface EditorDraft {
  id: number | null;
  abbr: string;
  content: string;
  content_html: string | null;
  description: string;
  folder_id: number | null;
  folder_ids: number[];
  case_mode: CaseMode;
  shortcut: string;
  enabled: boolean;
  tags: string[];
}

export const EMPTY_DRAFT: EditorDraft = {
  id: null,
  abbr: "",
  content: "",
  content_html: null,
  description: "",
  folder_id: null,
  folder_ids: [],
  case_mode: "keep_original",
  shortcut: "",
  enabled: true,
  tags: [],
};

/** Hazır klasör renkleri; adlar i18n `folderColor.*`, tonlar tokens.css `--folder-c-N` (açık + koyu). */
export const FOLDER_COLORS = [
  "c1",
  "c2",
  "c3",
  "c4",
  "c5",
  "c6",
  "c7",
  "c8",
  "c9",
  "c10",
  "c11",
  "c12",
  "c13",
  "c14",
  "c15",
  "c16",
] as const;

/** Kullanıcının kendi oluşturduğu renklerden kaç tanesi hatırlanır */
export const MAX_CUSTOM_FOLDER_COLORS = 8;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Arka uç da yalnız `#rrggbb` kabul eder; küçük harfe çevrilmiş biçimi döndürür. */
export function normalizeHexColor(value: unknown): string | null {
  return typeof value === "string" && HEX_COLOR.test(value) ? value.toLowerCase() : null;
}

export function isPresetFolderColor(value: unknown): value is (typeof FOLDER_COLORS)[number] {
  return typeof value === "string" && (FOLDER_COLORS as readonly string[]).includes(value);
}

/**
 * Klasör rengini çizim özelliklerine çevirir: hazır renk sınıf, `#rrggbb` satır içi değişken
 * (kullanıcı verisi; tasarım rengi değil), geçersiz ya da boş hiçbiri. `kind` sınıf ailesini seçer.
 */
export function folderColorStyle(
  color: string | null | undefined,
  kind: "tint" | "dot" = "tint",
): { className?: string; style?: CSSProperties } {
  if (isPresetFolderColor(color)) return { className: `folder-${kind}-${color}` };
  const hex = normalizeHexColor(color);
  if (hex) return { className: `folder-${kind}-custom`, style: { "--folder-custom": hex } as CSSProperties };
  return {};
}

/** Kayıttan okunan özel renk listesini doğrular: geçerli, küçük harf, tekrarsız, en çok 8. */
export function sanitizeCustomColors(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    const hex = normalizeHexColor(v);
    if (hex && !out.includes(hex)) out.push(hex);
  }
  return out.slice(0, MAX_CUSTOM_FOLDER_COLORS);
}

/** Yeni seçilen rengi listenin başına alır (tekrarsız, en çok 8). */
export function rememberCustomColor(list: string[], color: string): string[] {
  const hex = normalizeHexColor(color);
  if (!hex) return list;
  return [hex, ...list.filter((c) => c !== hex)].slice(0, MAX_CUSTOM_FOLDER_COLORS);
}

/** Menüde gösterilecek özel renkler: hatırlananlar (yeniden eskiye) + klasörlerde kullanılanlar. */
export function customColorSwatches(remembered: string[], folders: FolderRecord[]): string[] {
  const out = [...sanitizeCustomColors(remembered)];
  for (const f of folders) {
    const hex = normalizeHexColor(f.color);
    if (hex && !out.includes(hex)) out.push(hex);
  }
  return out;
}

/** Renk seçicinin açılış değeri: klasörün özel rengi, yoksa son özel renk, yoksa orta gri. */
export function pickerSeedColor(current: string | null | undefined, swatches: string[]): string {
  return normalizeHexColor(current) ?? swatches[0] ?? hexFromRgb(128, 128, 128);
}

export function hexFromRgb(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

/** İşlem bildiriminin ekranda kalma süresi (R3.2) */
export const NOTICE_MS = 2600;
/** "Geri al" düğmeli bildirim (silme sonrası) daha uzun kalır (R4.4) */
export const UNDO_NOTICE_MS = 6000;
/** Pencere bu genişliğin (CSS px) altındayken kenar çubuğu kendiliğinden daralır (R4.4) */
export const NARROW_SIDEBAR_PX = 960;
/** Sütun geçiş sınıfının kalma süresi; --yay-sure-kisa (220 ms) geçişinden biraz uzun */
export const COLS_ANIMATION_MS = 300;

export type ContextMenuState =
  | { kind: "phrase"; x: number; y: number; phrase: PhraseRecord; ids: number[] }
  | { kind: "folder"; x: number; y: number; folder: FolderRecord }
  | null;

export const CASE_MODE_SYMBOLS: Record<
  CaseMode,
  {
    symbol: string;
    labelKey: "caseMode.match_typed" | "caseMode.keep_original" | "caseMode.exact_match";
    descKey: "caseMode.match_typedDesc" | "caseMode.keep_originalDesc" | "caseMode.exact_matchDesc";
  }
> = {
  match_typed: {
    symbol: "Aa",
    labelKey: "caseMode.match_typed",
    descKey: "caseMode.match_typedDesc",
  },
  keep_original: {
    symbol: "A=",
    labelKey: "caseMode.keep_original",
    descKey: "caseMode.keep_originalDesc",
  },
  exact_match: {
    symbol: "AA",
    labelKey: "caseMode.exact_match",
    descKey: "caseMode.exact_matchDesc",
  },
};

export function deriveAutoDescription(content: string): string {
  const firstLine =
    content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean) ?? "";
  return firstLine.slice(0, 80);
}

const UI_PREFS_KEY = "meetin:ui_prefs";

export interface UiPrefs {
  sidebarCollapsed?: boolean;
  view?: SidebarView;
  sortMode?: SortMode;
  selectedPhraseId?: number | null;
  /** Sütun genişlikleri (R4.10); yoksa varsayılan */
  sidebarWidth?: number;
  listWidth?: number;
  /** Sağdaki ifade formu daraltılmış (R4.10) */
  editorCollapsed?: boolean;
  /** Açık klasörler (R4.11) */
  expandedFolders?: number[];
  /** Kullanıcının oluşturduğu klasör renkleri, en yenisi başta */
  customFolderColors?: string[];
}

/** Kayıttan okunan açık klasör listesini doğrular: yalnız pozitif tam sayılar. */
export function sanitizeExpandedFolders(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is number => Number.isInteger(v) && v > 0);
}

export function loadUiPrefs(): UiPrefs {
  try {
    const raw = window.localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return {};
    const prefs = JSON.parse(raw) as UiPrefs;
    // Eski ya da bozuk kayıtta genişlikler doğrulanır (R4.10)
    return {
      ...prefs,
      sidebarWidth: sanitizeWidth(prefs.sidebarWidth, SIDEBAR_MIN_PX, SIDEBAR_MAX_PX),
      listWidth: sanitizeWidth(prefs.listWidth, LIST_MIN_PX, LIST_MAX_PX),
      editorCollapsed: prefs.editorCollapsed === true,
      expandedFolders: sanitizeExpandedFolders(prefs.expandedFolders),
      customFolderColors: sanitizeCustomColors(prefs.customFolderColors),
    };
  } catch {
    return {};
  }
}

/** Arayüz tercihleri yalnız kolaylıktır; depolama kapalıysa yazılmaz, akış sürer. */
export function saveUiPrefs(prefs: UiPrefs): void {
  try {
    window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // yok say
  }
}

/** Düzenleyici değişken hapları; sözdizimi anahtar sözcüğü sabit, örnek argüman dile göre. */
export function getVariableSnippets() {
  return [
    { label: "{tarih}", snippet: "{tarih}" },
    { label: "{tarih:uzun}", snippet: "{tarih:uzun}" },
    { label: "{saat}", snippet: "{saat}" },
    { label: "{pano}", snippet: "{pano}" },
    { label: "{imleç}", snippet: "{imleç}" },
    { label: "{alan:…}", snippet: `{alan:${t("var.fieldSnippetArg")}}` },
    { label: "{ifade:…}", snippet: `{ifade:${t("var.phraseSnippetArg")}}` },
  ];
}

/** Yazı biçimli dışa aktarma dosyasının MIME türü. */
export function exportMime(format: ExportFormat): string {
  return format === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8";
}

/** Dosya adı için güvenli parça: boşluklar tire, Windows'ta yasak karakterler atılır. */
export function exportFileBase(name: string): string {
  const base = name
    .toLocaleLowerCase("tr-TR")
    .replace(/[\\/:*?"<>|]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return base || "meetin-liste";
}

/** Klavye kısayolu yazı alanındaysa (girdi, düzenleyici) liste kısayolları çalışmaz. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

export function formatRelativeDate(iso: string | null): string {
  if (!iso) return "—";
  const ts = Date.parse(iso.includes("T") ? iso : `${iso.replace(" ", "T")}Z`);
  if (Number.isNaN(ts)) return iso.slice(0, 10);
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000);
  if (diffDays <= 0) return t("studio.today");
  if (diffDays === 1) return t("studio.yesterday");
  return t("studio.daysAgo", { count: diffDays });
}

/** Çöpteki klasör satırının ikinci satırı: "2 klasör · 5 ifade · Bugün" */
export function formatFolderTrashMeta(item: FolderTrashItem): string {
  return t("studio.folderTrashMeta", {
    folders: item.folder_count,
    phrases: item.phrase_count,
    when: formatRelativeDate(item.deleted_at),
  });
}

/** Sürüm zamanı: göreli gün ve yerel saat (aynı gün birden çok sürüm ayırt edilsin). */
export function formatVersionTime(iso: string): string {
  const ts = Date.parse(iso.includes("T") ? iso : `${iso.replace(" ", "T")}Z`);
  if (Number.isNaN(ts)) return iso;
  const time = new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  return `${formatRelativeDate(iso)} · ${time}`;
}

/** Sürüklenen satırların kimlikleri: çoklu seçim JSON'u, yoksa tek kimlik. */
export function extractDraggedIds(dt: DataTransfer): number[] {
  const multi = dt.getData("application/x-meetin-phrase-ids");
  if (multi) {
    try {
      const parsed = JSON.parse(multi) as number[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((n) => Number.isFinite(n) && n > 0);
      }
    } catch {
      // yok say
    }
  }
  const single = Number(dt.getData("text/plain"));
  return Number.isFinite(single) && single > 0 ? [single] : [];
}

/** Orta sütunda gösterilen ifadeler: görünüm, arama ve sıralama uygulanmış. */
export function filterDisplayedPhrases(
  activePhrases: PhraseRecord[],
  trashPhrases: PhraseRecord[],
  view: SidebarView,
  query: string,
  sortMode: SortMode,
  folders: FolderRecord[] = [],
): PhraseRecord[] {
  const q = query.trim().toLocaleLowerCase("tr-TR");
  let base = view.kind === "trash" ? trashPhrases : activePhrases;

  if (view.kind === "folder") {
    // Üst klasör kendi ve tüm alt klasörlerinin ifadelerini listeler (R4.11)
    const ids = descendantFolderIds(folders, view.folderId);
    base = base.filter((p) => phraseInFolders(p, ids));
  } else if (view.kind === "recent") {
    base = base.filter((p) => p.last_used_at !== null || p.use_count > 0);
  }

  if (q) {
    base = base.filter(
      (p) =>
        p.abbr.toLocaleLowerCase("tr-TR").includes(q) ||
        p.content.toLocaleLowerCase("tr-TR").includes(q) ||
        p.description.toLocaleLowerCase("tr-TR").includes(q) ||
        p.tags.some((tag) => tag.toLocaleLowerCase("tr-TR").includes(q)),
    );
  }

  const sorted = [...base];
  const effSort: SortMode = view.kind === "recent" ? "recent" : sortMode;
  sorted.sort((a, b) => {
    if (effSort === "uses") return b.use_count - a.use_count;
    if (effSort === "abbr") return a.abbr.localeCompare(b.abbr, "tr-TR");
    if (effSort === "recent") {
      return (b.last_used_at ?? "").localeCompare(a.last_used_at ?? "");
    }
    return b.updated_at.localeCompare(a.updated_at);
  });
  return sorted;
}

/** Pano geçmişinde arama (içerik ya da kaynak uygulama). */
export function filterClipboardItems(
  clipboardItems: ClipboardHistoryRecord[],
  query: string,
): ClipboardHistoryRecord[] {
  const q = query.trim().toLocaleLowerCase("tr-TR");
  if (!q) return clipboardItems;
  return clipboardItems.filter(
    (c) =>
      c.content.toLocaleLowerCase("tr-TR").includes(q) ||
      (c.source_process ?? "").toLocaleLowerCase("tr-TR").includes(q),
  );
}

/** Orta sütun başlığı: görünüm adı ya da klasör adı. */
export function viewTitle(view: SidebarView, folders: FolderRecord[]): string {
  if (view.kind === "all") return t("studio.viewAll");
  if (view.kind === "recent") return t("studio.viewRecent");
  if (view.kind === "clipboard") return t("studio.viewClipboard");
  if (view.kind === "stats") return t("studio.viewStats");
  if (view.kind === "trash") return t("studio.viewTrash");
  return folders.find((f) => f.id === view.folderId)?.name ?? t("studio.foldersTitle");
}
