import type { CSSProperties } from "react";
import { odometerDigits } from "../studio/microMotion";
import "./moments.css";

/**
 * Sayıyı hane hane dikey kayan sütunlarla gösterir (R3.0g). Sütunlar sağdan numaralanır:
 * basamak sayısı değişse de mevcut haneler yerinde kalıp kayar. Ekran okuyucu düz sayıyı
 * okur; kayan haneler `aria-hidden`.
 */
export function Odometer({ value }: { value: number }) {
  const digits = odometerDigits(value);
  return (
    <span className="odometer">
      <span className="odometer-plain">{digits.join("")}</span>
      <span className="odometer-digits" aria-hidden="true">
        {digits.map((d, i) => (
          <span key={digits.length - 1 - i} className="odometer-col">
            <span className="odometer-strip" style={{ "--digit": d } as CSSProperties}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}
