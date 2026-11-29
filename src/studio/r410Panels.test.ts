import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import studioCssRaw from "./studio.css?raw";
import viewSourceRaw from "./StudioView.tsx?raw";
import splitterSource from "./PanelSplitter.tsx?raw";
import phraseListSource from "./StudioPhraseList.tsx?raw";
import helpersSource from "./studioHelpers.ts?raw";
import iconSource from "../design/Icon.tsx?raw";

const studioCss = studioCssRaw.replaceAll(String.fromCharCode(13), "");
const viewSource = viewSourceRaw.replaceAll(String.fromCharCode(13), "");

// R4.10: sürüklenebilir sütun ayırıcıları ve daraltılabilir ifade formu (Saul).

describe("sütun ayırıcıları (R4.10)", () => {
  it("ayırıcı erişilebilir: role, yön, ad, klavye, işaretçi yakalama", () => {
    expect(splitterSource).toContain('role="separator"');
    expect(splitterSource).toContain('aria-orientation="vertical"');
    expect(splitterSource).toContain("aria-label={label}");
    expect(splitterSource).toContain("tabIndex={0}");
    expect(splitterSource).toContain("setPointerCapture");
    expect(splitterSource).toContain("releasePointerCapture");
    expect(splitterSource).toContain('"ArrowLeft"');
    expect(splitterSource).toContain('"ArrowRight"');
    expect(splitterSource).toContain("KEY_STEP_PX");
  });

  it("çift tık varsayılan genişliğe döndürür", () => {
    expect(splitterSource).toContain("onDoubleClick={onReset}");
    expect(viewSource).toContain("onReset={() => resetWidth(setSidebarWidth)}");
    expect(viewSource).toContain("onReset={() => resetWidth(setListWidth)}");
  });

  it("ayırıcı adları iki dilde var ve görünümde kullanılır", () => {
    for (const k of ["studio.resizeSidebar", "studio.resizeList"] as const) {
      expect(tr[k]).toBeTruthy();
      expect(en[k]).toBeTruthy();
      expect(viewSource).toContain(`t("${k}")`);
    }
  });

  it("kenar çubuğu ayırıcısı daralmış ya da dar pencerede görünmez; liste ayırıcısı geniş görünümde yok", () => {
    expect(viewSource).toContain("layout.canResizeSidebar && (");
    expect(viewSource).toContain("layout.canResizeList && (");
    expect(viewSource).toContain("narrow: windowWidth < NARROW_SIDEBAR_PX");
  });

  it("genişlikler pencere değişince yeniden kısılır ve kalıcıdır", () => {
    expect(viewSource).toContain('window.addEventListener("resize", onResize)');
    expect(viewSource).toContain("clampSidebarWidth(px, windowWidth)");
    expect(viewSource).toContain("clampListWidth(px, windowWidth, layout.sidebarPx)");
    expect(helpersSource).toContain("sidebarWidth?: number");
    expect(helpersSource).toContain("listWidth?: number");
    expect(helpersSource).toContain("editorCollapsed?: boolean");
    expect(viewSource).toMatch(/saveUiPrefs\(\{[\s\S]*sidebarWidth,[\s\S]*listWidth,[\s\S]*editorCollapsed,/);
    expect(helpersSource).toContain("sanitizeWidth(prefs.sidebarWidth");
  });

  it("sütun geçişi yalnız bilinçli eylemde çalışır, pencere boyutlanırken gecikme yok", () => {
    // Temel kuralda geçiş yok; yalnız is-animating-cols sınıfında var
    const base = studioCss.slice(
      studioCss.indexOf(".fluent-workspace {"),
      studioCss.indexOf("}", studioCss.indexOf(".fluent-workspace {")),
    );
    expect(base).not.toContain("transition");
    expect(studioCss).toMatch(
      /\.fluent-workspace\.is-animating-cols \{\s*transition: grid-template-columns var\(--yay-sure-kisa\) var\(--yay-egri\);/,
    );
    expect(studioCss).toMatch(
      /\.fluent-workspace\.is-animating-cols \.panel-splitter \{\s*transition: left /,
    );
    // Sınıf: katlama/kenar çubuğu değişiminde ve çift tık sıfırlamada eklenir, süre sonunda kalkar
    expect(viewSource).toContain("is-animating-cols");
    expect(viewSource).toContain("const layoutKey = `${sidebarCollapsed}|${editorCollapsed}`;");
    expect(viewSource).toContain("onReset={() => resetWidth(setSidebarWidth)}");
    expect(viewSource).toContain("onReset={() => resetWidth(setListWidth)}");
    expect(viewSource).toContain("window.setTimeout(() => setAnimateCols(false), COLS_ANIMATION_MS)");
    // Pencere boyutu ve sürükleme sınıfı açmaz
    const onResize = viewSource.slice(viewSource.indexOf("const onResize"), viewSource.indexOf("window.addEventListener(\"resize\", onResize)"));
    expect(onResize).not.toContain("setAnimateCols");
    expect(viewSource).not.toMatch(/onChange=\{[^}]*setAnimateCols/);
    const rm = studioCss.slice(studioCss.indexOf("@media (prefers-reduced-motion: reduce) {\n  .fluent-workspace,"));
    expect(rm.slice(0, rm.indexOf("\n}\n"))).toContain(".fluent-workspace.is-animating-cols,");
  });

  it("ayırıcı sürüklerken sütun geçişi kapanır", () => {
    expect(studioCss).toContain(".fluent-workspace:has(.panel-splitter.is-dragging)");
  });
});

describe("daraltılabilir ifade formu (R4.10)", () => {
  it("düğme simgeli, ipuçlu ve adlı; iki dilde metin var", () => {
    expect(phraseListSource).toContain('<Icon name="panelRight" />');
    expect(phraseListSource).toContain('t("studio.expandEditor")');
    expect(phraseListSource).toContain('t("studio.collapseEditor")');
    expect(phraseListSource).toContain("aria-label=");
    expect(phraseListSource).toContain("aria-pressed={!editorCollapsed}");
    expect(iconSource).toContain("panelRight:");
    for (const k of ["studio.collapseEditor", "studio.expandEditor"] as const) {
      expect(tr[k]).toBeTruthy();
      expect(en[k]).toBeTruthy();
    }
  });

  it("ifade açılınca (satır, yeni ifade, palet, bağlam menüsü) form kendiliğinden açılır", () => {
    expect(viewSource).toContain("setEditorCollapsed(false);\n      requestEdit(p);");
    expect(viewSource).toContain("startEdit={requestEditVisible}");
    expect(viewSource).toMatch(/guardRef\.current\(\(\) => \{\s*setEditorCollapsed\(false\);\s*leaveWideView\(\);/);
    expect(viewSource).toMatch(/guardUnsaved\(\(\) => \{\s*setEditorCollapsed\(false\);/);
    expect(viewSource).toContain("requestEditVisible(p);");
    expect(viewSource).not.toMatch(/startEdit=\{requestEdit\}/);
  });

  it("yaylı geçiş var; hareket azaltma tercihinde geçiş kapanır", () => {
    // Ortak yay tokenı (hafif aşımlı); kendi cubic-bezier'i yasak (motion.test.ts)
    expect(studioCss).toContain("grid-template-columns var(--yay-sure-kisa) var(--yay-egri)");
    const at = studioCss.indexOf("@media (prefers-reduced-motion: reduce) {\n  .fluent-workspace,");
    expect(at).toBeGreaterThan(0);
    const rm = studioCss.slice(at, studioCss.indexOf("\n}\n", at));
    expect(rm).toContain("transition: none");
  });

  it("kapalı form odak sırasından çıkar, liste boşalan yeri alır", () => {
    expect(studioCss).toContain(".fluent-workspace.is-editor-collapsed:not(.is-wide-view) .fluent-detail-col");
    expect(studioCss).toContain("visibility: hidden");
    expect(viewSource).toContain('"--col-list": `${layout.listPx}px`');
  });
});
