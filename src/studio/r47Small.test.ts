import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import tokensCss from "../design/tokens.css?raw";
import studioCss from "./studio.css?raw";
import mascotMachineSource from "../mascot/mascotMachine.ts?raw";
import phraseListSource from "./StudioPhraseList.tsx?raw";
import contextMenuSource from "./StudioContextMenu.tsx?raw";
import { FOLDER_COLORS } from "./studioHelpers";

// R4.7: küçük istekler (Saul). Kararlar docs/YOL_HARITASI.md R4.7'de.

describe("küçük istekler (R4.7)", () => {
  it("duvara çarpmada tek ses; kaldırılan dosyaya başvuru yok", () => {
    expect(mascotMachineSource).not.toContain("impact-thud");
    expect(mascotMachineSource).toContain("playMp3(punchClassicMp3Url");
  });

  it("klasör renk örnekleri menünün düğme kuralına ezilmez ve adlandırılır", () => {
    const rule = studioCss.slice(studioCss.indexOf(".dropdown-menu .folder-color-swatch,"));
    expect(rule.slice(0, rule.indexOf("}"))).toContain("background: currentColor");
    expect(contextMenuSource).toContain("folder-color-swatch folder-tint-${c}");
    expect(contextMenuSource).not.toContain('className="btn btn-xs"');
    // Menü kuralı yazı rengini de ezdiği için her ton menü içinde yeniden verilir
    for (const c of FOLDER_COLORS) {
      const n = c.slice(1);
      expect(studioCss).toContain(
        `.dropdown-menu .folder-color-swatch.folder-tint-${c} { color: var(--folder-c-${n}); }`,
      );
    }
    expect(contextMenuSource).toContain("aria-label={t(`folderColor.${c}`)}");
    expect(FOLDER_COLORS).toHaveLength(16);
    for (const dict of [tr, en] as Record<string, string>[]) {
      for (const c of FOLDER_COLORS) {
        expect(dict[`folderColor.${c}`], c).toBeTruthy();
      }
    }
  });

  it("liste başlığında dışa aktar simgesi yok", () => {
    expect(phraseListSource).not.toContain("openExport");
    expect((tr as Record<string, string>)["studio.exportListBtn"]).toBeUndefined();
  });

  it("arayüz yazıları seçilmez; yazı girilen yerler seçilir", () => {
    expect(tokensCss).toMatch(/body \{\s*user-select: none;/);
    expect(tokensCss).toMatch(/\[contenteditable="true"\],[^{]*\{\s*user-select: text;/);
  });

  it("liste satırında harf uyumu rozeti, tekrar eden içerik satırı yok", () => {
    expect(phraseListSource).toContain('className="row-case-badge"');
    expect(phraseListSource).toMatch(/showPreview = !preview\.trim\(\)\.startsWith\(title\.trim\(\)\)/);
    expect(phraseListSource).toMatch(/\{showPreview && \(/);
  });
});
