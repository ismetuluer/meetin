import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import {
  HOLD_CONFIRM_MS,
  holdDisplayProgress,
  holdProgress,
} from "../studio/microMotion";
import "./moments.css";

interface HoldButtonProps {
  className?: string;
  children: ReactNode;
  /** Ekran okuyucu adı: eylem ve "basılı tutun" yönergesi */
  label: string;
  /** Basılı tutma tamamlanınca bir kez çağrılır */
  onConfirm: () => void;
  durationMs?: number;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Onay penceresi yerine basılı tutarak onaylanan düğme (R3.0g). Fare/dokunma basılı tutulur
 * ya da Enter/Boşluk basılı tutulur; erken bırakmak iptal eder. Dolgu ilerlemeyi gösterir;
 * hareket azaltmada dolgu kademeli ilerler (düzgün animasyon yok, durum yine görünür).
 */
export function HoldButton({
  className,
  children,
  label,
  onConfirm,
  durationMs = HOLD_CONFIRM_MS,
}: HoldButtonProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const confirmRef = useRef(onConfirm);
  confirmRef.current = onConfirm;

  function paint(progress: number) {
    buttonRef.current?.style.setProperty("--hold", String(progress));
  }

  function cancel() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    paint(0);
    delete buttonRef.current?.dataset.holding;
  }

  function start() {
    if (frameRef.current !== null) return;
    const button = buttonRef.current;
    if (!button) return;
    button.dataset.holding = "on";
    const reduced = prefersReducedMotion();
    const from = performance.now();
    const tick = (now: number) => {
      const p = holdProgress(now - from, durationMs);
      paint(holdDisplayProgress(p, reduced));
      if (p >= 1) {
        frameRef.current = null;
        cancel();
        confirmRef.current();
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }

  // Düğme kaldırılırken (örn. çöp boşalınca) bekleyen kare iptal edilir
  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  const isHoldKey = (e: KeyboardEvent) => e.key === "Enter" || e.key === " ";

  return (
    <button
      ref={buttonRef}
      type="button"
      className={className ? `hold-button ${className}` : "hold-button"}
      aria-label={label}
      title={label}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onBlur={cancel}
      onKeyDown={(e) => {
        if (!isHoldKey(e)) return;
        // Enter/Boşluk tek başına tıklama sayılmaz; yalnız basılı tutma onaylar
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => {
        if (isHoldKey(e)) {
          e.preventDefault();
          cancel();
        }
      }}
    >
      <span className="hold-fill" aria-hidden="true" />
      <span className="hold-label">{children}</span>
    </button>
  );
}
