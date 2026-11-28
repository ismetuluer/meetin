import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import contextMenuSource from "./StudioContextMenu.tsx?raw";
import viewSource from "./StudioView.tsx?raw";

// R4.8: sağ tık › Harf uyumu › seçili ifadelerin hepsine; bildirimde "Geri al".

describe("toplu harf uyumu (R4.8)", () => {
  it("sağ tık menüsünde üç mod, seçimin tamamına uygulanır", () => {
    expect(contextMenuSource).toContain("CASE_MODES.map((mode)");
    expect(contextMenuSource).toContain("void handleBulkCaseMode(ids, mode)");
    expect(contextMenuSource).toContain("const ids = contextMenu.ids;");
    expect(contextMenuSource).toContain("aria-pressed={current}");
  });

  it("tek komutla yazılır, önceki modlarla geri alınır", () => {
    expect(viewSource).toContain('invoke<CaseModeChange[]>("set_phrases_case_mode", { changes })');
    expect(viewSource).toContain(
      'invoke<CaseModeChange[]>("set_phrases_case_mode", { changes: previous })',
    );
    // Açık düzenleyici eski modla kaydedip toplu değişikliği ezmesin
    expect(viewSource.match(/syncDraftCaseModes\(/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("silme ve harf uyumu aynı Geri al akışını kullanır", () => {
    expect(viewSource).not.toContain("undoDelete");
    expect(viewSource).toContain("run: () => restorePhrases(ids)");
    expect(viewSource).toContain("onUndo={activeUndo ? () => void handleUndo() : undefined}");
  });

  it("bildirim metinleri iki dilde", () => {
    for (const dict of [tr, en] as Record<string, string>[]) {
      expect(dict["studio.caseModeBulkDone"]).toContain("{mode}");
      expect(dict["studio.caseModeBulkUndone"]).toContain("{count}");
    }
  });
});
