import { afterEach, describe, expect, it, vi } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import viewSource from "./StudioView.tsx?raw";
import sidebarSource from "./StudioSidebar.tsx?raw";
import contextMenuSource from "./StudioContextMenu.tsx?raw";
import settingsSource from "./SettingsView.tsx?raw";
import {
  INITIAL_FOCUS,
  focusInfoFromTarget,
  resolveDeleteTarget,
  resolveRenameTarget,
  shouldHandleGlobalKey,
} from "./keyboardTargets";

// R4.12: klavyeyle silme/yeniden adlandırma, geri alma ve klasör kısaltması.

const NEW_KEYS = [
  "studio.folderDeleted",
  "studio.folderDeletedTrash",
  "studio.folderRestored",
  "studio.ctxFolderAbbr",
  "studio.ctxFolderAbbrEdit",
  "studio.folderAbbrPlaceholder",
  "studio.folderAbbrTip",
  "studio.folderAbbrSaved",
  "studio.folderAbbrCleared",
  "settings.folderAbbrTitle",
  "settings.folderAbbrDesc",
  "settings.folderAbbrSep.new_line",
  "settings.folderAbbrSep.blank_line",
  "settings.folderAbbrSep.space",
  "settings.folderAbbrSubTitle",
  "settings.folderAbbrSubDesc",
];

/** closest() taklidi: DOM olmadan bölge çıkarımını sınar */
function fakeTarget(matches: Record<string, { dataset: { folderId?: string } }>) {
  return { closest: (sel: string) => matches[sel] ?? null };
}

describe("klavye hedefi (R4.12)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("girdi, metin alanı, seçim kutusu ve düzenlenebilir içerik kısayolu yutar", () => {
    class FakeElement {
      constructor(
        readonly tagName: string,
        readonly isContentEditable = false,
      ) {}
    }
    vi.stubGlobal("HTMLElement", FakeElement);
    for (const tag of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(shouldHandleGlobalKey(new FakeElement(tag) as unknown as EventTarget)).toBe(false);
    }
    expect(shouldHandleGlobalKey(new FakeElement("DIV", true) as unknown as EventTarget)).toBe(false);
    expect(shouldHandleGlobalKey(new FakeElement("BUTTON") as unknown as EventTarget)).toBe(true);
    expect(shouldHandleGlobalKey(null)).toBe(true);
  });

  it("klasör satırı klasör kimliğini, kenar çubuğu boş klasörü, liste bölgesini verir", () => {
    expect(
      focusInfoFromTarget(fakeTarget({ "[data-folder-id]": { dataset: { folderId: "7" } } })),
    ).toEqual({ region: "folders", folderId: 7 });
    expect(focusInfoFromTarget(fakeTarget({ ".fluent-sidebar": { dataset: {} } }))).toEqual({
      region: "folders",
      folderId: null,
    });
    expect(focusInfoFromTarget(fakeTarget({ ".fluent-list-col": { dataset: {} } }))).toEqual({
      region: "phrases",
      folderId: null,
    });
    expect(focusInfoFromTarget(fakeTarget({}))).toEqual({ region: "other", folderId: null });
    expect(focusInfoFromTarget(null)).toBeNull();
  });

  it("Delete odak bölgesine göre klasörü ya da seçili ifadeleri hedefler", () => {
    const folder = { region: "folders", folderId: 4 } as const;
    expect(resolveDeleteTarget(folder, [1, 2], 9, true)).toEqual({ kind: "folder", id: 4 });
    expect(resolveDeleteTarget({ region: "folders", folderId: null }, [1], 9, true)).toBeNull();
    expect(resolveDeleteTarget(INITIAL_FOCUS, [1, 2], 9, true)).toEqual({
      kind: "phrases",
      ids: [1, 2],
    });
    // Çoklu seçim yokken açık ifade silinir
    expect(resolveDeleteTarget(INITIAL_FOCUS, [], 9, true)).toEqual({ kind: "phrases", ids: [9] });
    expect(resolveDeleteTarget(INITIAL_FOCUS, [], null, true)).toBeNull();
    // Çöp, pano ve istatistikte ifade silinmez; düzenleyici bölgesi yok sayılır
    expect(resolveDeleteTarget(INITIAL_FOCUS, [1], 1, false)).toBeNull();
    expect(resolveDeleteTarget({ region: "other", folderId: null }, [1], 1, true)).toBeNull();
  });

  it("F2 yalnız odaktaki klasörü adlandırır", () => {
    expect(resolveRenameTarget({ region: "folders", folderId: 3 })).toBe(3);
    expect(resolveRenameTarget(INITIAL_FOCUS)).toBeNull();
  });
});

describe("klavye bağlantıları (R4.12)", () => {
  it("tek pencere dinleyicisi Delete, F2 ve Ctrl+Z işler; yazı alanı ve pencereler dışlanır", () => {
    expect(viewSource).toContain('window.addEventListener("keydown", onKeyDown)');
    expect(viewSource).toContain("!shouldHandleGlobalKey(e.target)");
    expect(viewSource).toContain('e.key === "Delete"');
    expect(viewSource).toContain('e.key === "F2"');
    expect(viewSource).toContain('e.key.toLowerCase() === "z"');
    expect(viewSource).toContain('pageMode !== "studio" || modalOpen');
  });

  it("Ctrl+Z yalnız geri al bildirimi görünürken çalışır ve aynı geri alma yolunu kullanır", () => {
    expect(viewSource).toMatch(
      /if \(!activeUndo\) return;\s*e\.preventDefault\(\);\s*void handleUndo\(\);/,
    );
  });

  it("ifade silme onaysız, mevcut toplu silme ve kaydedilmemiş değişiklik koruyucusuyla", () => {
    expect(viewSource).toContain("resolveDeleteTarget(");
    expect(viewSource).toContain("guardRef.current(() => void handleBulkDelete(target.ids))");
    expect(viewSource).toContain("void handleBulkDelete(target.ids)");
    expect(viewSource).not.toContain("window.confirm");
  });

  it("F2 mevcut satır içi yeniden adlandırmayı açar", () => {
    expect(viewSource).toContain("setRenamingFolderId(folder.id)");
    expect(viewSource).toContain("setRenameFolderDraft(folder.name)");
  });

  it("bölge, odak ve fare basışıyla izlenir; klasör satırı odaklanabilir", () => {
    expect(viewSource).toContain("onFocusCapture");
    expect(viewSource).toContain("onMouseDownCapture");
    expect(sidebarSource).toContain("data-folder-id={folder.id}");
    expect(sidebarSource).toContain("tabIndex={-1}");
  });

  it("klasör silme anlık görüntüyü saklar, geri almada restore_folder_from_trash çağrılır", () => {
    expect(viewSource).toContain('invoke<FolderDeleteSnapshot>("delete_folder", { id })');
    expect(viewSource).toContain(
      'invoke("restore_folder_from_trash", { trashId: snapshot.trash_id })',
    );
    expect(viewSource).toMatch(
      /setUndoAction\(\{\s*text,\s*run: async \(\) => \{\s*await invoke\("restore_folder_from_trash"/,
    );
    expect(viewSource).toContain('t("studio.folderDeletedTrash", { count })');
  });

  it("silinen alt ağaç görünümden ve kalıcı açık klasörlerden düşer", () => {
    expect(viewSource).toContain("subtree.has(view.folderId)");
    expect(viewSource).toContain("filter((fid) => !subtree.has(fid))");
  });

  it("bağlam menüsünde klasör silme onaysız aynı yolu kullanır", () => {
    expect(contextMenuSource).toContain("void handleDeleteFolder(fid)");
    expect(contextMenuSource).not.toContain("confirm(");
  });
});

describe("klasör kısaltması (R4.12)", () => {
  it("bağlam menüsü kısaltma atar ya da düzenler", () => {
    expect(contextMenuSource).toContain('"studio.ctxFolderAbbrEdit" : "studio.ctxFolderAbbr"');
    expect(contextMenuSource).toContain("setAbbrFolderId(contextMenu.folder.id)");
  });

  it("satır içi kutu set_folder_abbr çağırır, boş değer kaldırır, hata şeride gider", () => {
    expect(viewSource).toContain('invoke<FolderRecord>("set_folder_abbr"');
    expect(viewSource).toContain('abbr: value === "" ? null : value');
    expect(viewSource).toMatch(/set_folder_abbr[\s\S]*?catch \(err\) \{\s*setError\(/);
  });

  it("klasör satırında kısaltma rozeti ve açıklayıcı ipucu görünür", () => {
    expect(sidebarSource).toContain("abbr-chip folder-abbr-chip");
    expect(sidebarSource).toContain('title={t("studio.folderAbbrTip")}');
  });

  it("ayarlar get/set çağırır ve kaydedilince bildirir", () => {
    expect(settingsSource).toContain('invoke<FolderAbbrSettings>("get_folder_abbr_settings")');
    expect(settingsSource).toContain('invoke("set_folder_abbr_settings", { settings: next })');
    expect(settingsSource).toMatch(
      /set_folder_abbr_settings[\s\S]*?setBusyMsg\(t\("settings\.saved"\)\)/,
    );
    expect(settingsSource).toContain('t("settings.folderAbbrSubTitle")');
  });
});

describe("çeviri anahtarları (R4.12)", () => {
  it("yeni anahtarlar iki dilde var, kullanılmayan eski anahtar kalmadı", () => {
    for (const key of NEW_KEYS) {
      expect(key in tr, `tr: ${key}`).toBe(true);
      expect(key in en, `en: ${key}`).toBe(true);
    }
    expect("studio.folderDeletedSubUp" in tr).toBe(false);
    expect("studio.folderDeletedSubUp" in en).toBe(false);
  });
});
