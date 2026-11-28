/**
 * Arayüzün ortak çizgi simgeleri (R4.5). Yazı karakteriyle yapılmış "+", "←", "✓" yerine
 * tek boy (16 px) ve tek çizgi kalınlığıyla (1.5) aynı set kullanılır. Renk yazının rengini alır.
 */
export type IconName = "plus" | "arrowLeft" | "check";

const PATHS: Record<IconName, string> = {
  plus: "M8 3.5v9M3.5 8h9",
  arrowLeft: "M12.5 8h-9M7 4 3 8l4 4",
  check: "M3.5 8.5 6.5 11.5 12.5 4.5",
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
