import { describe, expect, it } from "vitest";
import {
  EDITOR_MIN_PX,
  LIST_MAX_PX,
  LIST_MIN_PX,
  SIDEBAR_COLLAPSED_PX,
  SIDEBAR_DEFAULT_PX,
  SIDEBAR_MAX_PX,
  SIDEBAR_MIN_PX,
  clampListWidth,
  clampSidebarWidth,
  defaultListWidth,
  resolveLayout,
  sanitizeWidth,
  type PanelLayoutInput,
} from "./panelLayout";

const base: PanelLayoutInput = {
  windowWidth: 1280,
  sidebarCollapsed: false,
  editorCollapsed: false,
  wideView: false,
  narrow: false,
};

describe("sütun genişlikleri (R4.10)", () => {
  it("kenar çubuğu kendi sınırlarında kalır", () => {
    expect(clampSidebarWidth(50, 1400)).toBe(SIDEBAR_MIN_PX);
    expect(clampSidebarWidth(900, 1400)).toBe(SIDEBAR_MAX_PX);
    expect(clampSidebarWidth(250, 1400)).toBe(250);
  });

  it("dar pencerede kenar çubuğu, liste ve düzenleyici asgarisini ezmez", () => {
    // 1000 - 240 - 360 = 400 -> sınır 360'ta; 800 px'te 200'e düşer
    expect(clampSidebarWidth(360, 800)).toBe(800 - LIST_MIN_PX - EDITOR_MIN_PX);
    // Çok dar pencerede asgari genişlikten aşağı inmez
    expect(clampSidebarWidth(360, 700)).toBe(SIDEBAR_MIN_PX);
  });

  it("liste genişliği düzenleyiciye en az 360 px bırakır", () => {
    expect(clampListWidth(900, 1280, 224)).toBe(LIST_MAX_PX);
    expect(clampListWidth(900, 1000, 224)).toBe(1000 - 224 - EDITOR_MIN_PX);
    expect(clampListWidth(100, 1280, 224)).toBe(LIST_MIN_PX);
    expect(clampListWidth(2000, 3000, 224)).toBe(LIST_MAX_PX);
    expect(clampListWidth(300, 1280, 224)).toBe(300);
  });

  it("varsayılan liste genişliği eski clamp(240, 28vw, 360) ile aynı", () => {
    expect(defaultListWidth(600)).toBe(LIST_MIN_PX);
    expect(defaultListWidth(1000)).toBe(280);
    expect(defaultListWidth(2400)).toBe(360);
  });

  it("kayıtlı değerler doğrulanır: geçersiz olan varsayılana düşer", () => {
    expect(sanitizeWidth("abc", 100, 200)).toBeUndefined();
    expect(sanitizeWidth(NaN, 100, 200)).toBeUndefined();
    expect(sanitizeWidth(undefined, 100, 200)).toBeUndefined();
    expect(sanitizeWidth(null, 100, 200)).toBeUndefined();
    expect(sanitizeWidth(50, 100, 200)).toBe(100);
    expect(sanitizeWidth(999, 100, 200)).toBe(200);
    expect(sanitizeWidth(150.4, 100, 200)).toBe(150);
  });

  it("varsayılan yerleşim: kenar çubuğu 224, liste pencereye göre", () => {
    const l = resolveLayout(base);
    expect(l.sidebarPx).toBe(SIDEBAR_DEFAULT_PX);
    expect(l.listPx).toBe(defaultListWidth(1280));
    expect(l.canResizeSidebar).toBe(true);
    expect(l.canResizeList).toBe(true);
  });

  it("pencere küçülünce kayıtlı genişlikler yeniden kısılır", () => {
    const wide = resolveLayout({ ...base, windowWidth: 1600, sidebarWidth: 340, listWidth: 600 });
    expect(wide.sidebarPx).toBe(340);
    expect(wide.listPx).toBe(600);
    const small = resolveLayout({ ...base, windowWidth: 1000, sidebarWidth: 340, listWidth: 600 });
    expect(small.sidebarPx + small.listPx + EDITOR_MIN_PX).toBeLessThanOrEqual(1000);
  });

  it("kenar çubuğu daralınca ayırıcısı kapanır, dar pencerede de", () => {
    const c = resolveLayout({ ...base, sidebarCollapsed: true });
    expect(c.sidebarPx).toBe(SIDEBAR_COLLAPSED_PX);
    expect(c.canResizeSidebar).toBe(false);
    expect(resolveLayout({ ...base, narrow: true }).canResizeSidebar).toBe(false);
  });

  it("düzenleyici kapalıyken liste kalan yeri alır, liste ayırıcısı kapanır", () => {
    const l = resolveLayout({ ...base, editorCollapsed: true });
    expect(l.listPx).toBe(1280 - SIDEBAR_DEFAULT_PX);
    expect(l.canResizeList).toBe(false);
    // Açılınca ayarlanan genişlik geri gelir
    expect(l.listBasePx).toBe(defaultListWidth(1280));
  });

  it("geniş görünümde liste ayırıcısı yok", () => {
    expect(resolveLayout({ ...base, wideView: true }).canResizeList).toBe(false);
  });
});
