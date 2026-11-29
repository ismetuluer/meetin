import type { CSSProperties } from "react";
import { Icon } from "./Icon";

/**
 * Copy Button simgesi (R3.0g): `done` iken kopyala simgesi tike dönüşür. Süreyi çağıran yönetir
 * (`COPIED_ICON_MS`); stil `src/studio/moments.css` içindeki `.copy-morph`.
 */
export function CopyMorph({ done, size = 12 }: { done: boolean; size?: number }) {
  return (
    <span
      className={`copy-morph ${done ? "is-done" : ""}`}
      style={{ "--copy-morph-size": `${size}px` } as CSSProperties}
    >
      <Icon name="copy" size={size} />
      <Icon name="check" size={size} />
    </span>
  );
}
