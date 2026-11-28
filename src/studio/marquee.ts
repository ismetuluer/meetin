/**
 * İfade listesinde boş alandan sürüklenen seçim dikdörtgeninin saf geometrisi (R4.9).
 * Koordinatlar kaydırma alanının içerik koordinatlarıdır (scrollTop dahil).
 */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MarqueeItem {
  id: number;
  rect: Rect;
}

/** Başlangıç ve geçerli noktadan, yönden bağımsız bir dikdörtgen üretir. */
export function normalizeRect(x0: number, y0: number, x1: number, y1: number): Rect {
  return {
    left: Math.min(x0, x1),
    top: Math.min(y0, y1),
    right: Math.max(x0, x1),
    bottom: Math.max(y0, y1),
  };
}

/** İki dikdörtgen kesişiyor mu (yalnız kenar teması kesişim sayılmaz). */
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** Dikdörtgenin kestiği satırların kimlikleri, `items` sırasıyla. */
export function idsHitByRect(items: MarqueeItem[], rect: Rect): number[] {
  return items.filter((it) => rectsIntersect(it.rect, rect)).map((it) => it.id);
}

/**
 * Kesilen satırlardan yeni seçim. `additive` (Ctrl) ise başlangıçtaki seçime eklenir;
 * sonuç her zaman görüntü sırasındadır.
 */
export function marqueeSelectionIds(
  order: number[],
  base: number[],
  hits: number[],
  additive: boolean,
): number[] {
  const keep = new Set(additive ? [...base, ...hits] : hits);
  return order.filter((id) => keep.has(id));
}
