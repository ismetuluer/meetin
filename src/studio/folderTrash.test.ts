import { describe, expect, it, beforeEach } from "vitest";
import tr from "../i18n/tr.json";
import en from "../i18n/en.json";
import viewSource from "./StudioView.tsx?raw";
import listSource from "./StudioPhraseList.tsx?raw";
import sideSource from "./StudioSideViews.tsx?raw";
import editorSource from "./useStudioEditor.ts?raw";
import typesSource from "./types.ts?raw";
import { formatFolderTrashMeta } from "./studioHelpers";
import { setLanguage } from "../i18n";

const KEYS = [
  "studio.folderTrashMeta",
  "studio.folderTrashRestored",
  "studio.folderTrashRestoreTip",
  "studio.folderTrashDeleteTip",
  "studio.deleteFolderTip",
  "studio.folderDeleted",
  "studio.folderDeletedTrash",
];

describe("klasör çöp kutusu", () => {
  it("i18n anahtarları iki dilde var", () => {
    for (const k of KEYS) {
      expect((tr as Record<string, string>)[k], k).toBeTruthy();
      expect((en as Record<string, string>)[k], k).toBeTruthy();
    }
    expect((tr as Record<string, string>)["studio.deleteFolderTip"]).toContain("çöpe");
  });

  it("silme geri alması çöp kaydını kimliğiyle geri yükler; eski komut yok", () => {
    expect(viewSource).toContain("restore_folder_from_trash");
    expect(viewSource).not.toContain(["restore", "deleted", "folders"].join("_"));
    expect(typesSource).toContain("trash_id: number;");
    expect(typesSource).toContain("export interface FolderTrashItem");
  });

  it("klasör çöpü loadAll ile yüklenir ve sayıma katılır", () => {
    expect(editorSource).toContain('invoke<FolderTrashItem[]>("list_folder_trash")');
    expect(viewSource).toContain("trashPhrases.length + folderTrash.length");
    expect(listSource).toContain("folders={folderTrash}");
  });

  it("çöp satırları geri yükle ve kalıcı sil çağırır, ardından yeniden yükler", () => {
    expect(sideSource).toContain('invoke("restore_folder_from_trash", { trashId })');
    expect(sideSource).toContain('invoke("delete_folder_trash_entry", { trashId })');
    expect(sideSource).toContain("formatFolderTrashMeta(f)");
    expect(sideSource).toContain('<Icon name="folder" />');
  });

  describe("formatFolderTrashMeta", () => {
    beforeEach(() => setLanguage("tr"));
    it("klasör ve ifade sayısını yazar", () => {
      const text = formatFolderTrashMeta({
        id: 1,
        name: "A",
        deleted_at: new Date().toISOString(),
        folder_count: 2,
        phrase_count: 5,
      });
      expect(text).toContain("2 klasör");
      expect(text).toContain("5 ifade");
    });
  });
});
