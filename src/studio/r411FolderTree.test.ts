import { describe, expect, it } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import studioCss from "./studio.css?raw";
import sidebarSource from "./StudioSidebar.tsx?raw";
import viewSource from "./StudioView.tsx?raw";
import contextMenuSource from "./StudioContextMenu.tsx?raw";
import helpersSource from "./studioHelpers.ts?raw";

// R4.11: iç içe klasörler (Saul'un kararları). Kaynak düzeyinde bağlantı denetimi.

const NEW_KEYS = [
  "studio.ctxAddSubfolder",
  "studio.newSubfolderPlaceholder",
  "studio.expandFolder",
  "studio.collapseFolder",
  "studio.deleteFolderTip",
  "studio.folderMoved",
  "studio.folderMoveInvalid",
  "studio.dragFolderInto",
  "studio.dragFolderToTop",
];

describe("klasör ağacı kenar çubuğu (R4.11)", () => {
  it("açma oku gerçek düğme, aria-expanded ve ad taşır", () => {
    expect(sidebarSource).toContain("aria-expanded={open}");
    expect(sidebarSource).toMatch(/className=\{`folder-chevron \$\{open \? "is-open" : ""\}`\}/);
    expect(sidebarSource).toContain('"studio.collapseFolder" : "studio.expandFolder"');
    expect(sidebarSource).toContain("aria-label={`${t(open");
  });

  it("ağaç derinliğe göre girintili çizilir ve alt klasörler açık değilse devre dışıdır", () => {
    expect(sidebarSource).toContain("buildFolderTree(folders)");
    expect(sidebarSource).toContain('"--folder-depth": node.depth');
    expect(sidebarSource).toContain("inert={!open}");
    expect(studioCss).toContain("calc(var(--folder-depth, 0) * 14px)");
  });

  it("açılıp kapanma ortak hareket belirteçleriyle, azaltılmış harekette anlık", () => {
    const rule = studioCss.slice(studioCss.indexOf(".folder-children {"));
    const body = rule.slice(0, rule.indexOf("}"));
    expect(body).toContain("grid-template-rows var(--yay-sure-kisa) var(--yay-egri)");
    expect(body).not.toContain("cubic-bezier");
    expect(studioCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.folder-children,\s*\.folder-chevron \{\s*transition: none;/,
    );
  });

  it("sayılar alt klasörleri içerir", () => {
    expect(sidebarSource).toContain("folderPhraseCounts(folders, activePhrases)");
  });
});

describe("klasör görünümü ve işlemleri (R4.11)", () => {
  it("klasör görünümü alt klasörlerin ifadelerini de süzer", () => {
    expect(helpersSource).toContain("descendantFolderIds(folders, view.folderId)");
    expect(viewSource).toContain("sortMode, folders)");
  });

  it("açık klasörler tercihlere yazılır ve okunurken doğrulanır", () => {
    expect(viewSource).toContain("expandedFolders: [...expandedFolders]");
    expect(helpersSource).toContain("expandedFolders: sanitizeExpandedFolders(prefs.expandedFolders)");
  });

  it("alt klasör eklenir: bağlam menüsü, parentId ve üst klasör açılır", () => {
    expect(contextMenuSource).toContain("startNewFolder(fid)");
    expect(contextMenuSource).toContain('t("studio.ctxAddSubfolder")');
    expect(viewSource).toContain("parentId: newFolderParentId");
    expect(viewSource).toContain("if (newFolderParentId !== null) expandFolder(newFolderParentId)");
  });

  it("taşıma move_folder ile yapılır, hedef açılır, hata setError'a gider", () => {
    expect(viewSource).toContain('invoke("move_folder", { id: folderId, parentId })');
    expect(viewSource).toContain("if (parentId !== null) expandFolder(parentId)");
    expect(viewSource).toContain("!canMoveFolder(folders, folderId, parentId)");
    expect(viewSource).toMatch(/move_folder[\s\S]*?catch \(err\) \{\s*setError\(/);
  });

  it("silme alt klasörleri de kapsar; bildirim ve ipucu bunu söyler (R4.12)", () => {
    expect(viewSource).toContain('t("studio.folderDeleted")');
    expect(viewSource).not.toContain("folderDeletedSubUp");
    expect(contextMenuSource).toContain('title={t("studio.deleteFolderTip")}');
  });

  it("klasör dışa aktarma ve 'klasörden çıkar' alt ağacı kapsar", () => {
    expect(contextMenuSource).toContain("descendantFolderIds(folders, f.id)");
    expect(contextMenuSource).toContain("!subtree.has(fid)");
  });
});

describe("klasör sürükleme (R4.11)", () => {
  it("satırlar sürüklenir ve klasör kimliği özel veri türüyle taşınır", () => {
    expect(sidebarSource).toContain('FOLDER_DRAG_TYPE = "application/x-meetin-folder-id"');
    expect(sidebarSource).toContain("draggable={renamingFolderId !== folder.id && abbrFolderId !== folder.id}");
    expect(sidebarSource).toContain("e.dataTransfer.setData(FOLDER_DRAG_TYPE, String(folder.id))");
  });

  it("geçersiz hedefler canMoveFolder ile reddedilir: vurgu yok, dropEffect none", () => {
    expect(sidebarSource).toContain("canMoveFolder(folders, draggedId, targetId)");
    expect(sidebarSource).toContain('e.dataTransfer.dropEffect = "none"');
    expect(sidebarSource).toContain("if (folderDropAllowed(folder.id)) {");
    expect(sidebarSource).toContain("void handleFolderMove(movedFolderId, folder.id)");
  });

  it("Klasörler başlığı en üste bırakma bölgesidir", () => {
    expect(sidebarSource).toContain("folderDropAllowed(null)");
    expect(sidebarSource).toContain("void handleFolderMove(movedFolderId, null)");
    expect(sidebarSource).toContain('t("studio.dragFolderToTop")');
    expect(sidebarSource).toContain('t("studio.dragFolderInto", { name: folder.name })');
    expect(studioCss).toContain(".sidebar-section-head.is-drop-target");
  });

  it("kapalı klasörün üstünde 600 ms beklenince açılır; zamanlayıcı her yerde temizlenir", () => {
    expect(sidebarSource).toContain("FOLDER_HOVER_OPEN_MS = 600");
    expect(sidebarSource).toContain("}, FOLDER_HOVER_OPEN_MS)");
    expect(sidebarSource).toContain("expandFolder(id)");
    expect(sidebarSource).toContain('window.addEventListener("dragend", stop)');
    expect(sidebarSource).toContain('window.addEventListener("drop", stop)');
    expect(sidebarSource.match(/clearHoverOpen\(\)/g)!.length).toBeGreaterThanOrEqual(6);
  });

  it("klasörler çöp kutusuna bırakılamaz", () => {
    expect(sidebarSource).toContain("if (dragFolderRef.current !== null) return;");
  });
});

describe("yeni yazılar (R4.11)", () => {
  it("tr ve en sözlüklerinde var", () => {
    for (const dict of [tr, en] as Record<string, string>[]) {
      for (const key of NEW_KEYS) expect(dict[key], key).toBeTruthy();
      expect(dict["studio.dragFolderInto"]).toContain("{name}");
    }
    expect((tr as Record<string, string>)["studio.dragFolderInto"]).toBe("{name} içine taşı");
    expect((tr as Record<string, string>)["studio.dragFolderToTop"]).toBe("En üste taşı");
  });
});
