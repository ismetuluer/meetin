import type { FolderRecord, PhraseRecord } from "./types";

/** İç içe klasörler (R4.11): ağaç ve alt klasör hesapları. Saf fonksiyonlar. */

export interface FolderNode {
  folder: FolderRecord;
  depth: number;
  children: FolderNode[];
}

/** Üst klasörü olmayan ya da üstü bulunamayan klasörler köktür. Döngüye karşı korumalı. */
export function buildFolderTree(folders: FolderRecord[]): FolderNode[] {
  const ids = new Set(folders.map((f) => f.id));
  const byParent = new Map<number | null, FolderRecord[]>();
  for (const f of folders) {
    const parent = f.parent_id != null && ids.has(f.parent_id) ? f.parent_id : null;
    const list = byParent.get(parent) ?? [];
    list.push(f);
    byParent.set(parent, list);
  }
  const placed = new Set<number>();
  const build = (parent: number | null, depth: number): FolderNode[] =>
    (byParent.get(parent) ?? [])
      .filter((f) => !placed.has(f.id))
      .map((f) => {
        placed.add(f.id);
        return { folder: f, depth, children: build(f.id, depth + 1) };
      });
  const roots = build(null, 0);
  // Döngüdeki (hiçbir köke bağlanmayan) klasörler kaybolmasın: köke eklenir
  for (const f of folders) {
    if (!placed.has(f.id)) {
      placed.add(f.id);
      roots.push({ folder: f, depth: 0, children: build(f.id, 1) });
    }
  }
  return roots;
}

/** Klasörün kendisi ve tüm alt klasörlerinin kimlikleri. */
export function descendantFolderIds(folders: FolderRecord[], rootId: number): Set<number> {
  const out = new Set<number>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parent_id != null && out.has(f.parent_id) && !out.has(f.id)) {
        out.add(f.id);
        grew = true;
      }
    }
  }
  return out;
}

/** `folderId`, `targetParentId`'nin altına taşınabilir mi (kendi altına/torununa değil). */
export function canMoveFolder(
  folders: FolderRecord[],
  folderId: number,
  targetParentId: number | null,
): boolean {
  if (targetParentId === null) return true;
  return !descendantFolderIds(folders, folderId).has(targetParentId);
}

/** Ağacı görünür sıraya düzler; kapalı klasörlerin altı atlanır. */
export function flattenVisible(
  nodes: FolderNode[],
  expanded: ReadonlySet<number>,
): FolderNode[] {
  const out: FolderNode[] = [];
  const walk = (list: FolderNode[]) => {
    for (const n of list) {
      out.push(n);
      if (n.children.length > 0 && expanded.has(n.folder.id)) walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

/** Menü ve seçicilerde kullanılan düz liste: tüm klasörler, açık/kapalı fark etmeksizin ağaç sırasında. */
export function folderOptionsInTreeOrder(
  folders: FolderRecord[],
): { folder: FolderRecord; depth: number }[] {
  const out: { folder: FolderRecord; depth: number }[] = [];
  const walk = (list: FolderNode[]) => {
    for (const n of list) {
      out.push({ folder: n.folder, depth: n.depth });
      walk(n.children);
    }
  };
  walk(buildFolderTree(folders));
  return out;
}

/** İfadenin bağlı olduğu klasör kimlikleri (çoklu klasör + eski tekil alan). */
export function phraseFolderIds(phrase: PhraseRecord): number[] {
  const ids = new Set<number>(phrase.folder_ids ?? []);
  if (phrase.folder_id != null) ids.add(phrase.folder_id);
  return [...ids];
}

/** İfade, verilen klasör kümesinin en az birinde mi. */
export function phraseInFolders(phrase: PhraseRecord, ids: ReadonlySet<number>): boolean {
  return phraseFolderIds(phrase).some((id) => ids.has(id));
}

/**
 * Her klasör için ifade sayısı; alt klasörlerdekiler dahil, birden çok alt klasördeki
 * ifade bir kez sayılır.
 */
export function folderPhraseCounts(
  folders: FolderRecord[],
  phrases: PhraseRecord[],
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const folder of folders) {
    const ids = descendantFolderIds(folders, folder.id);
    counts.set(folder.id, phrases.filter((p) => phraseInFolders(p, ids)).length);
  }
  return counts;
}
