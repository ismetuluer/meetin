/**
 * Dairesel menünün (R3.0g Radial Menu) saf yerleşim hesabı. Koyun pencere içinde her zaman
 * ortada değildir (ekran kenarında pencere içeri itilir), bu yüzden düğmeler tam daire
 * sığmıyorsa pencerenin içinde kalan en uzun yaya dizilir.
 */

/** Pencerenin (kare) mantıksal kenarı; Rust `RADIAL_SIZE` ile aynı. */
export const RADIAL_WINDOW_SIZE = 300;
/** Düğme yarıçapı (mantıksal px). */
export const RADIAL_ITEM_RADIUS = 20;
/** Koyun merkezinden düğme merkezine varsayılan uzaklık. */
export const RADIAL_BASE_RADIUS = 95;
/** Daire/yay sığmazsa yarıçap bu değere kadar büyütülür. */
export const RADIAL_MAX_RADIUS = 130;
/** Komşu düğmeler arası en az boşluk. */
export const RADIAL_ITEM_GAP = 4;
/** Düğmenin pencere kenarına en yakın durabileceği boşluk. */
export const RADIAL_EDGE_MARGIN = 4;

export interface RadialPoint {
  /** Derece; 0 sağ, -90 üst (ekran koordinatı, saat yönünde artar). */
  angleDeg: number;
  /** Koyun merkezine göre düğme merkezi. */
  dx: number;
  dy: number;
}

export interface RadialArrangement {
  radius: number;
  points: RadialPoint[];
  /** Tam daire sığdı mı (koyun pencerenin ortasında). */
  fullCircle: boolean;
  /** En büyük yarıçapta bile yay yetmedi: düğmeler birbirine biraz binebilir. */
  crowded: boolean;
}

export interface RadialInput {
  count: number;
  size: number;
  sheepX: number;
  sheepY: number;
  itemRadius?: number;
  baseRadius?: number;
  maxRadius?: number;
  gap?: number;
  margin?: number;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

function fitsInside(
  sheepX: number,
  sheepY: number,
  radius: number,
  angleDeg: number,
  size: number,
  inset: number,
): boolean {
  const x = sheepX + radius * Math.cos(toRad(angleDeg));
  const y = sheepY + radius * Math.sin(toRad(angleDeg));
  return x >= inset && x <= size - inset && y >= inset && y <= size - inset;
}

/** 360 örneklik (1°) çemberde sığan en uzun ardışık yay: başlangıç açısı ve uzunluk (derece). */
function longestFeasibleArc(feasible: boolean[]): { start: number; span: number } | null {
  const n = feasible.length;
  let best: { start: number; span: number } | null = null;
  for (let s = 0; s < n; s++) {
    if (!feasible[s] || feasible[(s - 1 + n) % n]) continue;
    let len = 1;
    while (len < n && feasible[(s + len) % n]) len++;
    if (!best || len - 1 > best.span) best = { start: s, span: len - 1 };
  }
  return best;
}

export function layoutRadialItems(input: RadialInput): RadialArrangement {
  const {
    count,
    size,
    sheepX,
    sheepY,
    itemRadius = RADIAL_ITEM_RADIUS,
    baseRadius = RADIAL_BASE_RADIUS,
    maxRadius = RADIAL_MAX_RADIUS,
    gap = RADIAL_ITEM_GAP,
    margin = RADIAL_EDGE_MARGIN,
  } = input;
  const inset = margin + itemRadius;
  const SAMPLES = 360;

  const toPoints = (radius: number, angles: number[]): RadialPoint[] =>
    angles.map((angleDeg) => ({
      angleDeg,
      dx: radius * Math.cos(toRad(angleDeg)),
      dy: radius * Math.sin(toRad(angleDeg)),
    }));

  if (count <= 0) return { radius: baseRadius, points: [], fullCircle: true, crowded: false };

  let fallback: { radius: number; angles: number[]; step: number } | null = null;
  for (let radius = baseRadius; radius <= maxRadius; radius += 5) {
    const feasible = Array.from({ length: SAMPLES }, (_, deg) =>
      fitsInside(sheepX, sheepY, radius, deg - 90, size, inset),
    );
    if (feasible.every(Boolean)) {
      const step = 360 / count;
      return {
        radius,
        points: toPoints(radius, Array.from({ length: count }, (_, i) => -90 + i * step)),
        fullCircle: true,
        crowded: false,
      };
    }
    const arc = longestFeasibleArc(feasible);
    if (!arc) continue;
    const minStep = 2 * (Math.asin(Math.min(1, (2 * itemRadius + gap) / (2 * radius))) * 180) / Math.PI;
    const first = arc.start - 90;
    if (count === 1) {
      return {
        radius,
        points: toPoints(radius, [first + arc.span / 2]),
        fullCircle: false,
        crowded: false,
      };
    }
    const step = Math.min(arc.span / (count - 1), 360 / count);
    const angles = Array.from(
      { length: count },
      (_, i) => first + (arc.span - step * (count - 1)) / 2 + i * step,
    );
    if (step >= minStep) {
      return { radius, points: toPoints(radius, angles), fullCircle: false, crowded: false };
    }
    if (!fallback || step > fallback.step) fallback = { radius, angles, step };
  }
  const last = fallback ?? { radius: maxRadius, angles: Array.from({ length: count }, () => -90) };
  return { radius: last.radius, points: toPoints(last.radius, last.angles), fullCircle: false, crowded: true };
}

/** Üzerine gelinen düğmenin etiketi: düğmenin dışına (koyundan uzağa) konur, pencerede kalır. */
export function radialLabelCenter(
  point: Pick<RadialPoint, "dx" | "dy">,
  sheepX: number,
  sheepY: number,
  size: number,
  halfWidth: number,
  halfHeight = 11,
  itemRadius = RADIAL_ITEM_RADIUS,
): { x: number; y: number } {
  const len = Math.hypot(point.dx, point.dy) || 1;
  const push = itemRadius + halfHeight + 6;
  const x = sheepX + point.dx + (point.dx / len) * push;
  const y = sheepY + point.dy + (point.dy / len) * push;
  return {
    x: Math.min(Math.max(x, halfWidth + 4), size - halfWidth - 4),
    y: Math.min(Math.max(y, halfHeight + 4), size - halfHeight - 4),
  };
}

/** Oklarla düğmeler arasında dönerek gezinme: sonraki/önceki indeks. */
export function radialStep(index: number, count: number, delta: 1 | -1): number {
  return (index + delta + count) % count;
}
