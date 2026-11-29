import { isEditableTarget } from "./studioHelpers";

/** Son odaklanılan ya da tıklanan bölge: Delete ve F2 buna göre hedef seçer (R4.12) */
export type FocusRegion = "folders" | "phrases" | "other";

export interface FocusInfo {
  region: FocusRegion;
  /** Kenar çubuğunda odaklı klasör satırı; yoksa null */
  folderId: number | null;
}

export const INITIAL_FOCUS: FocusInfo = { region: "phrases", folderId: null };

export type DeleteTarget =
  | { kind: "folder"; id: number }
  | { kind: "phrases"; ids: number[] }
  | null;

interface ClosestLike {
  closest(selector: string): { dataset: { folderId?: string } } | null;
}

/** Kısayollar yazı alanlarına (girdi, metin alanı, seçim kutusu, zengin düzenleyici) karışmaz */
export function shouldHandleGlobalKey(target: EventTarget | null): boolean {
  return !isEditableTarget(target);
}

/** Olayın hedefinden bölgeyi çıkarır; DOM dışı hedefte null (bölge değişmez) */
export function focusInfoFromTarget(target: unknown): FocusInfo | null {
  if (!target || typeof (target as Partial<ClosestLike>).closest !== "function") return null;
  const el = target as ClosestLike;
  const row = el.closest("[data-folder-id]");
  if (row) {
    const id = Number(row.dataset.folderId);
    return { region: "folders", folderId: Number.isInteger(id) && id > 0 ? id : null };
  }
  if (el.closest(".fluent-sidebar")) return { region: "folders", folderId: null };
  if (el.closest(".fluent-list-col")) return { region: "phrases", folderId: null };
  return { region: "other", folderId: null };
}

/** Delete neyi siler: kenar çubuğunda odaklı klasörü, listede seçili (yoksa açık) ifadeleri */
export function resolveDeleteTarget(
  focus: FocusInfo,
  selectedIds: number[],
  openId: number | null,
  listSelectable: boolean,
): DeleteTarget {
  if (focus.region === "folders") {
    return focus.folderId !== null ? { kind: "folder", id: focus.folderId } : null;
  }
  if (focus.region !== "phrases" || !listSelectable) return null;
  const ids = selectedIds.length > 0 ? selectedIds : openId !== null ? [openId] : [];
  return ids.length > 0 ? { kind: "phrases", ids } : null;
}

/** F2 yalnız kenar çubuğunda odaklı klasörü yeniden adlandırır */
export function resolveRenameTarget(focus: FocusInfo): number | null {
  return focus.region === "folders" ? focus.folderId : null;
}
