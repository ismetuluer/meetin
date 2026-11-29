/**
 * Arayüzün ortak çizgi simgeleri (R4.5). Yazı karakteriyle yapılmış "+", "←", "✓" yerine
 * tek boy (16 px) ve tek çizgi kalınlığıyla (1.5) aynı set kullanılır. Renk yazının rengini alır.
 */
export type IconName =
  | "plus"
  | "arrowLeft"
  | "arrowRight"
  | "check"
  | "panelRight"
  | "copy"
  | "folder"
  | "pause"
  | "play"
  | "volumeOn"
  | "volumeOff"
  | "ball"
  | "eyeOff"
  | "power"
  | "bell"
  | "bellOff";

const PATHS: Record<IconName, string> = {
  plus: "M8 3.5v9M3.5 8h9",
  arrowLeft: "M12.5 8h-9M7 4 3 8l4 4",
  arrowRight: "M3.5 8h9M9 4l4 4-4 4",
  check: "M3.5 8.5 6.5 11.5 12.5 4.5",
  /** Sağda dikey bölmesi olan pencere: ifade formunu aç/kapat (R4.10) */
  /** İki üst üste sayfa: kopyala (R3.0g, tike dönüşür) */
  copy: "M6 6h6.5a.5.5 0 0 1 .5.5V13a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V6.5A.5.5 0 0 1 6 6ZM3 10V3.5a.5.5 0 0 1 .5-.5H10",
  /** Klasör: çöp kutusundaki klasör satırı */
  folder: "M2.5 4.5a.5.5 0 0 1 .5-.5h3l1.5 1.5H13a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V4.5Z",
  /** Dairesel maskot menüsü (R3.0g) ve motor zili */
  pause: "M5.5 3.5v9M10.5 3.5v9",
  play: "M5 3.5v9l7.5-4.5Z",
  volumeOn: "M3 6.5h2.5L9 3.5v9L5.5 9.5H3ZM11.5 5.5a3.5 3.5 0 0 1 0 5",
  volumeOff: "M3 6.5h2.5L9 3.5v9L5.5 9.5H3ZM11.5 6l3 4M14.5 6l-3 4",
  ball: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2.5 8h11M8 2.5c-2.2 2.4-2.2 8.6 0 11M8 2.5c2.2 2.4 2.2 8.6 0 11",
  eyeOff: "M2 8s2.3-4 6-4 6 4 6 4-2.3 4-6 4-6-4-6-4ZM8 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM3 13 13 3",
  power: "M8 2.5v5M4.8 4.8a5 5 0 1 0 6.4 0",
  bell: "M4.5 11V8a3.5 3.5 0 0 1 7 0v3l1 1h-9ZM6.5 14h3",
  bellOff: "M4.5 11V8a3.5 3.5 0 0 1 7 0v3l1 1h-9ZM6.5 14h3M2.5 2.5l11 11",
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
