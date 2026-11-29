/**
 * Arayüzün ortak çizgi simgeleri (R4.5). Yazı karakteriyle yapılmış "+", "←", "✓" yerine
 * tek boy (16 px) ve tek çizgi kalınlığıyla (1.5) aynı set kullanılır. Renk yazının rengini alır.
 */
export type IconName = "plus" | "arrowLeft" | "check" | "panelRight" | "copy" | "folder";

const PATHS: Record<IconName, string> = {
  plus: "M8 3.5v9M3.5 8h9",
  arrowLeft: "M12.5 8h-9M7 4 3 8l4 4",
  check: "M3.5 8.5 6.5 11.5 12.5 4.5",
  /** Sağda dikey bölmesi olan pencere: ifade formunu aç/kapat (R4.10) */
  /** İki üst üste sayfa: kopyala (R3.0g, tike dönüşür) */
  copy: "M6 6h6.5a.5.5 0 0 1 .5.5V13a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V6.5A.5.5 0 0 1 6 6ZM3 10V3.5a.5.5 0 0 1 .5-.5H10",
  /** Klasör: çöp kutusundaki klasör satırı */
  folder: "M2.5 4.5a.5.5 0 0 1 .5-.5h3l1.5 1.5H13a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V4.5Z",
  panelRight: "M3 3.5h10a.5.5 0 0 1 .5.5v8a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5ZM10 3.5v9",
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="ui-icon"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={PATHS[name]}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
