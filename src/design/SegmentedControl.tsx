import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { segmentHighlight } from "../studio/microMotion";
import "./segmented.css";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  ariaLabel: string;
}

/**
 * Kayan seçim arka planlı seçenek grubu (R3.0g Align Switch). Tek vurgu öğesi seçili seçeneğin
 * konum ve genişliğine yaylanır; ilk çizimde kaymaz (`data-ready` ilk ölçümden sonra gelir).
 * Anlam: radiogroup; seçili seçenek sekme durağıdır, ok tuşları seçimi taşır.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLSpanElement | null>(null);
  const selected = options.findIndex((o) => o.value === value);

  const measure = useCallback(() => {
    const root = rootRef.current;
    const highlight = highlightRef.current;
    if (!root || !highlight) return;
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(".seg-btn"));
    const boxes = buttons.map((b) => ({ left: b.offsetLeft, width: b.offsetWidth }));
    const box = segmentHighlight(boxes, selected);
    if (!box) {
      highlight.hidden = true;
      return;
    }
    highlight.hidden = false;
    highlight.style.setProperty("--seg-x", `${box.left}px`);
    highlight.style.setProperty("--seg-w", `${box.width}px`);
  }, [selected]);

  useLayoutEffect(measure, [measure, options]);

  // Yazı tipi, dil ya da pencere değişince seçeneklerin boyu değişir
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    root.querySelectorAll(".seg-btn").forEach((b) => observer.observe(b));
    return () => observer.disconnect();
  }, [measure, options]);

  // İlk ölçüm yerleştikten sonra geçişler açılır; açılışta sıfırdan kayma olmaz
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (rootRef.current) rootRef.current.dataset.ready = "on";
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0 || options.length === 0) return;
    e.preventDefault();
    const from = selected < 0 ? 0 : selected;
    const next = (from + step + options.length) % options.length;
    onChange(options[next].value);
    rootRef.current?.querySelectorAll<HTMLButtonElement>(".seg-btn")[next]?.focus();
  }

  return (
    <div
      ref={rootRef}
      className="segmented-control"
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
    >
      <span ref={highlightRef} className="seg-highlight" aria-hidden="true" hidden />
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={i === selected}
          tabIndex={i === selected || (selected < 0 && i === 0) ? 0 : -1}
          title={o.label}
          className={`seg-btn ${i === selected ? "is-active" : ""}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
