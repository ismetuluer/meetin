import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import tokensCss from "../design/tokens.css?raw";
import studioCss from "./studio.css?raw";
import settingsCss from "./settings.css?raw";
import islandCss from "../island/island.css?raw";
import searchIslandSource from "../island/SearchIsland.tsx?raw";

// R4.5: unslop denetimi (Saul anketi). Kararlar docs/YOL_HARITASI.md R4.5'te.

const cssFiles = import.meta.glob(["../**/*.css", "!../games/**"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;
const tsxFiles = import.meta.glob(["../**/*.tsx", "!../**/*.test.tsx", "!../mascot/**"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

describe("yazı (R4.5)", () => {
  it("arayüzde 700 ve üstü kalınlık yok (oyun dışı); başlıklar 600", () => {
    expect(Object.keys(cssFiles).length).toBeGreaterThan(8);
    for (const [file, css] of Object.entries(cssFiles)) {
      expect(css, file).not.toMatch(/font-weight:\s*(700|800|900|bold)/);
    }
    expect(tokensCss).toMatch(/h1,\s*h2,\s*h3,\s*h4 \{\s*font-weight: 600;/);
    // Kullanıcının düzenleyicide verdiği kalınlık korunur
    expect(tokensCss).toContain("strong:not([contenteditable] strong)");
  });

  it("etiket ve düğmelerde cümle düzeni", () => {
    const d = tr as Record<string, string>;
    expect(d["settings.userNameTitle"]).toBe("Kullanıcı adı");
    expect(d["studio.addRule"]).toBe("Kural ekle");
    expect(d["settings.openDataDirBtn"]).toBe("Klasörü aç");
    expect(d["studio.viewClipboard"]).toBe("Pano geçmişi");
    // Harf düzeni örnekleri olduğu gibi kalır
    expect(d["studio.copyTitle"]).toBe("İlk Harf Büyük");
    expect(d["caseMode.match_typedDesc"]).toContain("Syg → Saygılarımla");
  });

  it("arama kutusu yazısı kısa, bildirimlerde ünlem yok (oyun dışı)", () => {
    expect(tr["toolbar.searchPlaceholder"]).toBe("Ara");
    expect(tr["island.searchPlaceholder"]).toBe("Ara");
    for (const [k, v] of Object.entries(tr as Record<string, string>)) {
      if (k === "hoop.scored" || k === "settings.trigger.punctuation") continue;
      expect(v, k).not.toContain("!");
    }
  });
});

describe("simgeler (R4.5)", () => {
  it("'+', '←', '✓' yazı karakteri yerine ortak Icon bileşeni", () => {
    for (const [file, src] of Object.entries(tsxFiles)) {
      expect(src, file).not.toMatch(/>\s*\+ \{t\(/);
      expect(src, file).not.toMatch(/← \{t\(/);
      expect(src, file).not.toMatch(/✓ \{t\(/);
    }
    for (const dict of [tr, en] as Record<string, string>[]) {
      for (const [k, v] of Object.entries(dict)) {
        expect(v, k).not.toMatch(/^[+✓] /);
      }
    }
  });
});

describe("renk (R4.5)", () => {
  it("yazı düğmeleri ve rozetler nötr; vurgu ana eyleme kalır", () => {
    const link = settingsCss.slice(settingsCss.indexOf(".link-btn {"));
    expect(link.slice(0, link.indexOf("}"))).toContain("color: var(--metin-ikincil)");
    const badge = tokensCss.slice(tokensCss.indexOf(".badge {"));
    expect(badge.slice(0, badge.indexOf("}"))).not.toContain("var(--vurgu");
  });

  it("Görünüm önizlemesinde gradyan yok, koyu tema yedek vurgusu mor değil", () => {
    expect(settingsCss).not.toMatch(/linear-gradient/);
    expect(tokensCss).not.toContain("#9474ff");
  });
});

describe("imza ve ada (R4.5)", () => {
  it("kısaltma her yerde tuş görünümünde; tanım ortak dosyada", () => {
    const chip = tokensCss.slice(tokensCss.indexOf(".abbr-chip {"));
    expect(chip.slice(0, chip.indexOf("}"))).toContain("box-shadow: inset 0 -1.5px 0 var(--cizgi)");
    expect(studioCss).not.toMatch(/^\.abbr-chip \{/m);
    expect(studioCss).not.toContain(".phrase-list-row.is-selected .abbr-chip");
    expect(searchIslandSource).toContain('className="abbr-chip island-result-abbr"');
    expect(islandCss).not.toMatch(/\.island-result-abbr \{[^}]*var\(--vurgu\)/);
  });

  it("ada önizlemesinde açıklama içerikle aynıysa tekrar yazılmaz", () => {
    expect(searchIslandSource).toMatch(
      /selectedPhrase\.content\s*\.trim\(\)\s*\.startsWith\(selectedPhrase\.description\.trim\(\)\)/,
    );
  });
});
