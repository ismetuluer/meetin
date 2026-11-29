import { useEffect, useRef, useState } from "react";
import { Icon } from "../design/Icon";
import { bellSwing, type BellSwing } from "./microMotion";

/**
 * Etkin/Durdu anahtarının yanındaki durum göstergesi (R3.0g): zil duraklatınca eğik çizgiyle
 * sallanır, sürdürünce geri sallanır (Bell Toggle); motor dinlerken nokta üç yumuşak halka
 * yayar, durakken sönüktür (Triple Pulse). Süs amaçlıdır; durumu anahtar ve yazı bildirir.
 */
export function EngineIndicator({ paused }: { paused: boolean }) {
  const prevPaused = useRef(paused);
  const [swing, setSwing] = useState<BellSwing | null>(null);

  useEffect(() => {
    const kind = bellSwing(prevPaused.current, paused);
    prevPaused.current = paused;
    if (kind) setSwing(kind);
  }, [paused]);

  return (
    <span className="engine-indicator" aria-hidden="true">
      <span
        className="engine-bell"
        data-swing={swing ?? undefined}
        onAnimationEnd={() => setSwing(null)}
      >
        <Icon name={paused ? "bellOff" : "bell"} size={14} />
      </span>
      <span className={`engine-dot${paused ? "" : " is-listening"}`}>
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}
