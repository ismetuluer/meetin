import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import islandCssRaw from "../island/island.css?raw";
import momentsCssRaw from "./moments.css?raw";
import designMomentsCssRaw from "../design/moments.css?raw";
import radialSource from "../island/RadialMenu.tsx?raw";
import islandAppSource from "../island/MascotIslandApp.tsx?raw";
import pointerSource from "../island/useMascotPointer.ts?raw";
import indicatorSource from "./EngineIndicator.tsx?raw";
import topbarSource from "./StudioTopbar.tsx?raw";
import dotsSource from "../design/LoadingDots.tsx?raw";
import csvSource from "./CsvImportModal.tsx?raw";
import settingsSource from "./SettingsView.tsx?raw";
import {
  RADIAL_ITEM_RADIUS,
  RADIAL_WINDOW_SIZE,
  layoutRadialItems,
  radialLabelCenter,
  radialStep,
} from "../island/radialLayout";
import { bellSwing } from "./microMotion";

const clean = (s: string) => s.replaceAll(String.fromCharCode(13), "");
const islandCss = clean(islandCssRaw);
const momentsCss = clean(momentsCssRaw);
const designMomentsCss = clean(designMomentsCssRaw);

function reducedBlock(css: string): string {
  const i = css.lastIndexOf("@media (prefers-reduced-motion: reduce)");
  expect(i).toBeGreaterThanOrEqual(0);
  return css.slice(i);
}

const SIZE = RADIAL_WINDOW_SIZE;
const INSET = 4 + RADIAL_ITEM_RADIUS;

type Arrangement = ReturnType<typeof layoutRadialItems>;

function allInside(sheepX: number, sheepY: number, r: Arrangement) {
  return r.points.every((p) => {
    const x = sheepX + p.dx;
    const y = sheepY + p.dy;
    return (
      x >= INSET - 1e-6 && x <= SIZE - INSET + 1e-6 && y >= INSET - 1e-6 && y <= SIZE - INSET + 1e-6
    );
  });
}

function minGapPx(r: Arrangement): number {
  let min = Infinity;
  for (let i = 0; i < r.points.length; i++) {
    for (let j = i + 1; j < r.points.length; j++) {
      min = Math.min(
        min,
        Math.hypot(r.points[i].dx - r.points[j].dx, r.points[i].dy - r.points[j].dy),
      );
    }
  }
  return min;
}

describe("dairesel menü yerleşimi (R3.0g)", () => {
  it("koyun ortadayken tam daire: 6 düğme 60 derece arayla, ilki üstte", () => {
    const r = layoutRadialItems({ count: 6, size: SIZE, sheepX: 150, sheepY: 150 });
    expect(r.fullCircle).toBe(true);
    expect(r.crowded).toBe(false);
    expect(r.radius).toBe(95);
    expect(r.points).toHaveLength(6);
    expect(r.points[0].angleDeg).toBeCloseTo(-90);
    expect(r.points[1].angleDeg - r.points[0].angleDeg).toBeCloseTo(60);
    expect(r.points[0].dx).toBeCloseTo(0);
    expect(r.points[0].dy).toBeCloseTo(-95);
    expect(allInside(150, 150, r)).toBe(true);
  });

  it("ekranın sol üst köşesinde (koyun pencerede 50,50) hepsi pencerenin içinde kalır", () => {
    const r = layoutRadialItems({ count: 6, size: SIZE, sheepX: 50, sheepY: 50 });
    expect(r.fullCircle).toBe(false);
    expect(r.crowded).toBe(false);
    expect(allInside(50, 50, r)).toBe(true);
    expect(minGapPx(r)).toBeGreaterThanOrEqual(RADIAL_ITEM_RADIUS * 2);
  });

  it("dört köşe ve dört kenarda da düğmeler pencere içinde ve birbirine binmeden dizilir", () => {
    const near = 50;
    const far = SIZE - 50;
    const mid = SIZE / 2;
    const spots: Array<[number, number]> = [
      [near, near],
      [far, near],
      [near, far],
      [far, far],
      [near, mid],
      [far, mid],
      [mid, near],
      [mid, far],
    ];
    for (const [x, y] of spots) {
      const r = layoutRadialItems({ count: 6, size: SIZE, sheepX: x, sheepY: y });
      expect(allInside(x, y, r), `${x},${y}`).toBe(true);
      expect(r.crowded, `${x},${y}`).toBe(false);
      expect(minGapPx(r), `${x},${y}`).toBeGreaterThanOrEqual(RADIAL_ITEM_RADIUS * 2);
    }
  });

  it("kenar yayında sıra saat yönünde artan açıdır ve düğme sayısı kadar nokta döner", () => {
    const r = layoutRadialItems({ count: 6, size: SIZE, sheepX: 50, sheepY: 150 });
    expect(r.points).toHaveLength(6);
    for (let i = 1; i < r.points.length; i++) {
      expect(r.points[i].angleDeg).toBeGreaterThan(r.points[i - 1].angleDeg);
    }
    expect(allInside(50, 150, r)).toBe(true);
  });

  it("uç durumlar: sıfır ve tek düğme", () => {
    expect(layoutRadialItems({ count: 0, size: SIZE, sheepX: 150, sheepY: 150 }).points).toEqual(
      [],
    );
    const one = layoutRadialItems({ count: 1, size: SIZE, sheepX: 50, sheepY: 50 });
    expect(one.points).toHaveLength(1);
    expect(allInside(50, 50, one)).toBe(true);
  });

  it("etiket düğmenin dışında ve pencere içinde kalır", () => {
    const top = radialLabelCenter({ dx: 0, dy: -95 }, 150, 150, SIZE, 40);
    expect(top.x).toBeCloseTo(150);
    expect(top.y).toBeLessThan(150 - 95);
    expect(top.y).toBeGreaterThanOrEqual(15);
    const corner = radialLabelCenter({ dx: -80, dy: -80 }, 50, 50, SIZE, 50);
    expect(corner.x).toBeGreaterThanOrEqual(54);
    expect(corner.y).toBeGreaterThanOrEqual(15);
  });

  it("klavyeyle gezinme dönerek sarar", () => {
    expect(radialStep(0, 6, 1)).toBe(1);
    expect(radialStep(5, 6, 1)).toBe(0);
    expect(radialStep(0, 6, -1)).toBe(5);
  });

  it("zil yalnız değer değişince sallanır", () => {
    expect(bellSwing(false, false)).toBeNull();
    expect(bellSwing(true, true)).toBeNull();
    expect(bellSwing(false, true)).toBe("pause");
    expect(bellSwing(true, false)).toBe("resume");
  });
});

describe("Radial Menu kaynak denetimi (R3.0g)", () => {
  it("sağ tık open_mascot_radial çağırır, hata ada bildirimine gider, eski dikey menü kalmaz", () => {
    expect(islandAppSource).toContain('invoke<RadialWindowLayout>("open_mascot_radial")');
    expect(islandAppSource).toContain("showNoticePill({ ok: false, text: String(err) }");
    expect(pointerSource).toContain("void openRadial();");
    expect(pointerSource).not.toContain('"menu"');
    expect(islandAppSource).not.toContain("renderMascotMenu");
    expect(islandCss).not.toContain(".mascot-menu");
  });

  it("altı eylem korunur ve ses eylemi başarısızlıkta geri alınır", () => {
    for (const cmd of [
      "toggle_pause",
      "open_studio_window",
      "set_mascot_prefs",
      "toggle_basketball_game",
      "toggle_mascot_visible",
      "quit_app",
    ]) {
      expect(radialSource).toContain(`invoke("${cmd}"`);
    }
    expect(radialSource).toContain("setSoundEnabled(!nextSound)");
    expect(radialSource).toContain("item.run().catch(onError)");
  });

  it("klavye: ilk düğmeye odak, oklar, Esc/boş alan/pencere odağı kaybı kapatır", () => {
    expect(radialSource).toContain("itemRefs.current[0]?.focus()");
    expect(radialSource).toContain('"ArrowRight"');
    expect(radialSource).toContain('"ArrowLeft"');
    expect(radialSource).toContain("radialStep(");
    expect(radialSource).toContain("e.target === e.currentTarget");
    expect(islandAppSource).toContain('mode !== "radial"');
    expect(islandAppSource).toContain('e.key === "Escape"');
    expect(islandAppSource).toContain('window.addEventListener("blur", onWindowBlur)');
  });

  it("düğmelerde simge, ipucu ve aria-label", () => {
    expect(radialSource).toContain("aria-label={item.label}");
    expect(radialSource).toContain("title={item.label}");
    expect(radialSource).toContain("<Icon name={item.icon}");
    expect(radialSource).toContain('role="menuitem"');
  });

  it("hareket ortak belirteçlerle, azaltılmışta kapalı", () => {
    expect(islandCss).toContain("animation: radial-out var(--yay-sure) var(--yay-egri) backwards");
    expect(islandCss).toContain("var(--yay-sure-kisa)");
    const reduced = reducedBlock(islandCss);
    expect(reduced).toContain(".radial-item");
    expect(reduced).toContain("animation: none");
    expect(reduced).toContain("transition: none");
  });

  it("i18n anahtarları iki dilde", () => {
    for (const k of ["mascot.radialAria", "mascot.radialClose", "csv.importing"] as const) {
      expect(tr[k].length).toBeGreaterThan(0);
      expect(en[k].length).toBeGreaterThan(0);
    }
  });
});

describe("Bell Toggle + Triple Pulse (R3.0g)", () => {
  it("üst çubukta anahtarın yanında; ilk çizimde sallanmaz, süs olarak gizli", () => {
    expect(topbarSource).toContain("<EngineIndicator paused={status.paused} />");
    expect(indicatorSource).toContain("bellSwing(prevPaused.current, paused)");
    expect(indicatorSource).toContain('aria-hidden="true"');
    expect(indicatorSource).toContain('paused ? "bellOff" : "bell"');
  });

  it("zil ve halkalar ortak belirteçlerle; azaltılmışta halka ve sallanma yok", () => {
    expect(momentsCss).toContain("bell-swing-pause calc(var(--yay-sure) * 2)");
    expect(momentsCss).toContain("engine-ring calc(var(--yay-sure) * 8) var(--yay-egri) infinite");
    expect(momentsCss).toContain("nth-child(3)");
    const reduced = reducedBlock(momentsCss);
    expect(reduced).toContain(".engine-bell[data-swing]");
    expect(reduced).toContain(".engine-dot.is-listening > i");
    expect(reduced).toContain("display: none");
  });
});

describe("Three Dot Bounce (R3.0g)", () => {
  it("LoadingDots durum rolü ve ad taşır, azaltılmışta durağan", () => {
    expect(dotsSource).toContain('role="status"');
    expect(dotsSource).toContain("aria-label={label}");
    expect(designMomentsCss).toContain(
      "dot-bounce calc(var(--yay-sure) * 3) var(--yay-egri) infinite",
    );
    expect(reducedBlock(designMomentsCss)).toContain(".loading-dots > i");
  });

  it("içe aktarma ve güncelleme denetiminde kullanılır", () => {
    expect(csvSource).toContain('{busy && <LoadingDots label={t("csv.importing")} />}');
    // Düğmede aynı yazı görünür: noktalar süs olarak (aria-hidden), çift okunmaz
    expect(settingsSource).toContain("<LoadingDots />");
    expect(dotsSource).toContain('aria-hidden="true"');
  });
});
