import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import studioCss from "./studio.css?raw";
import sidebarSource from "./StudioSidebar.tsx?raw";
import viewSource from "./StudioView.tsx?raw";
import phraseListSource from "./StudioPhraseList.tsx?raw";
import tauriConf from "../../src-tauri/tauri.conf.json";

// R4.9: sürükle-bırak geri bildirimi ve seçim dikdörtgeni (Saul'un kararları).

describe("klasöre bırakma (R4.9)", () => {
  it("Windows'ta HTML5 sürükle-bırak için Tauri'nin yerel bırakma yakalaması ana pencerede kapalı", () => {
    const main = tauriConf.app.windows.find((w: { label: string }) => w.label === "main");
    expect(main?.dragDropEnabled).toBe(false);
  });

  it("Ctrl kopyalar, yoksa taşır; dropEffect dragover'da ayarlanır", () => {
    expect(sidebarSource).toContain('e.dataTransfer.dropEffect = copy ? "copy" : "move"');
    expect(sidebarSource).toContain("const copy = e.ctrlKey");
    expect(sidebarSource).toContain("handleFolderDrop(folder.id, ids, e.ctrlKey)");
  });

  it("imleç yanındaki etiket dragover'da güncellenir, bırakınca ve ayrılınca kalkar", () => {
    expect(sidebarSource).toContain('copy ? "studio.dragCopyTo" : "studio.dragMoveTo"');
    expect(sidebarSource).toContain("x: e.clientX + 14");
    // R4.11: ayrılma işleyicisi artık olayı alır (alt öğeler arası geçişi yok saymak için)
    expect(sidebarSource).toMatch(/onDragLeave=\{\(e\) => \{\s*setDragHint\(null\)/);
    expect(viewSource).toContain('window.addEventListener("dragend", clear)');
    expect(viewSource).toContain('className="drag-action-label"');
    expect(studioCss).toMatch(/\.drag-action-label \{[^}]*position: fixed;[^}]*pointer-events: none;/);
  });

  it("etiket yazıları tr ve en sözlüğünde var", () => {
    for (const dict of [tr, en] as Record<string, string>[]) {
      expect(dict["studio.dragMoveTo"]).toContain("{name}");
      expect(dict["studio.dragCopyTo"]).toContain("{name}");
    }
    expect((tr as Record<string, string>)["studio.dragMoveTo"]).toBe("{name} klasörüne taşı");
    expect((tr as Record<string, string>)["studio.dragCopyTo"]).toBe("{name} klasörüne kopyala");
  });

  it("bırakma sonrası satırlar ve klasör vurgulanır, zamanlayıcı temizlenir", () => {
    expect(viewSource).toContain("const DROP_FLASH_MS = 900");
    expect(viewSource).toContain("setFlash((f) => ({ ids, folderId, seq: (f?.seq ?? 0) + 1 }))");
    expect(viewSource).toContain("window.clearTimeout(flashTimerRef.current)");
    expect(phraseListSource).toContain('flashIds.includes(p.id) ? "is-flash"');
    expect(sidebarSource).toContain('flashFolderId === folder.id ? "is-flash"');
    expect(studioCss).toContain("@keyframes drop-flash");
    expect(studioCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.phrase-list-row\.is-flash::after,[^}]*animation: none;/,
    );
  });
});

describe("seçim dikdörtgeni (R4.9)", () => {
  it("liste kaydırma alanına bağlı; satır ve düğmeden başlamaz", () => {
    expect(phraseListSource).toContain("onMouseDown={handleScrollMouseDown}");
    expect(phraseListSource).toContain('"[data-phrase-id], button, input, select, textarea, a, .empty-state"');
    expect(phraseListSource).toContain("data-phrase-id={p.id}");
    expect(phraseListSource).toContain("idsHitByRect(items, rect)");
    expect(phraseListSource).toContain("e.ctrlKey || e.metaKey");
    expect(phraseListSource).toContain("e.preventDefault()");
  });

  it("dikdörtgen vurgu renkleriyle çizilir, sabit renk yok", () => {
    const rule = studioCss.slice(studioCss.indexOf(".marquee-rect {"));
    const body = rule.slice(0, rule.indexOf("}"));
    expect(body).toContain("var(--vurgu)");
    expect(body).toContain("color-mix(in srgb, var(--vurgu)");
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(studioCss).toMatch(/\.list-scroll \{[^}]*position: relative;/);
  });
});
