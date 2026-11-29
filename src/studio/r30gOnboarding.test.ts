import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import modalSource from "./OnboardingModal.tsx?raw";
import studioViewSource from "./StudioView.tsx?raw";
import settingsCssRaw from "./settings.css?raw";
import {
  ONBOARDING_STEPS,
  checklistDoneCount,
  clampStep,
  deriveChecklist,
  dotState,
  isFirstStep,
  isLastStep,
  nextStep,
  prevStep,
  stepLabelValues,
  trackFill,
} from "./onboardingLogic";

const clean = (s: string) => s.replaceAll(String.fromCharCode(13), "");
const settingsCss = clean(settingsCssRaw);
const HARD_COLOR = /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i;

/** İlk açılış turuna ait CSS: .onboarding-wake'ten @media bloğunun sonuna kadar. */
const tourCss = settingsCss.slice(
  settingsCss.indexOf(".onboarding-wake {"),
  settingsCss.indexOf(".update-header-row {"),
);

describe("adım mantığı (R3.0g)", () => {
  it("adım 1..3 aralığında kalır", () => {
    expect(ONBOARDING_STEPS).toBe(3);
    expect(clampStep(0)).toBe(1);
    expect(clampStep(7)).toBe(3);
    expect(clampStep(Number.NaN)).toBe(1);
    expect(nextStep(1)).toBe(2);
    expect(nextStep(3)).toBe(3);
    expect(prevStep(3)).toBe(2);
    expect(prevStep(1)).toBe(1);
    expect(isFirstStep(1)).toBe(true);
    expect(isLastStep(3)).toBe(true);
    expect(isLastStep(2)).toBe(false);
  });

  it("çizgi dolgusu adımdan adıma 0, 0.5, 1", () => {
    expect(trackFill(1)).toBe(0);
    expect(trackFill(2)).toBe(0.5);
    expect(trackFill(3)).toBe(1);
  });

  it("nokta durumu: geçilen tikli, şimdiki büyük, kalan boş", () => {
    expect([1, 2, 3].map((i) => dotState(i, 1))).toEqual(["current", "todo", "todo"]);
    expect([1, 2, 3].map((i) => dotState(i, 2))).toEqual(["done", "current", "todo"]);
    expect([1, 2, 3].map((i) => dotState(i, 3))).toEqual(["done", "done", "current"]);
  });

  it("adım etiketi değerleri", () => {
    expect(stepLabelValues(2)).toEqual({ current: 2, total: 3 });
  });
});

describe("kontrol listesi gerçek durumdan türer (R3.0g)", () => {
  it("boş kitaplıkta hiçbiri tamam değil; istatistik yüklenmediyse genişletme tamam sayılmaz", () => {
    const items = deriveChecklist({ phraseCount: 0, usageTotal: null, folderCount: 0 });
    expect(items.map((i) => i.id)).toEqual(["phrase", "expand", "folder"]);
    expect(checklistDoneCount(items)).toBe(0);
  });

  it("her madde kendi sayısından tamamlanır", () => {
    expect(deriveChecklist({ phraseCount: 2, usageTotal: 0, folderCount: 0 }).map((i) => i.done)).toEqual([
      true,
      false,
      false,
    ]);
    expect(deriveChecklist({ phraseCount: 0, usageTotal: 5, folderCount: 0 }).map((i) => i.done)).toEqual([
      false,
      true,
      false,
    ]);
    expect(deriveChecklist({ phraseCount: 0, usageTotal: 0, folderCount: 1 }).map((i) => i.done)).toEqual([
      false,
      false,
      true,
    ]);
    expect(
      checklistDoneCount(deriveChecklist({ phraseCount: 1, usageTotal: 1, folderCount: 1 })),
    ).toBe(3);
  });

  it("StudioView sayıları gerçek durumdan verir", () => {
    expect(studioViewSource).toContain("phraseCount={activePhrases.length}");
    expect(studioViewSource).toContain("usageTotal={stats?.total_count ?? null}");
    expect(studioViewSource).toContain("folderCount={folders.length}");
  });
});

describe("tur arayüzü (R3.0g)", () => {
  it("üç adım, Step Track ve kontrol listesi işaretlemesi", () => {
    expect(modalSource).toContain("{step === 1 && (");
    expect(modalSource).toContain("{step === 2 && (");
    expect(modalSource).toContain("{step === 3 && (");
    expect(modalSource).not.toContain("step === 4");
    expect(modalSource).toContain('className="step-track"');
    expect(modalSource).toContain('className="step-track-fill"');
    expect(modalSource).toContain('"--fill": trackFill(step)');
    expect(modalSource).toContain("step-dot is-${state}");
    expect(modalSource).toContain('<ul role="list" className="checklist">');
    expect(modalSource).toContain('t("onboarding.taskDone")');
  });

  it("var olan içerik korunur ve tamamlama kalıcılaşır", () => {
    for (const key of [
      "onboarding.sleepTitle",
      "onboarding.step1Desc",
      "onboarding.nameLabel",
      "onboarding.feat1Title",
      "onboarding.feat2Title",
      "onboarding.feat3Title",
      "onboarding.readyNamed",
      "onboarding.readyHint",
    ]) {
      expect(modalSource).toContain(`"${key}"`);
    }
    expect(modalSource).toContain('invoke("complete_onboarding", { userName: userName.trim() })');
    expect(studioViewSource).toContain("onReplayOnboarding={() => setShowOnboarding(true)}");
  });

  it("erişilebilirlik: diyalog, odak tuzağı, Esc, adım etiketi, hata bildirimi", () => {
    expect(modalSource).toContain('role="dialog"');
    expect(modalSource).toContain('aria-modal="true"');
    expect(modalSource).toContain('role="progressbar"');
    expect(modalSource).toContain("aria-label={stepText}");
    expect(modalSource).toContain('t("onboarding.stepOf", stepLabelValues(step))');
    expect(modalSource).toContain('e.key === "Escape"');
    expect(modalSource).toContain('e.key !== "Tab"');
    expect(modalSource).toContain("aria-disabled={isFirstStep(step)}");
    expect(modalSource).toContain('role="alert"');
    expect(modalSource).toContain("catch (e)");
  });

  it("hareket yalnız ortak yay belirteçleriyle, azaltılmış harekette durağan, sabit renk yok", () => {
    expect(tourCss).toContain("transform var(--yay-sure) var(--yay-egri)");
    expect(tourCss).toContain("var(--yay-sure-kisa)");
    expect(tourCss).not.toContain("cubic-bezier(");
    expect(tourCss).not.toMatch(HARD_COLOR);
    const reduced = tourCss.slice(tourCss.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".step-track-fill");
    expect(reduced).toContain(".step-dot");
    expect(reduced).toContain(".checklist-box .ui-icon");
    expect(reduced).toContain(".checklist-label::after");
    expect(reduced).toContain("transition: none;");
    expect(reduced).toContain(".onboarding-step {\n    animation: none;");
  });

  it("tamamlanan madde yaylı tik ve üstü çizili yazı alır", () => {
    expect(tourCss).toContain(".checklist-item.is-done .checklist-box .ui-icon {\n  transform: scale(1);");
    expect(tourCss).toContain(".checklist-item.is-done .checklist-label::after {\n  transform: scaleX(1);");
    expect(tourCss).toContain(".step-dot.is-done .ui-icon {\n  transform: scale(1);");
    expect(tourCss).toContain(".step-dot.is-current {\n  transform: scale(1.3);");
  });

  it("çeviri anahtarları iki dilde de var", () => {
    const keys = [
      "onboarding.start",
      "onboarding.skip",
      "onboarding.stepOf",
      "onboarding.checklistTitle",
      "onboarding.task.phrase",
      "onboarding.task.expand",
      "onboarding.task.folder",
      "onboarding.taskDone",
      "onboarding.saveFailed",
    ];
    for (const dict of [tr, en] as Record<string, string>[]) {
      for (const k of keys) expect(dict[k], k).toBeTruthy();
    }
    expect((tr as Record<string, string>)["onboarding.stepOf"]).toBe("Adım {current} / {total}");
    expect((tr as Record<string, string>)["onboarding.skip"]).toBe("Atla");
    expect((tr as Record<string, string>)["onboarding.start"]).toBe("Bitti");
  });
});
