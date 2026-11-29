import { useEffect, useRef } from "react";

/**
 * `nonce` her arttığında öğeye kısa yatay sallanma verir (R3.0g, kısaltma çakışması).
 * Animasyon `moments.css` içindedir ve `prefers-reduced-motion` ile kapalıdır. Öğe yeniden
 * kurulmaz, odak ve yazı imleci korunur; `data-shake` özniteliği React dışında yönetilir.
 */
export function useShake<T extends HTMLElement>(nonce: number) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (nonce === 0 || !el) return;
    delete el.dataset.shake;
    // Aynı animasyonu yeniden başlatmak için yerleşimi zorla
    void el.offsetWidth;
    el.dataset.shake = "on";
    const done = () => delete el.dataset.shake;
    el.addEventListener("animationend", done, { once: true });
    return () => el.removeEventListener("animationend", done);
  }, [nonce]);
  return ref;
}
