import { useEffect, useRef, useState } from "react";
import { flashTriggered } from "./microMotion";

/**
 * Sayaç her arttığında `ms` süre `true` olur (kaydet/kopyala geri bildirimi). Açılıştaki
 * sayaç değeri tetiklemez; yalnız sonradan gelen artış gösterilir.
 */
export function useFlash(tick: number, ms: number): boolean {
  const prevRef = useRef(tick);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const triggered = flashTriggered(prevRef.current, tick);
    prevRef.current = tick;
    if (!triggered) return;
    setActive(true);
    const id = window.setTimeout(() => setActive(false), ms);
    return () => window.clearTimeout(id);
  }, [tick, ms]);

  return active;
}
