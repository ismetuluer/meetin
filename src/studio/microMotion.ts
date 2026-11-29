/**
 * Mikro animasyonların saf mantığı (R3.0g). Süreler `src/design/motion.ts` ve `tokens.css`'teki
 * ortak yay belirteçlerine bağlı CSS tarafında; burada yalnız sayı hesabı ve kararlar var.
 */
import type { SidebarView } from "./studioHelpers";

/** Satır girişinde iki satır arası gecikme (ms). */
export const STAGGER_STEP_MS = 25;
/** Yalnız ilk bu kadar satır sırayla gelir; gerisi anında görünür (uzun listede toplam süre sınırlı). */
export const STAGGER_MAX_ROWS = 12;
/** Satır girişi sınıfının kalma süresi: son gecikme + yay süresi payı. */
export const STAGGER_ACTIVE_MS = STAGGER_MAX_ROWS * STAGGER_STEP_MS + 400;

/** i. satırın giriş gecikmesi (ms); sınırın ötesindeki satırlar animasyonsuzdur (null). */
export function staggerDelayMs(index: number): number | null {
  if (!Number.isInteger(index) || index < 0 || index >= STAGGER_MAX_ROWS) return null;
  return index * STAGGER_STEP_MS;
}

/** Listenin "hangi görünüm" kimliği: arama ya da yeniden çizim değil, yalnız görünüm/klasör değişimi. */
export function viewKeyOf(view: SidebarView): string {
  return view.kind === "folder" ? `folder:${view.folderId}` : view.kind;
}

/** Kaydet'te sunucunun kısaltma çakışması iletileri (db/mod.rs). */
export function isAbbrConflictMessage(message: string): boolean {
  return (
    message.includes("Bu kısaltma zaten mevcut") ||
    message.includes("Bu kısaltma bir klasörde kullanılıyor")
  );
}

/** Kopyala düğmesinin tik simgesinde kalma süresi (ms). */
export const COPIED_ICON_MS = 1200;

/** Çöp kutusunu boşaltmak için basılı tutma süresi (ms). */
export const HOLD_CONFIRM_MS = 1200;
/** Hareket azaltmada dolgu bu kadar kademede ilerler (düzgün animasyon yok, durum görünür). */
export const HOLD_REDUCED_STEPS = 4;

/** Basılı tutma ilerlemesi, 0..1. */
export function holdProgress(elapsedMs: number, durationMs: number = HOLD_CONFIRM_MS): number {
  if (!(elapsedMs > 0) || !(durationMs > 0)) return 0;
  return Math.min(1, elapsedMs / durationMs);
}

/** Hareket azaltmada ilerlemeyi kademeye indirir; tamamlanma yalnız 1'de görünür. */
export function holdDisplayProgress(progress: number, reduced: boolean): number {
  if (!reduced) return progress;
  return Math.floor(progress * HOLD_REDUCED_STEPS) / HOLD_REDUCED_STEPS;
}

/** Sayıyı kayan hane sütunlarına böler (en anlamlı hane önce); negatif ve kesir yok sayılır. */
export function odometerDigits(value: number): number[] {
  const n = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  return String(n).split("").map(Number);
}

/** `{count}` yer tutucusunu sayıdan önce/sonra metne ayırır; yer tutucu yoksa tüm metin öndedir. */
export function splitAroundNumber(template: string): [string, string] {
  const i = template.indexOf("{count}");
  if (i < 0) return [template, ""];
  return [template.slice(0, i), template.slice(i + "{count}".length)];
}

/** Etkin/Durdu zilinin sallanma türü: yalnız değer değişince (ilk çizimde değil). */
export type BellSwing = "pause" | "resume";

export function bellSwing(prevPaused: boolean, paused: boolean): BellSwing | null {
  if (prevPaused === paused) return null;
  return paused ? "pause" : "resume";
}

/** Seçili seçeneğin vurgu kutusu: kapsayıcıya göre sol kenar ve genişlik (px). */
export interface SegmentBox {
  left: number;
  width: number;
}

/** Vurgunun gideceği yer; seçili seçenek yoksa ya da henüz ölçülmediyse (genişlik 0) null. */
export function segmentHighlight(boxes: readonly SegmentBox[], index: number): SegmentBox | null {
  const box = boxes[index];
  if (!box || !(box.width > 0)) return null;
  return { left: box.left, width: box.width };
}

/** Aralık sürgüsünde çentik değerleri: min'den başlar, max her zaman bir çentiktir. */
export function notchValues(min: number, max: number, notchStep: number): number[] {
  if (!(max > min) || !(notchStep > 0)) return [min];
  const out: number[] = [];
  for (let v = min; v < max; v += notchStep) out.push(v);
  out.push(max);
  return out;
}

/** Bırakınca yaylanılacak en yakın çentik; eşitlikte küçük olan. Aralığın dışı kenara çekilir. */
export function nearestNotch(value: number, min: number, max: number, notchStep: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  let best = min;
  for (const n of notchValues(min, max, notchStep)) {
    if (Math.abs(n - clamped) < Math.abs(best - clamped)) best = n;
  }
  return best;
}

/** Değerin sürgü boyunca konumu, 0..1. */
export function notchFraction(value: number, min: number, max: number): number {
  if (!(max > min)) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/** İndirme halkasının yarıçapı (viewBox 24) ve çevresi. */
export const RING_RADIUS = 9;
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Belirli ilerleme için `stroke-dashoffset`: %0 tam gizli, %100 tam halka. Aralık dışı kırpılır. */
export function ringDashOffset(percent: number, circumference: number = RING_CIRCUMFERENCE): number {
  const p = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  return circumference * (1 - p / 100);
}

/** "Kaydedildi" rozetinin görünür kalma süresi (ms): tada sallanması + kısa bekleme. */
export const TADA_MS = 1800;

/** Geçici geri bildirim (tada, kopya tiki) yalnız sayaç artınca tetiklenir; ilk çizimde değil. */
export function flashTriggered(prevTick: number, nextTick: number): boolean {
  return nextTick > prevTick;
}

/** Derinlik yığını ölçüleri (StackPanel): kart adımı, arkada görünen kart sayısı, kaydırma ve küçülme. */
export const STACK_STEP_PX = 64;
export const STACK_PEEK = 2;
export const STACK_PEEK_OFFSET_PX = 7;
export const STACK_PEEK_SCALE = 0.04;
/** Açılmış listede derinliğe göre küçülme/solma en çok bu kart derinliğine kadar uygulanır. */
export const STACK_FAN_DEPTH = 4;
export const STACK_FAN_SCALE = 0.012;
export const STACK_FAN_FADE = 0.04;

export interface DepthLayer {
  /** Dikey kaydırma (px) */
  y: number;
  scale: number;
  opacity: number;
  z: number;
  /** Açılırken karta özgü gecikme (ms); yığılıyken 0 */
  delayMs: number;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * i. kartın katmanı. Yığılıyken üstteki kart tam boyutta, arkadakiler küçük ve aşağı kaymış;
 * ikiden sonrası görünmez. Açılınca kartlar listeye dağılır, derindekiler hafif küçük ve soluk kalır.
 */
export function depthLayer(index: number, count: number, fanned: boolean): DepthLayer {
  const z = count - index;
  if (fanned) {
    const depth = Math.min(index, STACK_FAN_DEPTH);
    return {
      y: index * STACK_STEP_PX,
      scale: round3(1 - depth * STACK_FAN_SCALE),
      opacity: round3(1 - depth * STACK_FAN_FADE),
      z,
      delayMs: staggerDelayMs(index) ?? 0,
    };
  }
  const depth = Math.min(index, STACK_PEEK);
  return {
    y: depth * STACK_PEEK_OFFSET_PX,
    scale: round3(1 - depth * STACK_PEEK_SCALE),
    opacity: index > STACK_PEEK ? 0 : round3(1 - depth * 0.25),
    z,
    delayMs: 0,
  };
}

/** İstatistik sütunlarının dönemi (arka uç `get_usage_series`): son 14 gün, 12 hafta, 12 ay. */
export type StatsRange = "day" | "week" | "month";

/** Bir dönemin başlangıç günü (YYYY-AA-GG) ve genişletme sayısı. */
export interface UsageBucket {
  start: string;
  count: number;
}

/** Sütun altındaki kısa etiket: gün → ayın günü, hafta → "23.11", ay → kısa ay adı. */
export function bucketLabel(start: string, range: StatsRange, locale: string): string {
  const [y, m, d] = start.split("-").map(Number);
  if (!y || !m || !d) return start;
  if (range === "day") return String(d);
  if (range === "week") return `${d}.${String(m).padStart(2, "0")}`;
  return new Date(y, m - 1, d).toLocaleDateString(locale, { month: "short" });
}

/** Başlıktaki sayı: içinde bulunulan dönem (dizinin son öğesi). */
export function currentBucketCount(series: UsageBucket[]): number {
  return series.length > 0 ? series[series.length - 1].count : 0;
}

/** Kayan sayaç tam sayı gösterir: kesirli değer (kazanılan dakika) en yakın tam sayıya yuvarlanır. */
export function statNumber(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

/** Sıfırdan büyük en küçük çubuk bile görünsün diye alt sınır (oran). */
const BAR_MIN_FRACTION = 0.06;

/** Çubuk yüksekliği, 0..100 (%): en büyük değere göre; sıfır boş, pozitif en az alt sınır. */
export function barHeightPercent(value: number, max: number): number {
  if (!(value > 0) || !(max > 0)) return 0;
  return round3(Math.min(1, Math.max(BAR_MIN_FRACTION, value / max)) * 100);
}
