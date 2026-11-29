import type { InputHTMLAttributes } from "react";
import "./toggle.css";

type ToggleProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role">;

/**
 * Aç/kapa anahtarı (R3.0a). Yerel onay kutusudur: Boşluk tuşu, etiket tıklaması ve
 * pasif durum tarayıcıdan gelir; ekran okuyucu `role="switch"` ile anahtar olarak okur.
 * Değişimde top kayarken esner (`data-stretch`, toggle.css; hareket azaltmada kapalı).
 */
export function Toggle({ className, onChange, onAnimationEnd, ...rest }: ToggleProps) {
  return (
    <input
      {...rest}
      onChange={(e) => {
        // Top kayarken esner (R3.0g); animasyon her değişimde baştan başlar
        const el = e.currentTarget;
        delete el.dataset.stretch;
        void el.offsetWidth;
        el.dataset.stretch = "on";
        onChange?.(e);
      }}
      onAnimationEnd={(e) => {
        delete e.currentTarget.dataset.stretch;
        onAnimationEnd?.(e);
      }}
      type="checkbox"
      role="switch"
      className={className ? `meetin-toggle ${className}` : "meetin-toggle"}
    />
  );
}
