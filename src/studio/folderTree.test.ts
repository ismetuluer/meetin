import { describe, expect, it } from "vitest";
import {
  buildFolderTree,
  canMoveFolder,
  descendantFolderIds,
  flattenVisible,
  folderOptionsInTreeOrder,
  folderPhraseCounts,
  phraseFolderIds,
} from "./folderTree";
import { filterDisplayedPhrases, sanitizeExpandedFolders } from "./studioHelpers";
import type { FolderRecord, PhraseRecord } from "./types";

const f = (id: number, parent_id: number | null, name = `k${id}`): FolderRecord => ({
  id,
  parent_id,
  name,
  color: null,
  sort_order: id,
});

// Liderler(1) > Dışişleri(2) > BM(3); Ekonomi(4) kök
const folders = [f(1, null), f(2, 1), f(3, 2), f(4, null)];

describe("klasör ağacı (R4.11)", () => {
  it("ağacı derinlikleriyle kurar", () => {
    const tree = buildFolderTree(folders);
    expect(tree.map((n) => n.folder.id)).toEqual([1, 4]);
    expect(tree[0].children[0].folder.id).toBe(2);
    expect(tree[0].children[0].children[0].depth).toBe(2);
  });

  it("üstü bulunamayan ve döngüdeki klasörler kaybolmaz", () => {
    const broken = [f(1, 2), f(2, 1), f(5, 99)];
    const ids = flattenVisible(buildFolderTree(broken), new Set([1, 2])).map(
      (n) => n.folder.id,
    );
    expect(ids.sort()).toEqual([1, 2, 5]);
  });

  it("menü listesi: üst önce, alt klasörler hemen arkasından, derinlikle", () => {
    // Girdi sırası karışık: 4, 3, 1, 2
    const opts = folderOptionsInTreeOrder([f(4, null), f(3, 2), f(1, null), f(2, 1)]);
    expect(opts.map((o) => [o.folder.id, o.depth])).toEqual([
      [4, 0],
      [1, 0],
      [2, 1],
      [3, 2],
    ]);
  });

  it("menü listesi: döngü ve yetim klasörler kaybolmaz, tekrarlanmaz", () => {
    const opts = folderOptionsInTreeOrder([f(1, 2), f(2, 1), f(5, 99)]);
    expect(opts.map((o) => o.folder.id).sort()).toEqual([1, 2, 5]);
    expect(folderOptionsInTreeOrder([])).toEqual([]);
  });

  it("alt klasörleri (torunlar dahil) bulur", () => {
    expect([...descendantFolderIds(folders, 1)].sort()).toEqual([1, 2, 3]);
    expect([...descendantFolderIds(folders, 4)]).toEqual([4]);
  });

  it("klasör kendi altına ya da torununa taşınamaz", () => {
    expect(canMoveFolder(folders, 1, 3)).toBe(false);
    expect(canMoveFolder(folders, 1, 1)).toBe(false);
    expect(canMoveFolder(folders, 3, 4)).toBe(true);
    expect(canMoveFolder(folders, 2, null)).toBe(true);
  });

  it("kapalı klasörün altı görünür listede yok", () => {
    const tree = buildFolderTree(folders);
    expect(flattenVisible(tree, new Set()).map((n) => n.folder.id)).toEqual([1, 4]);
    expect(flattenVisible(tree, new Set([1])).map((n) => n.folder.id)).toEqual([1, 2, 4]);
    expect(flattenVisible(tree, new Set([1, 2])).map((n) => n.folder.id)).toEqual([
      1, 2, 3, 4,
    ]);
  });
});

describe("klasör ifade sayıları (R4.11)", () => {
  const phrase = (id: number, folder_ids: number[], folder_id: number | null = null) =>
    ({ id, folder_ids, folder_id }) as unknown as PhraseRecord;
  // Liderler(1) > Dışişleri(2) > BM(3); Ekonomi(4) kök
  const phrases = [
    phrase(1, [1]),
    phrase(2, [2]),
    phrase(3, [3, 2]), // iki alt klasörde: bir kez sayılır
    phrase(4, [], 4), // eski tekil alan
    phrase(5, []),
  ];

  it("üst klasör alt klasörlerini sayar, çift kayıt bir kez sayılır", () => {
    const counts = folderPhraseCounts(folders, phrases);
    expect(counts.get(1)).toBe(3);
    expect(counts.get(2)).toBe(2);
    expect(counts.get(3)).toBe(1);
    expect(counts.get(4)).toBe(1);
  });

  it("phraseFolderIds eski tekil alanı ve listeyi birleştirir", () => {
    expect(phraseFolderIds(phrase(9, [1, 2], 2)).sort()).toEqual([1, 2]);
    expect(phraseFolderIds(phrase(9, [], null))).toEqual([]);
  });
});

describe("açık klasör tercihi (R4.11)", () => {
  it("yalnız pozitif tam sayılar kalır", () => {
    expect(sanitizeExpandedFolders([1, 2, -3, 0, 1.5, "4", null])).toEqual([1, 2]);
    expect(sanitizeExpandedFolders("x")).toEqual([]);
    expect(sanitizeExpandedFolders(undefined)).toEqual([]);
  });
});

describe("klasör görünümü alt klasörleri de listeler (R4.11)", () => {
  const p = (id: number, folder_ids: number[]) =>
    ({
      id,
      folder_ids,
      folder_id: folder_ids[0] ?? null,
      abbr: `a${id}`,
      content: "",
      description: "",
      tags: [],
      use_count: 0,
      last_used_at: null,
      updated_at: String(id),
    }) as unknown as PhraseRecord;
  const list = [p(1, [1]), p(2, [2]), p(3, [3]), p(4, [4])];

  it("üst klasör kendisini ve torunlarını gösterir, kardeşini göstermez", () => {
    const shown = filterDisplayedPhrases(list, [], { kind: "folder", folderId: 1 }, "", "abbr", folders);
    expect(shown.map((x) => x.id)).toEqual([1, 2, 3]);
    const leaf = filterDisplayedPhrases(list, [], { kind: "folder", folderId: 3 }, "", "abbr", folders);
    expect(leaf.map((x) => x.id)).toEqual([3]);
  });
});
