import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import studioCss from "./studio.css?raw";
import topbarSource from "./StudioTopbar.tsx?raw";
import viewSource from "./StudioView.tsx?raw";
import settingsSource from "./SettingsView.tsx?raw";
import sideViewsSource from "./StudioSideViews.tsx?raw";
import bannersSource from "./StudioBanners.tsx?raw";
import csvSource from "./CsvImportModal.tsx?raw";
import sidebarSource from "./StudioSidebar.tsx?raw";
import phraseListSource from "./StudioPhraseList.tsx?raw";
import mascotRs from "../../src-tauri/src/windows/mascot.rs?raw";
import settingsRs from "../../src-tauri/src/commands/settings.rs?raw";
import trayRs from "../../src-tauri/src/windows/tray.rs?raw";
import { NARROW_SIDEBAR_PX, NOTICE_MS, UNDO_NOTICE_MS } from "./studioHelpers";

// R4.4: Saul'un anket kararları (docs/YOL_HARITASI.md R4.4).

describe("üst çubuk ve ayarlar (R4.4)", () => {
  it("Etkin rozeti duraklatma anahtarı oldu, duraklatınca bildirim çıkar", () => {
    expect(topbarSource).toContain("<Toggle");
    expect(topbarSource).toContain("checked={!status.paused}");
    expect(topbarSource).not.toContain("status-dot-pill");
    expect(viewSource).toContain('t("status.pausedNotice")');
  });

  it("Ayarlar her zaman Genel ile açılır; Güncelleme ve Dil Genel'in içinde", () => {
    expect(viewSource).not.toMatch(/openSettings\([^)]*"appearance"/);
    expect(settingsSource).toContain('id="settings-update"');
    expect(settingsSource).not.toMatch(/id: "update"/);
    expect(settingsSource).not.toMatch(/id: "language"/);
    expect(settingsSource).not.toContain("settings.lang.trDesc");
  });

  it("'Ayar kaydedildi' düzeni kaydırmayan kısa bildirim", () => {
    expect(settingsSource).not.toMatch(/success-banner[^\n]*\n\s*\{busyMsg\}/);
    expect(settingsSource).toMatch(/studio-toast-region[\s\S]{0,160}\{busyMsg\}/);
    expect(settingsSource).toContain("setTimeout(() => setBusyMsg(null), ms)");
  });

  it("maskot ve pota düğmeleri anahtar oldu", () => {
    expect(settingsSource).toContain("checked={toggleState?.mascot_shown ?? true}");
    expect(settingsSource).toContain("checked={toggleState?.basketball_active ?? false}");
    expect(settingsSource).not.toContain("settings.mascotToggleBtn");
  });

  it("tek İçe aktar girişi; komut paletinde içe ve dışa aktarma var", () => {
    expect(topbarSource).toContain('t("import.menuEntry")');
    expect(topbarSource).not.toContain("toolbar.importCsv");
    expect(viewSource).toContain('"cmd-import"');
    expect(viewSource).toContain('"cmd-export"');
    expect(viewSource).toContain('accept=".csv,.mee,.meetin,.ahk,.txt,.json"');
    expect(csvSource).toContain("initialFile");
  });
});

describe("pencere ve düzen (R4.4)", () => {
  it("Pano, İstatistik ve Çöp Kutusu tam genişlik kullanır", () => {
    expect(viewSource).toContain("is-wide-view");
    expect(studioCss).toContain(".fluent-workspace.is-wide-view");
    // Düzenleyici gizlenmeden önce kaydedilmemiş değişiklik sorulur
    expect(viewSource).toContain("if (isWideView(next)) guardRef.current(() => setView(next));");
    expect(viewSource).toContain("setView={selectView}");
    // Geniş görünümde "Yeni ifade" düzenleyicinin göründüğü listeye döner
    expect(viewSource).toContain("onCreatePhrase={() => requestNewDraftVisible()}");
    expect(viewSource).toMatch(/studio-new-draft[\s\S]{0,200}isWideView\(v\)/);
  });

  it("dar pencerede kenar çubuğu kendiliğinden daralır, tercih olarak kaydedilmez", () => {
    expect(NARROW_SIDEBAR_PX).toBeGreaterThanOrEqual(800);
    expect(viewSource).toContain("window.innerWidth < NARROW_SIDEBAR_PX");
    expect(viewSource).toContain("sidebarCollapsed: sidebarCollapsed && !autoCollapsedRef.current");
  });

  it("silmeden sonra Geri al: çöpten geri getirir, bildirim daha uzun kalır", () => {
    expect(UNDO_NOTICE_MS).toBeGreaterThan(NOTICE_MS);
    expect(viewSource).toContain('invoke("restore_phrase", { id })');
    expect(bannersSource).toContain('t("studio.undo")');
    const toast = studioCss.slice(studioCss.indexOf(".studio-toast {"));
    expect(toast.slice(0, toast.indexOf("}"))).toContain("pointer-events: auto");
  });

  it("pano satırı: düğmeler üzerine gelince, üç harf düğmesi tek menüde", () => {
    expect(sideViewsSource).toContain("clip-actions");
    expect(sideViewsSource).toContain("caseMenuId");
    expect(studioCss).toMatch(/\.clip-row:hover \.clip-actions/);
  });

  it("ana pencere açılışta çalışma alanına sığdırılır", () => {
    expect(trayRs).toContain("fn fit_main_window_to_work_area");
    expect(trayRs).toContain("work_area()");
  });
});

describe("dar pencere ve simgeler (R4.4, Saul ekran görüntüsü)", () => {
  it("düzenleyici dar genişlikte tek sütuna iner, liste sütunu daralır", () => {
    expect(studioCss).toContain("container-type: inline-size");
    expect(studioCss).toContain("@container (max-width: 460px)");
    // R4.10: genişlik artık --col-list değişkeninden gelir; CSS'teki clamp yalnız yedek varsayılan
    expect(studioCss).toContain("--col-list: clamp(240px, 28vw, 360px)");
    const title = studioCss.slice(studioCss.indexOf(".detail-title-wrap {"));
    expect(title.slice(0, title.indexOf("}"))).toContain("min-width: 0");
  });

  it("Ayarlar simgesi dişli; liste başlığında indirme oku yok", () => {
    expect(sidebarSource).not.toContain('r="2.2"');
    expect(phraseListSource).not.toContain("M8 2.5V10M4.5 6.5L8 10L11.5 6.5M3 13H13");
    // Liste başlığındaki dışa aktar simgesi R4.7'de kaldırıldı (r47Small.test.ts)
  });

  it("'Harf uyumu' kısa adı (R4.5 cümle düzeni)", () => {
    expect(tr["settings.nav.case"]).toBe("Harf uyumu");
  });
});

describe("maskot tam ekran ayarı (R4.4)", () => {
  it("varsayılan kapalı: maskot hep en üstte, açıkken tam ekranda gizlenir", () => {
    expect(settingsRs).toMatch(/fn read_mascot_hide_fullscreen[\s\S]{0,300}unwrap_or\(false\)/);
    expect(mascotRs).toMatch(
      /hide_in_fullscreen\.load\(Ordering::Relaxed\)\s*&& win_impl::is_foreground_fullscreen\(\)/,
    );
    expect(settingsSource).toContain('invoke("set_mascot_hide_fullscreen"');
  });
});

describe("metinler (R4.4)", () => {
  it("yeni metinler iki dilde de var, eskiler kaldırıldı", () => {
    const keys = [
      "status.engineSwitch",
      "status.pausedNotice",
      "status.resumedNotice",
      "import.menuEntry",
      "studio.copyCaseMenu",
      "studio.deletedNotice",
      "studio.restoredNotice",
      "studio.undo",
      "settings.mascotHideFullscreen",
      "settings.mascotHideFullscreenDesc",
    ];
    for (const k of keys) {
      expect((tr as Record<string, string>)[k], k).toBeTruthy();
      expect((en as Record<string, string>)[k], k).toBeTruthy();
    }
    for (const k of ["toolbar.importCsv", "studio.importMulti", "settings.basketToggleBtn"]) {
      expect(tr).not.toHaveProperty(k);
      expect(en).not.toHaveProperty(k);
    }
  });
});
