import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import studioCss from "./studio.css?raw";
import editorSource from "./useStudioEditor.ts?raw";
import editorUiSource from "./StudioEditor.tsx?raw";
import fieldsSource from "./StudioEditorFields.tsx?raw";
import sidebarSource from "./StudioSidebar.tsx?raw";
import shortcutsSource from "./useStudioShortcuts.ts?raw";
import viewSource from "./StudioView.tsx?raw";
import listSource from "./StudioPhraseList.tsx?raw";
import { duplicateAbbrFromError } from "./useStudioEditor";

// R4.3: Saul'un elle denemesinde bulunan hatalar (otomatik kayıt iptal, menü/klasör Esc,
// arama boş durumu, yazım denetimi, Kaydet çubuğu, hata şeridi).

describe("elle kaydetme (R4.3, otomatik kayıt iptal)", () => {
  it("düzenleyicide zamanlayıcıyla kaydetme kalmadı", () => {
    expect(editorSource).not.toMatch(/setTimeout/);
    expect(editorSource).not.toMatch(/autoSave/i);
    expect(editorUiSource).not.toMatch(/autoSave/i);
  });

  it("Kaydet yalnız değişiklik varken etkin, Ctrl+S kaydeder", () => {
    expect(editorUiSource).toContain("disabled={!isDirty || saving}");
    expect(editorUiSource).toMatch(/e\.key\.toLowerCase\(\) === "s"/);
  });

  it("listeden açma ve yeni taslak kaydedilmemiş değişikliği sorar", () => {
    expect(viewSource).toContain("startEdit={requestEditVisible}");
    expect(viewSource).toContain("openNewDraft={requestNewDraftVisible}");
    expect(viewSource).toContain("<UnsavedChangesDialog");
    // Ada'dan gelen yeni taslak da koruyucudan geçer
    expect(viewSource).toMatch(/studio-new-draft[\s\S]{0,80}guardRef\.current\(/);
    // "Kaydetme" değişikliği geri alır; taslağı değiştirmeyen geçişte soru tekrar çıkmaz (R4.4)
    const resolve = editorSource.slice(editorSource.indexOf("async function resolvePendingDiscard"));
    expect(resolve.slice(0, resolve.indexOf("pending.run()"))).toContain("discardChanges()");
  });

  it("kısaltma çakışması sunucu iletisinden okunur", () => {
    expect(
      duplicateAbbrFromError("Geçersiz veri: Bu kısaltma zaten mevcut: BAŞKAN RECEP"),
    ).toBe("BAŞKAN RECEP");
    expect(duplicateAbbrFromError("Veritabanı kilitli")).toBeNull();
  });

  it("boş alan ve çakışma alanın altında gösterilir, kısaltmada yazım denetimi yok", () => {
    expect(fieldsSource).toContain("spellCheck={false}");
    expect(fieldsSource).toContain('className="field-error"');
    expect(editorUiSource).toContain("fieldErrors.content");
  });

  it("Kaydet çubuğu uzun içerikte görünür kalır, hata uyarısı düzeni kaydırmaz", () => {
    const footer = studioCss.slice(studioCss.indexOf(".detail-footer-actions {"));
    expect(footer.slice(0, footer.indexOf("}"))).toContain("position: sticky");
    const banner = studioCss.slice(studioCss.indexOf(".banner-inline.is-error {"));
    expect(banner.slice(0, banner.indexOf("}"))).toContain("position: fixed");
  });

  it("yeni metinler iki dilde de var", () => {
    const keys = [
      "unsaved.title",
      "unsaved.body",
      "unsaved.stay",
      "unsaved.discard",
      "unsaved.save",
      "error.abbrRequired",
      "error.contentRequired",
      "error.abbrExists",
      "error.saveFailed",
      "list.noResults",
      "list.clearSearch",
      "studio.unsavedChanges",
    ];
    for (const k of keys) {
      expect((tr as Record<string, string>)[k], k).toBeTruthy();
      expect((en as Record<string, string>)[k], k).toBeTruthy();
    }
    expect(tr).not.toHaveProperty("studio.autoSaved");
  });
});

describe("menüler ve klasör alanı (R4.3)", () => {
  it("Esc ve Ctrl+K açık menüleri kapatır", () => {
    expect(shortcutsSource).toMatch(/e\.key === "Escape" && closeMenus\(\)/);
    expect(shortcutsSource).toMatch(/"k"\) \{\s*e\.preventDefault\(\);\s*closeMenus\(\);/);
  });

  it("yeni klasör alanı Esc ve dışarı tıklamayla kapanır", () => {
    const form = sidebarSource.slice(sidebarSource.indexOf("showFolderInput &&"));
    const input = form.slice(0, form.indexOf("</form>"));
    expect(input).toContain('e.key === "Escape"');
    expect(input).toContain("onBlur=");
  });

  it("sonuçsuz aramada 'henüz ifade yok' denmez", () => {
    expect(listSource).toContain('t("list.noResults"');
  });
});
