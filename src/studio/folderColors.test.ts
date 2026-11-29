import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import tokensCss from "../design/tokens.css?raw";
import studioCss from "./studio.css?raw";
import contextMenuSource from "./StudioContextMenu.tsx?raw";
import sidebarSource from "./StudioSidebar.tsx?raw";
import editorFieldsSource from "./StudioEditorFields.tsx?raw";
import {
  FOLDER_COLORS,
  MAX_CUSTOM_FOLDER_COLORS,
  customColorSwatches,
  folderColorStyle,
  hexFromRgb,
  normalizeHexColor,
  pickerSeedColor,
  rememberCustomColor,
  sanitizeCustomColors,
} from "./studioHelpers";
import type { FolderRecord } from "./types";

const folder = (id: number, color: string | null) => ({ id, name: `f${id}`, color }) as FolderRecord;
// Test verisi; kaynak koddaki sabit renk taramasına girmez
const hex = (n: number) => hexFromRgb(n, 255 - n, 100);

describe("klasör renkleri: yardımcılar", () => {
  it("hazır renk sınıf, #rrggbb satır içi değişken, geçersiz hiçbir şey döndürmez", () => {
    expect(folderColorStyle("c3")).toEqual({ className: "folder-tint-c3" });
    expect(folderColorStyle("c16", "dot")).toEqual({ className: "folder-dot-c16" });
    const custom = folderColorStyle("#AbCdEf");
    expect(custom.className).toBe("folder-tint-custom");
    expect(custom.style).toEqual({ "--folder-custom": "#abcdef" });
    expect(folderColorStyle("#abcdef", "dot").className).toBe("folder-dot-custom");
    for (const bad of ["", null, undefined, "c17", "red", "#abc", "#abcdeg", "url(x)", "#abcdef; x"]) {
      expect(folderColorStyle(bad as string)).toEqual({});
    }
  });

  it("özel renk listesi doğrulanır: geçerli, küçük harf, tekrarsız, en çok 8", () => {
    expect(sanitizeCustomColors("x")).toEqual([]);
    expect(sanitizeCustomColors(["#ABCDEF", "#abcdef", "bad", 5, "#123456"])).toEqual([
      "#abcdef",
      "#123456",
    ]);
    const many = Array.from({ length: 12 }, (_, i) => hex(i));
    expect(sanitizeCustomColors(many)).toHaveLength(MAX_CUSTOM_FOLDER_COLORS);
    expect(MAX_CUSTOM_FOLDER_COLORS).toBe(8);
  });

  it("yeni renk başa eklenir, tekrar öne taşınır, sınır 8, geçersiz yok sayılır", () => {
    let list: string[] = [];
    for (let i = 0; i < 10; i++) list = rememberCustomColor(list, hex(i));
    expect(list).toHaveLength(8);
    expect(list[0]).toBe(hex(9));
    list = rememberCustomColor(list, hex(5).toUpperCase());
    expect(list[0]).toBe(hex(5));
    expect(list.filter((c) => c === hex(5))).toHaveLength(1);
    expect(rememberCustomColor(list, "nope")).toBe(list);
  });

  it("menü örnekleri: hatırlananlar + klasörlerde kullanılan özel renkler, tekrarsız", () => {
    const folders = [folder(1, "c2"), folder(2, hex(1)), folder(3, hex(2).toUpperCase()), folder(4, null)];
    expect(customColorSwatches([hex(2)], folders)).toEqual([hex(2), hex(1)]);
    expect(customColorSwatches([], [])).toEqual([]);
  });

  it("seçici açılış rengi geçerli bir #rrggbb'dir", () => {
    expect(pickerSeedColor(hex(7), [hex(1)])).toBe(hex(7));
    expect(pickerSeedColor("c2", [hex(1)])).toBe(hex(1));
    expect(normalizeHexColor(pickerSeedColor(null, []))).not.toBeNull();
  });
});

describe("klasör renkleri: tokenlar, adlar, bileşen", () => {
  it("16 hazır renk; her biri açık ve koyu temada tanımlı, sınıfları var", () => {
    expect(FOLDER_COLORS).toHaveLength(16);
    const darkStart = tokensCss.indexOf("prefers-color-scheme: dark");
    expect(darkStart).toBeGreaterThan(0);
    const light = tokensCss.slice(0, darkStart);
    // Koyu değerler elle seçilen temayı da izler (data-theme), sistem koyusu yalnız yedek
    const blockOf = (sel: string) => {
      const i = tokensCss.indexOf(sel);
      expect(i, sel).toBeGreaterThan(0);
      return tokensCss.slice(i, tokensCss.indexOf("}", i));
    };
    const dark = blockOf(':root[data-theme="dark"] {');
    const systemDark = blockOf(':root:not([data-theme="light"]) {');
    const forcedLight = blockOf(':root[data-theme="light"] {');
    for (const c of FOLDER_COLORS) {
      const n = c.slice(1);
      expect(light, `açık ${c}`).toMatch(new RegExp(`--folder-c-${n}: #[0-9a-f]{6};`));
      expect(dark, `koyu ${c}`).toMatch(new RegExp(`--folder-c-${n}: #[0-9a-f]{6};`));
      expect(systemDark, `sistem koyu ${c}`).toMatch(new RegExp(`--folder-c-${n}: #[0-9a-f]{6};`));
      expect(forcedLight, `elle açık ${c}`).toMatch(new RegExp(`--folder-c-${n}: #[0-9a-f]{6};`));
      expect(tokensCss).toContain(`.folder-tint-${c} { color: var(--folder-c-${n}); }`);
      expect(tokensCss).toContain(`.folder-dot-${c} { background: var(--folder-c-${n}); }`);
      expect(studioCss).toContain(
        `.dropdown-menu .folder-color-swatch.folder-tint-${c} { color: var(--folder-c-${n}); }`,
      );
    }
    expect(tokensCss).toContain(".folder-tint-custom { color: var(--folder-custom); }");
    expect(tokensCss).toContain(".folder-dot-custom { background: var(--folder-custom); }");
    expect(studioCss).toContain(
      ".dropdown-menu .folder-color-swatch.folder-tint-custom { color: var(--folder-custom); }",
    );
  });

  it("renk adları ve yeni metinler iki dilde var", () => {
    for (const dict of [tr, en] as Record<string, string>[]) {
      for (const c of FOLDER_COLORS) expect(dict[`folderColor.${c}`], c).toBeTruthy();
      expect(dict["studio.ctxFolderAddColor"]).toBeTruthy();
      expect(dict["studio.ctxFolderCustomColor"]).toContain("{color}");
      expect(dict["studio.ctxFolderNoColor"]).toBeTruthy();
    }
  });

  it("menüde + kutusu yerel renk seçiciyi açar, renksiz kutu saydamdır (yazı düğmesi yok)", () => {
    expect(contextMenuSource).toContain('type="color"');
    expect(contextMenuSource).toContain("showPicker()");
    expect(contextMenuSource).toContain('addEventListener("change"');
    expect(contextMenuSource).toContain('t("studio.ctxFolderAddColor")');
    expect(contextMenuSource).toContain("folder-color-swatch folder-color-add");
    expect(contextMenuSource).toContain("folder-color-swatch folder-color-none");
    expect(contextMenuSource).toContain("aria-label={noColor}");
    expect(contextMenuSource).not.toContain("btn-xs");
    expect(studioCss).toMatch(/\.folder-color-swatch\.folder-color-none \{[^}]*conic-gradient/);
    expect(studioCss).toMatch(/\.folder-color-input \{[^}]*opacity: 0/);
  });

  it("renk kullanılan her yer folderColorStyle üzerinden geçer", () => {
    expect(sidebarSource).toContain("folderColorStyle(folder.color)");
    expect(editorFieldsSource).toContain('folderColorStyle(fObj?.color, "dot")');
    expect(sidebarSource).not.toContain("folder-tint-${");
    expect(editorFieldsSource).not.toContain("folder-dot-${");
  });
});
