import { describe, expect, it } from "vitest";
import {
  idsHitByRect,
  marqueeSelectionIds,
  normalizeRect,
  rectsIntersect,
  type MarqueeItem,
} from "./marquee";

const row = (id: number, top: number): MarqueeItem => ({
  id,
  rect: { left: 0, top, right: 300, bottom: top + 50 },
});
const items = [row(1, 0), row(2, 50), row(3, 100), row(4, 150)];

describe("seçim dikdörtgeni geometrisi (R4.9)", () => {
  it("normalizeRect yönden bağımsızdır", () => {
    expect(normalizeRect(10, 80, 40, 20)).toEqual({ left: 10, top: 20, right: 40, bottom: 80 });
    expect(normalizeRect(40, 20, 10, 80)).toEqual({ left: 10, top: 20, right: 40, bottom: 80 });
  });

  it("kenar teması kesişim sayılmaz, örtüşme sayılır", () => {
    const a = { left: 0, top: 0, right: 10, bottom: 10 };
    expect(rectsIntersect(a, { left: 10, top: 0, right: 20, bottom: 10 })).toBe(false);
    expect(rectsIntersect(a, { left: 9, top: 9, right: 20, bottom: 20 })).toBe(true);
    expect(rectsIntersect(a, { left: 20, top: 20, right: 30, bottom: 30 })).toBe(false);
  });

  it("kesilen satırlar sırayla döner", () => {
    const rect = normalizeRect(10, 60, 20, 120);
    expect(idsHitByRect(items, rect)).toEqual([2, 3]);
  });

  it("hiçbir satıra değmeyen dikdörtgen boş döner", () => {
    expect(idsHitByRect(items, normalizeRect(400, 0, 500, 500))).toEqual([]);
  });

  it("Ctrl yokken seçim yalnız kesilenlerdir", () => {
    expect(marqueeSelectionIds([1, 2, 3, 4], [1], [3, 4], false)).toEqual([3, 4]);
  });

  it("Ctrl ile başlangıç seçimine eklenir ve görüntü sırası korunur", () => {
    expect(marqueeSelectionIds([1, 2, 3, 4], [4, 1], [2], true)).toEqual([1, 2, 4]);
  });

  it("görünmeyen kimlikler seçime girmez", () => {
    expect(marqueeSelectionIds([1, 2], [9], [2], true)).toEqual([2]);
  });
});
