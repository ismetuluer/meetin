import { describe, expect, it } from "vitest";
import en from "../i18n/en.json";
import tr from "../i18n/tr.json";
import { HELP_SECTIONS_EN, getHelpSections, type HelpBlock } from "./helpContent";

const TURKISH_LETTERS = /[çğıİöşüÇĞÖŞÜ]/;
const TURKISH_EXAMPLES = /saygılarımla|\bsyg\b/i;

const CASE_KEYS = [
  "caseExample.lowerAbbr",
  "caseExample.lowerText",
  "caseExample.capAbbr",
  "caseExample.capText",
  "caseExample.upperAbbr",
  "caseExample.upperText",
  "settings.previewSearch",
  "settings.previewRow1Text",
  "settings.previewChipAbbr",
  "settings.excludedProcessPlaceholder",
  "var.fieldSnippetArg",
  "var.phraseSnippetArg",
  "studio.embeddedImageAlt",
] as const;

/**
 * Sözdizimi anahtar sözcükleri Rust `vars` ile aynıdır ({tarih}, {imleç}...) ve dile göre
 * değişemez; `{tarih:uzun}` çıktısı da arka uçta Türkçe ay/gün adlarıyla üretilir.
 * Yalnızca bu dizeler İngilizce yardımda Türkçe harf taşıyabilir.
 */
const ALLOWED_TURKISH = [
  "{imleç}",
  "Türkçe", // dil adı kendi dilinde
  "İ", // büyük-küçük harf kuralı açıklaması
  "ı",
  "ç, ğ, ı, ö, ş, ü",
];

function stripAllowed(text: string): string {
  return ALLOWED_TURKISH.reduce((acc, a) => acc.split(a).join(""), text);
}

function blockStrings(block: HelpBlock): string[] {
  switch (block.type) {
    case "paragraph":
    case "tip":
      return [block.text];
    case "steps":
      return [block.title ?? "", ...block.items];
    case "bullets":
      return [block.title ?? "", ...block.items.flatMap((i) => [i.label, i.text])];
    case "variables":
      return [
        block.title ?? "",
        ...block.items.flatMap((i) => [i.code, i.example, i.desc]),
      ];
    case "table":
      return [block.title ?? "", ...block.headers, ...block.rows.flat()];
    case "faq":
      return block.items.flatMap((i) => [i.q, i.a]);
  }
}

function helpStrings(): string[] {
  return HELP_SECTIONS_EN.flatMap((s) => [
    s.title,
    s.summary,
    ...s.keywords,
    ...s.blocks.flatMap(blockStrings),
  ]);
}

describe("English examples", () => {
  it("case example keys exist in both languages", () => {
    for (const key of CASE_KEYS) {
      expect((tr as Record<string, string>)[key], `tr ${key}`).toBeTruthy();
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
    }
  });

  it("en.json has no Turkish sample phrases", () => {
    for (const [key, value] of Object.entries(en)) {
      expect(TURKISH_EXAMPLES.test(value), `${key}: ${value}`).toBe(false);
    }
    expect(en["caseExample.lowerText"]).toBe("be right back");
    expect(en["caseMode.match_typedDesc"]).toContain("BRB → BE RIGHT BACK");
  });

  it("English help content has no Turkish examples", () => {
    for (const s of helpStrings()) {
      expect(TURKISH_EXAMPLES.test(s), s).toBe(false);
    }
    expect(getHelpSections("en")).toBe(HELP_SECTIONS_EN);
  });

  it("English help content has no Turkish letters outside the whitelist", () => {
    for (const s of helpStrings()) {
      expect(TURKISH_LETTERS.test(stripAllowed(s)), s).toBe(false);
    }
  });

  it("en.json values with Turkish letters are limited to an explicit whitelist", () => {
    // Dil adı kendi dilinde; ve Türkçe aksan eşlemesini anlatan açıklama.
    const offenders = Object.entries(en)
      .filter(([, v]) => TURKISH_LETTERS.test(v))
      .map(([k]) => k)
      .sort();
    expect(offenders).toEqual(["settings.foldIDesc", "settings.lang.tr"]);
  });
});
