import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import momentsCssRaw from "./moments.css?raw";
import designMomentsCssRaw from "../design/moments.css?raw";
import toggleCssRaw from "../design/toggle.css?raw";
import toggleSource from "../design/Toggle.tsx?raw";
import holdSource from "../design/HoldButton.tsx?raw";
import odometerSource from "../design/Odometer.tsx?raw";
import iconSource from "../design/Icon.tsx?raw";
import phraseListSource from "./StudioPhraseList.tsx?raw";
import sidebarSource from "./StudioSidebar.tsx?raw";
import sideViewsSource from "./StudioSideViews.tsx?raw";
import copyMorphSource from "../design/CopyMorph.tsx?raw";
import fieldsSource from "./StudioEditorFields.tsx?raw";
import editorHookSource from "./useStudioEditor.ts?raw";
import viewSource from "./StudioView.tsx?raw";
import {
  COPIED_ICON_MS,
  HOLD_CONFIRM_MS,
  HOLD_REDUCED_STEPS,
  STAGGER_MAX_ROWS,
  STAGGER_STEP_MS,
  holdDisplayProgress,
  holdProgress,
  isAbbrConflictMessage,
  odometerDigits,
  splitAroundNumber,
  staggerDelayMs,
  viewKeyOf,
} from "./microMotion";

const clean = (s: string) => s.replaceAll(String.fromCharCode(13), "");
const momentsCss = clean(momentsCssRaw);
const designMomentsCss = clean(designMomentsCssRaw);
const toggleCss = clean(toggleCssRaw);

/** Dosyadaki son `prefers-reduced-motion` bloğunun metni. */
function reducedBlock(css: string): string {
  const i = css.lastIndexOf("@media (prefers-reduced-motion: reduce)");
  expect(i).toBeGreaterThanOrEqual(0);
  return css.slice(i);
}

// R3.0g: seçilen 8 mikro animasyon (Saul).

describe("saf mantık (R3.0g)", () => {
  it("stagger gecikmesi adımlıdır ve ilk satırlarla sınırlıdır", () => {
    expect(staggerDelayMs(0)).toBe(0);
    expect(staggerDelayMs(1)).toBe(STAGGER_STEP_MS);
    expect(staggerDelayMs(STAGGER_MAX_ROWS - 1)).toBe((STAGGER_MAX_ROWS - 1) * STAGGER_STEP_MS);
    expect(staggerDelayMs(STAGGER_MAX_ROWS)).toBeNull();
    expect(staggerDelayMs(500)).toBeNull();
    expect(staggerDelayMs(-1)).toBeNull();
    expect(staggerDelayMs(1.5)).toBeNull();
  });

  it("görünüm kimliği yalnız görünüm ve klasörle değişir", () => {
    expect(viewKeyOf({ kind: "all" })).toBe("all");
    expect(viewKeyOf({ kind: "trash" })).toBe("trash");
    expect(viewKeyOf({ kind: "folder", folderId: 3 })).toBe("folder:3");
    expect(viewKeyOf({ kind: "folder", folderId: 4 })).not.toBe(
      viewKeyOf({ kind: "folder", folderId: 3 }),
    );
  });

  it("kısaltma çakışması iletilerini tanır", () => {
    expect(isAbbrConflictMessage("Geçersiz veri: Bu kısaltma zaten mevcut: ab")).toBe(true);
    expect(isAbbrConflictMessage("Geçersiz veri: Bu kısaltma bir klasörde kullanılıyor: ab")).toBe(
      true,
    );
    expect(isAbbrConflictMessage("Geçersiz veri: İçerik boş")).toBe(false);
  });

  it("basılı tutma ilerlemesi 0..1 arasında kalır ve hareket azaltmada kademelenir", () => {
    expect(holdProgress(0)).toBe(0);
    expect(holdProgress(-5)).toBe(0);
    expect(holdProgress(HOLD_CONFIRM_MS / 2)).toBeCloseTo(0.5);
    expect(holdProgress(HOLD_CONFIRM_MS)).toBe(1);
    expect(holdProgress(HOLD_CONFIRM_MS * 3)).toBe(1);
    expect(holdProgress(100, 0)).toBe(0);
    expect(holdDisplayProgress(0.37, false)).toBe(0.37);
    expect(holdDisplayProgress(0.37, true)).toBe(1 / HOLD_REDUCED_STEPS);
    expect(holdDisplayProgress(0.99, true)).toBe((HOLD_REDUCED_STEPS - 1) / HOLD_REDUCED_STEPS);
    expect(holdDisplayProgress(1, true)).toBe(1);
  });

  it("odometer haneleri en anlamlıdan başlar; geçersiz değer 0 olur", () => {
    expect(odometerDigits(0)).toEqual([0]);
    expect(odometerDigits(128)).toEqual([1, 2, 8]);
    expect(odometerDigits(9.9)).toEqual([9]);
    expect(odometerDigits(-4)).toEqual([0]);
    expect(odometerDigits(Number.NaN)).toEqual([0]);
  });

  it("{count} çevirisi sayıdan önce/sonra metne ayrılır", () => {
    expect(splitAroundNumber("{count} genişletme")).toEqual(["", " genişletme"]);
    expect(splitAroundNumber("Expanded {count} times")).toEqual(["Expanded ", " times"]);
    expect(splitAroundNumber("yok")).toEqual(["yok", ""]);
    expect(splitAroundNumber(tr["studio.weeklyExpansions"])[1]).toContain("genişletme");
    expect(splitAroundNumber(en["studio.weeklyExpansions"]).join("")).not.toContain("{count}");
  });
});

describe("kaynak denetimi (R3.0g)", () => {
  it("animasyonlar yalnız ortak yay belirteçlerini kullanır, sabit renk ve kendi eğrisi yok", () => {
    for (const css of [momentsCss, designMomentsCss, toggleCss]) {
      expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
      expect(css).not.toContain("cubic-bezier");
    }
    expect(momentsCss).toContain("var(--yay-sure-kisa) var(--yay-egri)");
    expect(momentsCss).toContain("var(--yay-sure) var(--yay-egri)");
    expect(designMomentsCss).toContain("var(--yay-sure) var(--yay-egri)");
    expect(toggleCss).toContain("toggle-stretch var(--yay-sure) var(--yay-egri)");
  });

  it("her animasyonun hareket azaltma geçersiz kılması var", () => {
    const m = reducedBlock(momentsCss);
    for (const sel of [
      ".swipe-row-wrap.is-stagger-in",
      ".nav-count.is-bump",
      '[data-shake="on"]',
      ".command-search-pill",
      ".copy-morph > .ui-icon",
    ]) {
      expect(m).toContain(sel);
    }
    expect(reducedBlock(designMomentsCss)).toContain(".odometer-strip");
    expect(reducedBlock(toggleCss)).toContain('.meetin-toggle[data-stretch="on"]::after');
  });

  it("Stagger Rows: görünüm anahtarı değişince başlar, arama/yeniden çizimde değil", () => {
    expect(phraseListSource).toContain("viewKeyOf(view)");
    expect(phraseListSource).toContain("lastViewKeyRef.current === viewKey");
    expect(phraseListSource).toContain("staggerDelayMs(index)");
    expect(phraseListSource).toContain("is-stagger-in");
  });

  it("Cart Badge: bırakma sayacı klasör sayısını yeniden zıplatır", () => {
    expect(viewSource).toContain("seq: (f?.seq ?? 0) + 1");
    expect(viewSource).toContain("flashSeq={flash?.seq ?? 0}");
    expect(sidebarSource).toContain("`bump-${flashSeq}`");
    expect(sidebarSource).toContain("is-bump");
  });

  it("Code Shake: kısaltma kutusu ve klasör kısaltma kutusu çakışmada sallanır", () => {
    expect(editorHookSource).toContain("if (isAbbrConflictMessage(message)) setAbbrShake");
    expect(fieldsSource).toContain("useShake<HTMLDivElement>(abbrShake)");
    expect(viewSource).toContain("setFolderAbbrShake((n) => n + 1)");
    expect(sidebarSource).toContain("useShake<HTMLInputElement>(folderAbbrShake)");
  });

  it("Rubber Search: odakta genişler", () => {
    expect(momentsCss).toContain(".command-search-pill:focus-visible");
    expect(momentsCss).toContain("min-width var(--yay-sure) var(--yay-egri)");
  });

  it("Copy Button: kopyalayınca simge tike döner ve süre sonunda geri gelir", () => {
    expect(iconSource).toContain("copy:");
    expect(sideViewsSource).toContain("COPIED_ICON_MS");
    expect(copyMorphSource).toContain('name="check"');
    expect(sideViewsSource).toContain("<CopyMorph");
    expect(sideViewsSource).toContain("copiedId === item.id");
    expect(COPIED_ICON_MS).toBe(1200);
  });

  it("Stretch Toggle: değişimde top esner", () => {
    expect(toggleSource).toContain('el.dataset.stretch = "on"');
    expect(toggleSource).toContain("onChange?.(e)");
    expect(toggleCss).toContain("@keyframes toggle-stretch");
  });

  it("Hold to Confirm: çöp boşaltma basılı tutarak, klavyeyle de, adı yönergeli", () => {
    expect(phraseListSource).toContain("<HoldButton");
    expect(phraseListSource).toContain('label={t("studio.emptyTrashHold")}');
    expect(phraseListSource).not.toContain("onClick={() => void handleEmptyTrash");
    expect(holdSource).toContain("onPointerDown");
    expect(holdSource).toContain('e.key === "Enter" || e.key === " "');
    expect(holdSource).toContain("aria-label={label}");
    expect(holdSource).toContain("holdDisplayProgress(p, reduced)");
    expect(holdSource).toContain("prefers-reduced-motion: reduce");
    expect(tr["studio.emptyTrashHold"]).toContain("basılı tutun");
    expect(en["studio.emptyTrashHold"]).toContain("hold");
  });

  it("Odometer: kayan haneler gizli, düz sayı ekran okuyucuya açık", () => {
    expect(odometerSource).toContain('aria-hidden="true"');
    expect(odometerSource).toContain("odometer-plain");
    expect(sidebarSource).toContain("<Odometer value={stats?.week_count ?? 0} />");
  });
});
