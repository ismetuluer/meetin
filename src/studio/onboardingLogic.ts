/** İlk açılış turunun saf mantığı (R3.0g: Step Track + Checklist). Arayüzden bağımsızdır, birim testlidir. */

export const ONBOARDING_STEPS = 3;

export type OnboardingStep = 1 | 2 | 3;

/** Adımı 1..3 aralığına sıkıştırır; tam olmayan ya da sayı olmayan değer ilk adıma döner. */
export function clampStep(step: number): OnboardingStep {
  if (!Number.isFinite(step)) return 1;
  return Math.min(ONBOARDING_STEPS, Math.max(1, Math.round(step))) as OnboardingStep;
}

export function nextStep(step: number): OnboardingStep {
  return clampStep(step + 1);
}

export function prevStep(step: number): OnboardingStep {
  return clampStep(step - 1);
}

export function isFirstStep(step: number): boolean {
  return clampStep(step) === 1;
}

export function isLastStep(step: number): boolean {
  return clampStep(step) === ONBOARDING_STEPS;
}

/** Doldurulan çizgi oranı: 1. adımda 0, son adımda 1. */
export function trackFill(step: number): number {
  return (clampStep(step) - 1) / (ONBOARDING_STEPS - 1);
}

export type DotState = "done" | "current" | "todo";

/** Nokta durumu: geçilen adım tikli, şimdiki büyük, sonrakiler boş. */
export function dotState(index: number, step: number): DotState {
  const current = clampStep(step);
  if (index < current) return "done";
  return index === current ? "current" : "todo";
}

export function stepLabelValues(step: number): { current: number; total: number } {
  return { current: clampStep(step), total: ONBOARDING_STEPS };
}

export type ChecklistId = "phrase" | "expand" | "folder";

export interface ChecklistItem {
  id: ChecklistId;
  done: boolean;
}

/** Gerçek uygulama durumundan türetilen sayılar; hiçbiri elle işaretlenmez. */
export interface ChecklistCounts {
  /** Çöpte olmayan ifade sayısı */
  phraseCount: number;
  /** Bugüne dek yapılan toplam genişletme (`get_usage_stats.total_count`); henüz yüklenmediyse null */
  usageTotal: number | null;
  /** Klasör sayısı */
  folderCount: number;
}

export function deriveChecklist(counts: ChecklistCounts): ChecklistItem[] {
  return [
    { id: "phrase", done: counts.phraseCount > 0 },
    { id: "expand", done: (counts.usageTotal ?? 0) > 0 },
    { id: "folder", done: counts.folderCount > 0 },
  ];
}

export function checklistDoneCount(items: readonly ChecklistItem[]): number {
  return items.filter((i) => i.done).length;
}
