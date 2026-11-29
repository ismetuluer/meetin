import updateRs from "../../src-tauri/src/commands/update.rs?raw";
import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import segmentedSource from "../design/SegmentedControl.tsx?raw";
import segmentedCssRaw from "../design/segmented.css?raw";
import sliderSource from "../design/NotchSlider.tsx?raw";
import sliderCssRaw from "../design/notchSlider.css?raw";
import ringSource from "../design/DownloadRing.tsx?raw";
import momentsCssRaw from "../design/moments.css?raw";
import settingsCssRaw from "./settings.css?raw";
import settingsSource from "./SettingsView.tsx?raw";
import appearanceSource from "./AppearanceSettings.tsx?raw";
import {
  RING_CIRCUMFERENCE,
  nearestNotch,
  notchFraction,
  notchValues,
  ringDashOffset,
  segmentHighlight,
} from "./microMotion";

const clean = (s: string) => s.replaceAll(String.fromCharCode(13), "");
const segmentedCss = clean(segmentedCssRaw);
const sliderCss = clean(sliderCssRaw);
const momentsCss = clean(momentsCssRaw);
const settingsCss = clean(settingsCssRaw);

function reducedBlock(css: string): string {
  const i = css.lastIndexOf("@media (prefers-reduced-motion: reduce)");
  expect(i).toBeGreaterThanOrEqual(0);
  return css.slice(i);
}

describe("Align Switch geometrisi (R3.0g)", () => {
  const boxes = [
    { left: 2, width: 40 },
    { left: 44, width: 52 },
    { left: 98, width: 0 },
  ];

  it("seçili seçeneğin sol kenarı ve genişliği", () => {
    expect(segmentHighlight(boxes, 1)).toEqual({ left: 44, width: 52 });
  });

  it("seçili yok, aralık dışı ya da ölçülmemiş (genişlik 0) ise vurgu yok", () => {
    expect(segmentHighlight(boxes, -1)).toBeNull();
    expect(segmentHighlight(boxes, 5)).toBeNull();
    expect(segmentHighlight(boxes, 2)).toBeNull();
    expect(segmentHighlight([], 0)).toBeNull();
  });
});

describe("Notch Slider mantığı (R3.0g)", () => {
  it("çentikler min'den başlar, max hep çentiktir", () => {
    expect(notchValues(65, 100, 5)).toEqual([65, 70, 75, 80, 85, 90, 95, 100]);
    expect(notchValues(0, 10, 4)).toEqual([0, 4, 8, 10]);
    expect(notchValues(5, 5, 1)).toEqual([5]);
    expect(notchValues(0, 10, 0)).toEqual([0]);
  });

  it("bırakınca en yakın çentiğe oturur; eşitlikte küçük olan", () => {
    expect(nearestNotch(83, 65, 100, 5)).toBe(85);
    expect(nearestNotch(82, 65, 100, 5)).toBe(80);
    expect(nearestNotch(82.5, 65, 100, 5)).toBe(80);
    expect(nearestNotch(85, 65, 100, 5)).toBe(85);
  });

  it("aralığın dışı kenar çentiğe çekilir; son çentik max'tır", () => {
    expect(nearestNotch(10, 65, 100, 5)).toBe(65);
    expect(nearestNotch(500, 65, 100, 5)).toBe(100);
    expect(nearestNotch(9.5, 0, 10, 4)).toBe(10);
  });

  it("değerin sürgü boyunca konumu 0..1", () => {
    expect(notchFraction(65, 65, 100)).toBe(0);
    expect(notchFraction(100, 65, 100)).toBe(1);
    expect(notchFraction(82.5, 65, 100)).toBeCloseTo(0.5);
    expect(notchFraction(200, 65, 100)).toBe(1);
    expect(notchFraction(1, 5, 5)).toBe(0);
  });
});

describe("Download Ring mantığı (R3.0g)", () => {
  it("yüzdeden dash offset: %0 gizli, %100 tam, arası orantılı", () => {
    expect(ringDashOffset(0)).toBeCloseTo(RING_CIRCUMFERENCE);
    expect(ringDashOffset(100)).toBeCloseTo(0);
    expect(ringDashOffset(50)).toBeCloseTo(RING_CIRCUMFERENCE / 2);
    expect(ringDashOffset(25, 100)).toBeCloseTo(75);
  });

  it("aralık dışı ve geçersiz yüzde kırpılır", () => {
    expect(ringDashOffset(-20)).toBeCloseTo(RING_CIRCUMFERENCE);
    expect(ringDashOffset(250)).toBeCloseTo(0);
    expect(ringDashOffset(Number.NaN)).toBeCloseTo(RING_CIRCUMFERENCE);
  });
});

describe("SegmentedControl her yerde kullanılır", () => {
  it("eski elle yazılmış seçenek grubu işaretlemesi kalmadı", () => {
    for (const src of [settingsSource, appearanceSource]) {
      expect(src).not.toContain('className="segmented-control"');
      expect(src).not.toContain("seg-btn");
    }
  });

  it("Görünüm'de 3, Ayarlar'da 2 kullanım (dil radiogroup dahil)", () => {
    expect(appearanceSource.match(/<SegmentedControl/g)).toHaveLength(3);
    expect(settingsSource.match(/<SegmentedControl/g)).toHaveLength(2);
    expect(settingsSource).toContain('ariaLabel={t("settings.languageTitle")}');
  });

  it("radiogroup anlamı, ok tuşları ve sekme durağı korunur", () => {
    expect(segmentedSource).toContain('role="radiogroup"');
    expect(segmentedSource).toContain('role="radio"');
    expect(segmentedSource).toContain("aria-checked");
    expect(segmentedSource).toContain("ArrowRight");
    expect(segmentedSource).toContain("ArrowLeft");
    expect(segmentedSource).toContain("tabIndex");
  });

  it("konum ölçülür, boyut değişimi izlenir, ilk çizimde kayma yok", () => {
    expect(segmentedSource).toContain("ResizeObserver");
    expect(segmentedSource).toContain("offsetLeft");
    expect(segmentedSource).toContain("segmentHighlight");
    expect(segmentedSource).toContain('dataset.ready = "on"');
    // geçiş yalnız hazır olduktan sonra
    expect(segmentedCss).toContain('.segmented-control[data-ready="on"] .seg-highlight');
    const base = segmentedCss.slice(0, segmentedCss.indexOf('.segmented-control[data-ready="on"]'));
    expect(base).not.toContain("transition");
  });

  it("yay belirteçleri kullanılır, kendi eğri/süre yok; azaltılmış harekette kapalı", () => {
    expect(segmentedCss).toContain("var(--yay-egri)");
    expect(segmentedCss).toContain("var(--yay-sure-kisa)");
    expect(segmentedCss).not.toMatch(/cubic-bezier|\bease\b|\d+ms/);
    expect(reducedBlock(segmentedCss)).toContain("transition: none");
  });

  it("eski stiller settings.css'ten taşındı", () => {
    expect(settingsCss).not.toContain(".segmented-control");
    expect(settingsCss).not.toContain(".seg-btn");
  });
});

describe("Notch Slider kullanımı", () => {
  it("saydamlık sürgüsü NotchSlider; elle range girdisi kalmadı (renk tonu sürgüsü sürekli)", () => {
    expect(appearanceSource).toContain("<NotchSlider");
    expect(appearanceSource.match(/type="range"/g)).toHaveLength(1);
    expect(appearanceSource).toContain('className="hue-slider"');
  });

  it("yerel range girdisi, step/min/max ve ad korunur; çentikler çizilir", () => {
    expect(sliderSource).toContain('type="range"');
    expect(sliderSource).toContain("min={min}");
    expect(sliderSource).toContain("max={max}");
    expect(sliderSource).toContain("step={step}");
    expect(sliderSource).toContain("aria-label={ariaLabel}");
    expect(sliderSource).toContain("notchValues");
    expect(sliderSource).toContain("nearestNotch");
    expect(sliderSource).toContain("notch-bubble");
  });

  it("yalnız fare/dokunma bırakılınca çentiğe oturur; klavye ince adım", () => {
    expect(sliderSource).toContain("onPointerUp={release}");
    expect(sliderSource).toContain("onPointerCancel={release}");
    expect(sliderSource).not.toContain("onKeyUp");
  });

  it("yay belirteçleri, azaltılmış hareket ve sabit renk yok", () => {
    expect(sliderCss).toContain("var(--yay-egri)");
    expect(sliderCss).toContain("var(--yay-sure)");
    expect(sliderCss).not.toMatch(/cubic-bezier|\bease\b|\d+ms/);
    const reduced = reducedBlock(sliderCss);
    expect(reduced).toContain(".notch-thumb");
    expect(reduced).toContain("transition: none");
    expect(sliderCss).toContain('[data-dragging="on"] .notch-thumb');
  });
});

describe("Download Ring kullanımı", () => {
  it("güncelleme indirilirken halka gösterilir, kayıtlı ad ile", () => {
    expect(settingsSource).toContain("<DownloadRing");
    expect(settingsSource).toContain("<DownloadRing percent={downloadPercent}");
    // Yüzde arka uçtaki indirme geri çağrısından gelir (update-download-progress)
    expect(settingsSource).toContain('listen<number>("update-download-progress"');
    expect(updateRs).toContain('emit("update-download-progress", p)');
    expect(settingsSource).toContain('t("settings.updateRingLabel")');
  });

  it("progressbar rolü; yüzde varsa aria-valuenow, yoksa belirsiz", () => {
    expect(ringSource).toContain('role="progressbar"');
    expect(ringSource).toContain("aria-valuenow");
    expect(ringSource).toContain("aria-valuemin");
    expect(ringSource).toContain("aria-valuemax");
    expect(ringSource).toContain("is-indeterminate");
    expect(ringSource).toContain("ringDashOffset");
  });

  it("dönüş yay belirteçleriyle, azaltılmış harekette durağan", () => {
    expect(momentsCss).toMatch(/\.ring-arc\.is-indeterminate \{[^}]*calc\(var\(--yay-sure\) \* 3\) var\(--yay-egri\)/);
    const reduced = reducedBlock(momentsCss);
    expect(reduced).toContain(".ring-arc.is-indeterminate");
    expect(reduced).toContain("animation: none");
  });
});

describe("Geri yükleme: basılı tutarak onay", () => {
  it("HoldButton kullanılır, iki adımlı onay ve eski durum kalktı", () => {
    expect(settingsSource).toContain('import { HoldButton } from "../design/HoldButton"');
    expect(settingsSource).toContain('label={t("settings.restoreHold")}');
    expect(settingsSource).toContain("onConfirm={() => void handleRestore(b.filename)}");
    expect(settingsSource).not.toContain("confirmRestore");
    expect(settingsSource).not.toContain("setConfirmRestore");
  });

  it("başarı ve hata yolu korunur", () => {
    const start = settingsSource.indexOf("const handleRestore");
    const body = settingsSource.slice(start, start + 700);
    expect(body).toContain('invoke<BackupFileInfo>("restore_backup"');
    expect(body).toContain('t("settings.restoreDone"');
    expect(body).toContain("setErrMsg(String(e))");
  });
});

describe("i18n anahtarları iki dilde", () => {
  const keys = ["settings.restoreHold", "settings.updateRingLabel"] as const;
  it("yeni anahtarlar tr ve en'de dolu; eski onay anahtarı kalktı", () => {
    for (const k of keys) {
      expect((tr as Record<string, string>)[k]).toBeTruthy();
      expect((en as Record<string, string>)[k]).toBeTruthy();
    }
    expect(tr).not.toHaveProperty("settings.confirmRestoreBtn");
    expect(en).not.toHaveProperty("settings.confirmRestoreBtn");
    expect(tr["settings.restoreHold"]).toBe("Geri yükle: basılı tutun");
  });
});
