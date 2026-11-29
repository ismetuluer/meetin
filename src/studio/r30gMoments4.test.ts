import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import editorSource from "./StudioEditor.tsx?raw";
import editorHookSource from "./useStudioEditor.ts?raw";
import flashSource from "./useFlash.ts?raw";
import sideViewsSource from "./StudioSideViews.tsx?raw";
import stackSource from "../design/StackPanel.tsx?raw";
import stackCssRaw from "../design/stackPanel.css?raw";
import copyMorphSource from "../design/CopyMorph.tsx?raw";
import momentsCssRaw from "./moments.css?raw";
import {
  COPIED_ICON_MS,
  STACK_FAN_DEPTH,
  STACK_PEEK,
  STACK_STEP_PX,
  TADA_MS,
  barHeightPercent,
  bucketLabel,
  currentBucketCount,
  depthLayer,
  flashTriggered,
  statNumber,
} from "./microMotion";

const clean = (s: string) => s.replaceAll(String.fromCharCode(13), "");
const momentsCss = clean(momentsCssRaw);
const stackCss = clean(stackCssRaw);
const HARD_COLOR = /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i;

function reducedBlock(css: string): string {
  const i = css.lastIndexOf("@media (prefers-reduced-motion: reduce)");
  expect(i).toBeGreaterThanOrEqual(0);
  return css.slice(i);
}

describe("Tada: kayıt geri bildirimi (R3.0g)", () => {
  it("yalnız sayaç artınca tetiklenir; açılışta ve eşitlikte değil", () => {
    expect(flashTriggered(0, 0)).toBe(false);
    expect(flashTriggered(0, 1)).toBe(true);
    expect(flashTriggered(3, 4)).toBe(true);
    expect(flashTriggered(4, 4)).toBe(false);
    expect(flashTriggered(5, 4)).toBe(false);
  });

  it("süreler: rozet tada'dan uzun kalır, tik 1200 ms", () => {
    expect(TADA_MS).toBeGreaterThan(COPIED_ICON_MS);
    expect(COPIED_ICON_MS).toBe(1200);
  });

  it("sayaç yalnız kayıt başarısında artar; rozet düzenleyicide gösterilir", () => {
    const success = editorHookSource.indexOf("setSavedTick((n) => n + 1)");
    expect(success).toBeGreaterThan(0);
    // tanım dışında tek kullanım: başarı dönüşünden hemen önce, catch yolunda değil
    expect(editorHookSource.lastIndexOf("setSavedTick((n) => n + 1)")).toBe(success);
    expect(editorHookSource.slice(success, success + 80)).toContain("return true");
    expect(editorSource).toContain("useFlash(savedTick, TADA_MS)");
    expect(editorSource).toContain('className="saved-pill"');
    expect(editorSource).toContain("key={savedTick}");
    expect(editorSource).toContain('role="status"');
    expect(flashSource).toContain("flashTriggered(prevRef.current, tick)");
  });

  it("rozet ortak yay belirteçleriyle oynar, sabit renk yok, hareket azaltmada kapalı", () => {
    expect(momentsCss).toContain("animation: tada-pop var(--yay-sure) var(--yay-egri) both");
    expect(momentsCss).toContain("tada-wiggle calc(var(--yay-sure) * 2)");
    expect(momentsCss).not.toMatch(HARD_COLOR);
    expect(momentsCss).not.toContain("cubic-bezier");
    const reduced = reducedBlock(momentsCss);
    expect(reduced).toContain(".saved-pill");
    expect(reduced).toContain(".saved-pill > .ui-icon");
    expect(reduced).toContain("animation: none");
  });
});

describe("Copy Button: kopyasını oluştur (R3.0g)", () => {
  it("başarılı çoğaltma sayacı artar; düğme simgesi CopyMorph ile tike döner", () => {
    expect(editorHookSource).toContain("setDuplicatedTick((n) => n + 1)");
    expect(editorSource).toContain("useFlash(duplicatedTick, COPIED_ICON_MS)");
    expect(editorSource).toContain("<CopyMorph done={duplicatedFlash} size={15} />");
    // çoğaltma yeni taslak açar (id null): tik süresince düğme görünür kalır
    expect(editorSource).toContain("draft.id !== null || duplicatedFlash");
    expect(editorSource).toContain('aria-label={t("studio.duplicate")}');
  });

  it("pano kopyala düğmesiyle aynı bileşeni paylaşır", () => {
    expect(sideViewsSource).toContain("<CopyMorph done={copiedId === item.id}");
    expect(copyMorphSource).toContain('name="copy"');
    expect(copyMorphSource).toContain('name="check"');
    expect(momentsCss).toContain("var(--copy-morph-size, 12px)");
  });
});

describe("Depth Stack: sürüm geçmişi (R3.0g)", () => {
  it("yığılıyken: üst kart tam, arkadakiler küçük ve kaymış, ikiden sonrası gizli", () => {
    expect(depthLayer(0, 5, false)).toMatchObject({ y: 0, scale: 1, opacity: 1, z: 5, delayMs: 0 });
    expect(depthLayer(1, 5, false)).toMatchObject({ y: 7, scale: 0.96, opacity: 0.75 });
    expect(depthLayer(2, 5, false)).toMatchObject({ y: 14, scale: 0.92, opacity: 0.5 });
    expect(depthLayer(3, 5, false)).toMatchObject({ y: 14, scale: 0.92, opacity: 0 });
    expect(STACK_PEEK).toBe(2);
  });

  it("açılınca: listeye dağılır, derinlik arttıkça az küçülür, sıralı gecikme gelir", () => {
    const l0 = depthLayer(0, 20, true);
    const l1 = depthLayer(1, 20, true);
    const l3 = depthLayer(3, 20, true);
    expect(l0).toMatchObject({ y: 0, scale: 1, opacity: 1, delayMs: 0 });
    expect(l1.y).toBe(STACK_STEP_PX);
    expect(l1.scale).toBeLessThan(1);
    expect(l3.scale).toBeLessThan(l1.scale);
    expect(l3.opacity).toBeLessThan(l1.opacity);
    expect(l1.delayMs).toBe(25);
    expect(l3.delayMs).toBe(75);
    // derinlik sınırı: çok derindeki kartlar daha fazla küçülmez ve okunur kalır
    const deep = depthLayer(15, 20, true);
    expect(deep.scale).toBe(depthLayer(STACK_FAN_DEPTH, 20, true).scale);
    expect(deep.opacity).toBeGreaterThanOrEqual(0.8);
    expect(deep.delayMs).toBe(0);
    // üstteki kart her zaman üstte
    expect(depthLayer(0, 20, true).z).toBeGreaterThan(depthLayer(1, 20, true).z);
  });

  it("StackPanel katmanı ortak fonksiyondan alır; üzerine gelinen/odaklanan kart kalkar", () => {
    expect(stackSource).toContain("depthLayer(i, items.length, fanned)");
    expect(stackSource).toContain("inert={!fanned}");
    expect(stackSource).toContain("onAction(item.id)");
    expect(stackCss).toContain(".meetin-stack-card:hover");
    expect(stackCss).toContain(".meetin-stack-card:focus-within");
    expect(stackCss).toContain("translate: 0 -3px");
    expect(stackCss).toContain("translate var(--yay-sure-kisa) var(--yay-egri)");
    expect(stackCss).not.toMatch(HARD_COLOR);
    expect(stackCss).not.toContain("cubic-bezier");
  });

  it("hareket azaltmada kart geçişleri kapalı", () => {
    const reduced = reducedBlock(stackCss);
    expect(reduced).toContain(".meetin-stack-card");
    expect(reduced).toContain("transition: none");
  });
});

describe("İstatistikler: Odometer ve sekmeler (R3.0g)", () => {
  it("dönem etiketi: gün → ayın günü, hafta → gün.ay, ay → kısa ay adı", () => {
    expect(bucketLabel("2026-11-29", "day", "tr")).toBe("29");
    expect(bucketLabel("2026-11-23", "week", "tr")).toBe("23.11");
    expect(bucketLabel("2026-03-01", "month", "tr")).toBe("Mar");
    expect(bucketLabel("bozuk", "day", "tr")).toBe("bozuk");
  });

  it("başlık sayısı içinde bulunulan dönem (dizinin sonu); boş dizi 0", () => {
    expect(currentBucketCount([{ start: "a", count: 2 }, { start: "b", count: 7 }])).toBe(7);
    expect(currentBucketCount([])).toBe(0);
  });

  it("kesirli dakika en yakın tam sayıya yuvarlanır; geçersiz ve negatif 0", () => {
    expect(statNumber(12.4)).toBe(12);
    expect(statNumber(12.5)).toBe(13);
    expect(statNumber(0.2)).toBe(0);
    expect(statNumber(-3)).toBe(0);
    expect(statNumber(Number.NaN)).toBe(0);
    expect(statNumber(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("çubuk yüksekliği en büyük değere göre; sıfır boş, küçük pozitif görünür", () => {
    expect(barHeightPercent(10, 10)).toBe(100);
    expect(barHeightPercent(5, 10)).toBe(50);
    expect(barHeightPercent(0, 10)).toBe(0);
    expect(barHeightPercent(3, 0)).toBe(0);
    expect(barHeightPercent(-1, 10)).toBe(0);
    expect(barHeightPercent(1, 1000)).toBe(6);
    expect(barHeightPercent(50, 10)).toBe(100);
  });

  it("büyük sayılar Odometer, sekmeler SegmentedControl; çubuklar erişilebilir özet taşır", () => {
    expect(sideViewsSource).toContain("<Odometer value={statNumber(currentBucketCount(series))} />");
    expect(sideViewsSource).toContain("<Odometer value={statNumber(stats?.total_count ?? 0)} />");
    // Gün / Hafta / Ay sütunları arka uçtaki dönem dizisinden (Saul seçimi)
    expect(sideViewsSource).toContain('invoke<UsageBucket[]>("get_usage_series", { range })');
    expect(sideViewsSource).toContain('{ value: "month", label: t("studio.statsRangeMonth") }');
    expect(sideViewsSource).toContain("<Odometer value={statNumber(stats?.saved_minutes ?? 0)} />");
    expect(sideViewsSource).toContain("<Odometer value={statNumber(stats?.active_phrases ?? 0)} />");
    expect(sideViewsSource).not.toContain("<strong>{stats?.today_count");
    expect(sideViewsSource).toContain("<SegmentedControl");
    expect(sideViewsSource).toContain('role="img"');
    expect(sideViewsSource).toContain('t("studio.statsSeriesAria"');
    expect(sideViewsSource).toContain("key={range}");
  });

  it("çubuklar ortak yayla sırayla büyür; hareket azaltmada kapalı", () => {
    expect(momentsCss).toContain("animation: bar-grow var(--yay-sure) var(--yay-egri) both");
    expect(momentsCss).toContain("animation-delay: var(--bar-delay, 0ms)");
    expect(reducedBlock(momentsCss)).toContain(".stats-bar");
  });
});

describe("i18n (R3.0g)", () => {
  it("yeni anahtarlar iki dilde de dolu", () => {
    const trMap = tr as Record<string, string>;
    const enMap = en as Record<string, string>;
    for (const key of [
      "studio.savedPill",
      "studio.statsRangeLabel",
      "studio.statsActivePhrases",
      "studio.statsSeriesAria",
      "studio.statsRangeDay",
      "studio.statsRangeWeek",
      "studio.statsRangeMonth",
      "studio.statsThisMonth",
    ]) {
      expect(trMap[key]).toBeTruthy();
      expect(enMap[key]).toBeTruthy();
    }
    expect(trMap["studio.statsSeriesAria"]).toContain("{summary}");
    expect(enMap["studio.statsSeriesAria"]).toContain("{summary}");
  });
});
