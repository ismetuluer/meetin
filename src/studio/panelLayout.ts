/** Sütun genişliği mantığı (R4.10): sınırlar, pencereye göre kısıtlama ve tercih doğrulama. */

export const SIDEBAR_DEFAULT_PX = 224;
export const SIDEBAR_MIN_PX = 180;
export const SIDEBAR_MAX_PX = 360;
/** Daraltılmış kenar çubuğunun genişliği */
export const SIDEBAR_COLLAPSED_PX = 56;
export const LIST_MIN_PX = 240;
export const LIST_MAX_PX = 640;
/** Düzenleyici sütunu bunun altına sıkıştırılamaz */
export const EDITOR_MIN_PX = 360;
/** Ok tuşuyla tek adım */
export const KEY_STEP_PX = 16;

function between(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

/** Liste sütununun varsayılanı: pencerenin %28'i, 240–360 px arası (R4.4 ile aynı) */
export function defaultListWidth(windowWidth: number): number {
  return Math.round(between(windowWidth * 0.28, LIST_MIN_PX, 360));
}

/**
 * Kenar çubuğu genişliği: kendi sınırları içinde, liste en az LIST_MIN_PX
 * ve düzenleyici en az EDITOR_MIN_PX kalacak biçimde pencereye göre kısılır.
 */
export function clampSidebarWidth(width: number, windowWidth: number): number {
  const max = Math.min(SIDEBAR_MAX_PX, windowWidth - LIST_MIN_PX - EDITOR_MIN_PX);
  return Math.round(between(width, SIDEBAR_MIN_PX, Math.max(SIDEBAR_MIN_PX, max)));
}

/** Liste genişliği: düzenleyiciye en az EDITOR_MIN_PX bırakır (kenar çubuğu genişliği px verilir) */
export function clampListWidth(width: number, windowWidth: number, sidebarPx: number): number {
  const max = Math.min(LIST_MAX_PX, windowWidth - sidebarPx - EDITOR_MIN_PX);
  return Math.round(between(width, LIST_MIN_PX, Math.max(LIST_MIN_PX, max)));
}

/** Kayıtlı genişlik geçerli bir sayı değilse (eski ya da bozuk tercih) undefined: varsayılan kullanılır */
export function sanitizeWidth(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.round(between(value, min, max));
}

export interface PanelLayoutInput {
  windowWidth: number;
  sidebarCollapsed: boolean;
  /** undefined: varsayılan */
  sidebarWidth?: number;
  listWidth?: number;
  /** Düzenleyici sütunu kapalı: liste boşalan yeri alır */
  editorCollapsed: boolean;
  /** Pano, istatistik, çöp: tek geniş liste, düzenleyici yok */
  wideView: boolean;
  /** Dar pencere: kenar çubuğu ayırıcısı kapalı */
  narrow: boolean;
}

export interface PanelLayout {
  sidebarPx: number;
  /** Izgara için liste genişliği; düzenleyici kapalıyken pencerenin kalanı */
  listPx: number;
  /** Düzenleyici açıkken listenin ayarlanmış genişliği (ayırıcı konumu için) */
  listBasePx: number;
  canResizeSidebar: boolean;
  canResizeList: boolean;
}

export function resolveLayout(i: PanelLayoutInput): PanelLayout {
  const sidebarPx = i.sidebarCollapsed
    ? SIDEBAR_COLLAPSED_PX
    : clampSidebarWidth(i.sidebarWidth ?? SIDEBAR_DEFAULT_PX, i.windowWidth);
  const listBasePx = clampListWidth(
    i.listWidth ?? defaultListWidth(i.windowWidth),
    i.windowWidth,
    sidebarPx,
  );
  const listPx = i.editorCollapsed ? Math.max(LIST_MIN_PX, i.windowWidth - sidebarPx) : listBasePx;
  return {
    sidebarPx,
    listPx,
    listBasePx,
    canResizeSidebar: !i.sidebarCollapsed && !i.narrow,
    canResizeList: !i.wideView && !i.editorCollapsed,
  };
}
