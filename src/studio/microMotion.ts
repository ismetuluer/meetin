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
